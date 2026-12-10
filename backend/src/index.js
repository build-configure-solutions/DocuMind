// Load environment variables BEFORE any other imports (ESM evaluates imports eagerly)
import './config/env.js';

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import pinoHttp from 'pino-http';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';

import { systemPrisma } from './config/database.js';
import { logger, getLogger } from './config/logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import { rateLimiter } from './middleware/rateLimiter.js';
import { resolveTenant } from './middleware/tenantMiddleware.js';
import authRoutes from './routes/auth.js';
import workspaceViewRoutes from './routes/workspaceViews.js';
import documentRoutes from './routes/documents.js';
import processingRoutes from './routes/processing.js';
import classificationRoutes from './routes/classification.js';
import templateRoutes from './routes/templates.js';
import costRoutes from './routes/costs.js';
import validationRoutes from './routes/validation.js';
import assistantRoutes from './routes/assistant.js';
import dashboardRoutes from './routes/dashboard.js';
import settingsRoutes from './routes/settings.js';
import catalogRoutes from './routes/catalog.js';
import batchRoutes from './routes/batch.js';
import superadminRoutes from './routes/superadmin.js';
import adminRoutes from './routes/admin.js';
import complianceRoutes from './routes/compliance.js';
import auditRoutes from './routes/audit.js';
import acnRoutes from './routes/acn.js';
import signatureRoutes from './routes/signature.js';
import riskRoutes from './routes/risk.js';
import forensicRoutes from './routes/forensic.js';
import enterpriseRoutes from './routes/enterprise.js';
import schemasRoutes from './routes/schemas.js';
import analyticsRoutes from './routes/analytics.js';
import helpRoutes from './routes/help.js';
import brandingRoutes from './routes/branding.js';
import tenantDirectoryRoutes from './routes/tenantDirectory.js';
import { setupSwagger } from './config/swagger.js';
import { folderWatcher } from './services/folderWatcher.js';
import { tenantManager } from './services/tenantManager.js';
import { startQueueWorker, setQueueIO } from './config/queue.js';
import { register as metricsRegister, refreshQueueMetrics } from './config/metrics.js';
import { applyAllConfigsToEnv } from './services/systemConfig.js';
import { startRetentionJob, startQuotaResetJob } from './services/retentionService.js';
import { licenseEnforcer } from './middleware/licenseValidator.js';
import { attachRealtimeAdapter, createRealtimeEmitter } from './config/realtime.js';
import { subscribeBatchControl } from './services/batchControl.js';
import { APP_VERSION } from './config/version.js';
import { tenantContext } from './context.js';

// SCALE-2: ruolo del processo. `all` = monolite (default: compat 1.0/test/dev); altrimenti
// split in container dedicati — `api` (HTTP+Socket.IO), `worker` (BullMQ+job), `watcher` (folder).
const ROLE = (process.env.PROCESS_ROLE || 'all').toLowerCase();
const RUN_API = ROLE === 'all' || ROLE === 'api';
const RUN_WORKER = ROLE === 'all' || ROLE === 'worker';
const RUN_WATCHER = ROLE === 'all' || ROLE === 'watcher';
// SCALE-2b: i job schedulati (retention/quota, setInterval) girano in UN SOLO processo
// (ruolo `scheduler` singleton) → così i worker BullMQ possono scalare orizzontalmente
// senza eseguire N volte purge/reset.
const RUN_SCHEDULER = ROLE === 'all' || ROLE === 'scheduler';

const app = express();
// Proxy fidati davanti all'API: 1 = nginx del frontend (default); 2 = HTTPS (Caddy) + nginx,
// come in docker-compose.prod.yml. Serve a ricavare l'IP reale del client (rate limit, audit).
const TRUST_PROXY = Number.parseInt(process.env.TRUST_PROXY, 10);
app.set('trust proxy', Number.isFinite(TRUST_PROXY) && TRUST_PROXY >= 0 ? TRUST_PROXY : 1);
const httpServer = createServer(app);

// Determine CORS origin
const corsOrigin = process.env.ON_PREMISE_MODE === 'true' 
  ? true // Allow any origin in on-premise (relies on network isolation + Nginx)
  : (process.env.FRONTEND_URL || 'http://localhost:3000');

// Socket.io: solo nei ruoli che servono i client (api/all). Nei container worker/watcher
// dedicati NON c'è server Socket.IO — gli eventi real-time si pubblicano via Redis emitter.
let io = null;
if (RUN_API) {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST'],
      credentials: true
    },
  });
  // Make io available to routes
  app.set('io', io);
  // Ruolo `api` dedicato (clustered): aggancia l'adapter Redis per ricevere gli eventi
  // emessi dai processi worker/watcher e consegnarli ai client. In `all` non serve.
  if (ROLE === 'api') {
    attachRealtimeAdapter(io);
  }
}

// ── Sprint 1.4: Security headers ────────────────────────────────────────────
app.use(helmet({
  // Content-Security-Policy: configurabile via env; di default blocca inline script
  contentSecurityPolicy: process.env.DISABLE_CSP === 'true' ? false : {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'", process.env.ON_PREMISE_MODE === 'true' ? '*' : (process.env.FRONTEND_URL || 'http://localhost:3000')],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  // HSTS: forza HTTPS per 1 anno in produzione
  hsts: process.env.NODE_ENV === 'production'
    ? { maxAge: 31536000, includeSubDomains: true, preload: true }
    : false,
  crossOriginEmbedderPolicy: false, // evita problemi con blob/file previews
}));
// Rimuovi X-Powered-By (già gestito da helmet, ma esplicitato per chiarezza)
app.disable('x-powered-by');
// ────────────────────────────────────────────────────────────────────────────

// Middleware
app.use(cors({
  origin: corsOrigin,
  credentials: true,
}));
// Structured HTTP request logger (adds req.log child logger with requestId)
app.use(pinoHttp({
  logger,
  customLogLevel: (req, res, err) => {
    if (res.statusCode >= 500 || err) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  // Do not log health checks (noisy)
  autoLogging: {
    ignore: (req) => req.url === '/api/health',
  },
  serializers: {
    req: (req) => ({ method: req.method, url: req.url, id: req.id }),
    res: (res) => ({ statusCode: res.statusCode }),
  },
}));
// Limit ridotto (1 MB) per le route pubbliche: previene DoS via JSON body grossi
// prima che il token venga verificato. Le route autenticate ricevono 50 MB tramite
// middleware separato applicato dopo resolveTenant (vedi sotto).
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
// rateLimiter + licenseEnforcer solo nel ruolo API (proteggono le route applicative).
// Nei ruoli worker/watcher l'app espone solo health/ready/metrics.
if (RUN_API) {
  app.use(rateLimiter);
  app.use(licenseEnforcer);
}

// Health check — lightweight liveness probe (used by Docker HEALTHCHECK)
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), version: APP_VERSION });
});

// Readiness probe — checks DB + Redis connectivity
app.get('/api/health/ready', async (req, res) => {
  const checks = {};
  let healthy = true;

  // Postgres check
  try {
    await systemPrisma.$queryRaw`SELECT 1`;
    checks.postgres = 'ok';
  } catch (err) {
    checks.postgres = { status: 'error', message: err.message };
    healthy = false;
  }

  // Redis check (import connection from queue module)
  try {
    const { documentQueue } = await import('./config/queue.js');
    const client = await documentQueue.client;
    const pong = await client.ping();
    checks.redis = pong === 'PONG' ? 'ok' : { status: 'error', message: `unexpected: ${pong}` };
  } catch (err) {
    checks.redis = { status: 'error', message: err.message };
    healthy = false;
  }

  const status = healthy ? 'ready' : 'degraded';
  res.status(healthy ? 200 : 503).json({
    status,
    timestamp: new Date().toISOString(),
    version: APP_VERSION,
    checks,
  });
});

// Prometheus metrics — esposto fuori dal contesto tenant (rete interna/Prometheus).
// Protezione opzionale: se METRICS_TOKEN è impostato, richiede Authorization: Bearer <token>.
app.get('/api/metrics', async (req, res) => {
  const token = process.env.METRICS_TOKEN;
  if (token && req.get('authorization') !== `Bearer ${token}`) {
    return res.status(401).end();
  }
  try {
    await refreshQueueMetrics();
    res.set('Content-Type', metricsRegister.contentType);
    res.end(await metricsRegister.metrics());
  } catch (err) {
    res.status(500).end();
  }
});

// SCALE-2: tutta la superficie applicativa (swagger, branding, tenant, route) solo nel ruolo API.
if (RUN_API) {
// Setup Swagger documentation UI (before tenant middleware so it's globally accessible)
setupSwagger(app);

// Public branding endpoint — deve essere raggiungibile SENZA tenant/auth/license
// (la pagina di login lo legge pre-autenticazione). Registrato prima di resolveTenant.
app.use('/api/branding', brandingRoutes);

// Public tenant directory — elenco tenant attivi per la landing di selezione
// (routing path-based: serve PRIMA del login). Registrato prima di resolveTenant.
app.use('/api/tenant-directory', tenantDirectoryRoutes);

// Resolves the tenant and creates Prisma Client instances per-request
app.use('/api', resolveTenant);

// Body parser esteso (50 MB) per le route autenticate (upload documenti, payload LLM).
// Applicato dopo resolveTenant: a questo punto il token è già stato verificato.
app.use('/api', express.json({ limit: '50mb' }));
app.use('/api', express.urlencoded({ extended: true, limit: '50mb' }));

// System core routes
app.use('/api/superadmin', superadminRoutes);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/processing', processingRoutes);
app.use('/api/classification', classificationRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/costs', costRoutes);
app.use('/api/validation', validationRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/batch', batchRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/compliance', complianceRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/acn', acnRoutes);
app.use('/api/signature', signatureRoutes);
app.use('/api/risk', riskRoutes);
app.use('/api/forensic', forensicRoutes);
app.use('/api/schemas', schemasRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/v1/enterprise', enterpriseRoutes);
app.use('/api/help', helpRoutes);
app.use('/api/workspace-views', workspaceViewRoutes);
} // end if (RUN_API) — superficie applicativa

// 404 catch-all per path non mappati (evita information leakage sul routing interno)
app.use((req, res) => {
  res.status(404).json({ error: 'Not Found', message: 'The requested resource does not exist.' });
});

// Error handler (must be last)
app.use(errorHandler);

// SCALE-2: handler Socket.IO solo se esiste un server (ruoli api/all).
if (io) {
// Socket.io auth middleware — verifies JWT from handshake.auth.token or query
const JWT_SECRET = process.env.JWT_SECRET; // validato in config/env.js al boot
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) return next(new Error('Unauthorized: missing token'));

    const decoded = jwt.verify(token, JWT_SECRET);
    socket.user = decoded;
    next();
  } catch (err) {
    next(new Error('Unauthorized: invalid token'));
  }
});

// Socket.io connection handling
const socketLog = getLogger('socket.io');

io.on('connection', (socket) => {
  socketLog.info({ socketId: socket.id, user: socket.user?.username }, 'Client connected');

  socket.on('join-document', async (data) => {
    // Legacy support or new format: data can be a string documentId or object { documentId, tenantSlug }
    const documentId = typeof data === 'string' ? data : data.documentId;
    // Tenant binding: il tenant del token (socket.user.tenantSlug) è autoritativo;
    // il client non può iscriversi alle room di un altro tenant passando un data.tenantSlug diverso.
    const claimTenant = socket.user?.tenantSlug || null;
    const requestedTenant = (typeof data === 'object' && data.tenantSlug) || null;
    if (claimTenant && requestedTenant && requestedTenant !== claimTenant) {
      return socket.emit('error', { message: 'Forbidden: tenant non corrispondente al token' });
    }
    const tenantSlug = claimTenant || requestedTenant;
    
    if (!tenantSlug) {
      return socket.emit('error', { message: 'Tenant Slug missing in socket auth/query' });
    }

    try {
      const { prisma, pool, readPrisma, readPool } = await tenantManager.getTenantClient(tenantSlug);
      tenantContext.run({ prisma, pool, readPrisma, readPool, tenantSlug }, async () => {
        try {
          const doc = await prisma.document.findUnique({
            where: { id: documentId },
            select: { id: true, uploadedById: true },
          });
      if (!doc) {
        return socket.emit('error', { message: 'Document not found' });
      }
      const role = socket.user?.role;
      const isPrivileged = role === 'ADMIN' || role === 'REVIEWER';
      if (!isPrivileged && doc.uploadedById !== socket.user?.userId) {
        socketLog.warn({ user: socket.user?.username, documentId }, 'Forbidden join-document');
        return socket.emit('error', { message: 'Forbidden: no access to this document' });
      }
      
      socket.join(`doc-${documentId}`);
      socketLog.debug({ user: socket.user?.username, documentId }, 'Joined doc room');
      
        } catch (err) {
          socketLog.error({ err: err.message, documentId }, 'join-document error inside context');
          socket.emit('error', { message: 'Internal error' });
        }
      });
    } catch (err) {
      socketLog.error({ err: err.message, documentId }, 'tenant connection error for socket');
      socket.emit('error', { message: 'Internal error loading tenant' });
    }
  });

  socket.on('leave-document', (documentId) => {
    socket.leave(`doc-${documentId}`);
  });

  socket.on('join-batch', (batchJobId) => {
    socket.join(`batch-${batchJobId}`);
    socketLog.debug({ user: socket.user?.username, batchJobId }, 'Joined batch room');
  });

  socket.on('leave-batch', (batchJobId) => {
    socket.leave(`batch-${batchJobId}`);
  });

  socket.on('disconnect', () => {
    socketLog.debug({ socketId: socket.id }, 'Client disconnected');
  });
});
} // end if (io) — handler Socket.IO

// Initialize background processors
const bootLog = getLogger('boot');
bootLog.info({ role: ROLE }, 'Process role resolved');

// BL-001: idrata process.env dalle config provider salvate in SystemSettings (DB → env),
// così l'elaborazione usa i provider configurati dal pannello SuperAdmin senza editare .env
// né riavviare. Best-effort: se il DB non è pronto, si prosegue con i soli valori .env.
applyAllConfigsToEnv().catch((e) => bootLog.error({ err: e.message }, 'applyAllConfigsToEnv failed'));

// Catalogo Modelli (SuperAdmin): carica i prezzi runtime nel pricingRegistry così la stima
// costi copre anche i deployment fuori dal listino statico. Best-effort come sopra.
import('./services/modelCatalog.js')
  .then(({ loadModelCatalog }) => loadModelCatalog())
  .catch((e) => bootLog.error({ err: e.message }, 'loadModelCatalog failed'));

// Default globali per-fase (model tiering): carica l'assegnazione modello→fase decisa dal
// SuperAdmin nel registry runtime. Best-effort.
import('./services/stepDefaults.js')
  .then(({ loadGlobalStepDefaults }) => loadGlobalStepDefaults())
  .catch((e) => bootLog.error({ err: e.message }, 'loadGlobalStepDefaults failed'));

// Canale real-time per i processori in background (worker/watcher):
//  - monolite (all): il server Socket.IO in-process
//  - container dedicato: un emitter Redis che il processo API recapita ai client
const bgRealtime = ROLE === 'all'
  ? io
  : ((RUN_WORKER || RUN_WATCHER) ? createRealtimeEmitter() : null);

let queueWorker = null;
let stageWorkers = [];

// bootstrap(): esegue le migrazioni tenant additive (se RUN_TENANT_MIGRATIONS=true) PRIMA di
// avviare worker/scheduler/watcher/HTTP, così un rebuild dell'immagine allinea sempre il DB.
async function bootstrap() {
  if (String(process.env.RUN_TENANT_MIGRATIONS || '').toLowerCase() === 'true') {
    try {
      const { runTenantMigrations } = await import('./services/tenantMigrations.js');
      bootLog.info(await runTenantMigrations(), 'Migrate-on-boot: schemi tenant allineati');
    } catch (e) {
      bootLog.error({ err: e.message }, '[FATAL] Migrate-on-boot fallito — avvio interrotto');
      process.exit(1);
    }
  }

// QUEUE_WORKER_DISABLED=true: il processo NON consuma la coda (usato dai test di integrazione,
// dove ogni file importa l'app: i worker rimasti attivi "rubavano" i job ai test che avviano
// il proprio worker). In produzione resta non impostato.
if (RUN_WORKER && process.env.QUEUE_WORKER_DISABLED !== 'true') {
  try {
    setQueueIO(bgRealtime);
    queueWorker = startQueueWorker();
    // SCALE-3b: in modalità flow il worker processa anche le code per-stadio
    // (pipeline-ocr/llm/embed); il job 'process-document' resta il parent
    // che esegue la finalize. Con PIPELINE_MODE=monolith (default) nulla cambia.
    // NB: import dinamico via .then() — NON top-level await: esbuild lo rifiuta in output
    // cjs (build:onprem/bytecode). Gli stage worker partono subito dopo il boot.
    if ((process.env.PIPELINE_MODE || 'monolith').toLowerCase() === 'flow') {
      import('./config/queues.js')
        .then(({ startStageWorkers }) => {
          stageWorkers = startStageWorkers();
          bootLog.info({ count: stageWorkers.length }, 'Pipeline flow mode: stage workers started');
        })
        .catch((e) => bootLog.error({ err: e.message }, 'Failed to start stage workers'));
    }
  } catch (e) {
    bootLog.error({ err: e.message }, 'Failed to start queue worker');
  }
}

// SCALE-2b: job schedulati SOLO nel ruolo `scheduler` (singleton) — NON nel worker, così il
// worker BullMQ resta scalabile (--scale worker=N) senza duplicare retention/quota.
if (RUN_SCHEDULER) {
  // Sprint 2.1: Retention policy job (hard-delete documenti scaduti ogni 24h)
  try {
    startRetentionJob();
  } catch (e) {
    bootLog.error({ err: e.message }, 'Failed to start retention job');
  }

  // Sprint 3.2: Monthly quota reset job
  try {
    startQuotaResetJob();
  } catch (e) {
    bootLog.error({ err: e.message }, 'Failed to start quota reset job');
  }
}

// Initialize folder watcher for batch processing
if (RUN_WATCHER) {
  folderWatcher.setIO(bgRealtime);
  folderWatcher.initialize().catch(err => {
    bootLog.error({ err: err.message }, 'Failed to initialize FolderWatcher');
  });
  // Stack a più container: i job creati/modificati dall'API arrivano come avviso via Redis,
  // con riallineamento periodico come rete di sicurezza. Nel monolite le route agiscono già
  // direttamente sul watcher locale.
  if (ROLE === 'watcher') {
    subscribeBatchControl();
    folderWatcher.startPeriodicReconcile();
  }
}

// Start server (only if not running under Jest)
const PORT = process.env.PORT || 3001;
if (typeof process.env.JEST_WORKER_ID === 'undefined') {
  httpServer.listen(PORT, () => {
    bootLog.info({ port: PORT, role: ROLE, env: process.env.NODE_ENV || 'development' }, 'DocuMind AI Backend started');
  });
}
} // fine bootstrap()

bootstrap().catch((e) => {
  bootLog.error({ err: e.message }, 'Bootstrap fallito');
  process.exit(1);
});

// ── Graceful Shutdown ──────────────────────────────────────────────────
const shutdownLog = getLogger('shutdown');
let isShuttingDown = false;

async function gracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  shutdownLog.info({ signal }, 'Graceful shutdown initiated');

  // 1. Stop accepting new connections
  httpServer.close(() => {
    shutdownLog.info('HTTP server closed');
  });

  // 2. Stop folder watchers (no new files enqueued)
  try {
    await folderWatcher.stopAll();
    shutdownLog.info('FolderWatcher stopped');
  } catch (err) {
    shutdownLog.error({ err: err.message }, 'Error stopping FolderWatcher');
  }

  // 3. Close BullMQ worker (waits for in-progress jobs to finish)
  for (const sw of stageWorkers) {
    try {
      await sw.close();
    } catch (err) {
      shutdownLog.error({ err: err.message }, 'Error closing stage worker');
    }
  }
  if (stageWorkers.length) shutdownLog.info({ count: stageWorkers.length }, 'Stage workers closed');

  if (queueWorker) {
    try {
      await queueWorker.close();
      shutdownLog.info('Queue worker closed');
    } catch (err) {
      shutdownLog.error({ err: err.message }, 'Error closing queue worker');
    }
  }

  // 4. Disconnect Socket.IO clients
  if (io) {
    try {
      io.close();
      shutdownLog.info('Socket.IO closed');
    } catch (err) {
      shutdownLog.error({ err: err.message }, 'Error closing Socket.IO');
    }
  }

  // 5. Disconnect Prisma
  try {
    for (const [slug, client] of tenantManager.tenantClients.entries()) {
      await client.$disconnect();
    }
    await tenantManager.getSystemClient().$disconnect();
    shutdownLog.info('Prisma disconnected');
  } catch (err) {
    shutdownLog.error({ err: err.message }, 'Error disconnecting Prisma');
  }

  shutdownLog.info('Shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

export { app, io };
