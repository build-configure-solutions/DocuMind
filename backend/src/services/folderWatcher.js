import chokidar from 'chokidar';
import path from 'path';
import fs from 'fs';
import { prisma, systemPrisma } from '../config/database.js';
import { tenantContext } from '../context.js';
import { tenantManager } from './tenantManager.js';
import { computeFileHash } from '../utils/fileHash.js';
import { detectFileType } from '../utils/fileDetector.js';
import { runFullPipeline } from './pipelineOrchestrator.js';
import { analyzeForensic, getForensicConfig, isCertifiedSource } from './forensic/forensicService.js';
import { addDocumentToQueue } from '../config/queue.js';
import { getSharedProvider } from './storage/index.js';
import { getLogger } from '../config/logger.js';
import { isUsableWatchFolder } from '../utils/watchPath.js';

const log = getLogger('folderWatcher');
const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.tiff', '.tif', '.bmp', '.webp', '.xlsx', '.xlsm', '.xls'];
// #6: mimetype per estensioni non-immagine (gli image/* si derivano dall'estensione)
const EXT_MIME = {
  '.pdf': 'application/pdf',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xlsm': 'application/vnd.ms-excel.sheet.macroEnabled.12',
  '.xls': 'application/vnd.ms-excel',
};
// File presi in carico in parallelo dal watcher (hash, copia, analisi forense, accodamento).
const MAX_CONCURRENT = Math.max(1, parseInt(process.env.BATCH_INGEST_CONCURRENCY, 10) || 3);
const PROCESSED_DIR_NAME = '.processed';
const FAILED_DIR_NAME = '.failed';
// COMPLETED = tutti i file arrivati finora sono stati elaborati, ma la cartella resta osservata:
// un nuovo file riporta il job ad ACTIVE (vedi _processFile). Solo PAUSED (o l'eliminazione) ferma.
const WATCHED_STATUSES = ['ACTIVE', 'COMPLETED'];
const RESCAN_INTERVAL_MS = 20000; // ri-scansione periodica (robustezza vs polling inaffidabile sui bind-mount)

class FolderWatcherService {
  constructor() {
    this.watchers = new Map(); // jobId -> chokidar.FSWatcher
    this.blobTimers = new Map(); // jobId -> NodeJS.Timeout
    this.processing = new Map(); // jobId -> Set of filepaths currently being processed
    this.seen = new Map(); // jobId -> Set of filepaths already enqueued (dedup)
    this.queues = new Map(); // jobId -> Array of pending files
    this.jobTenantSlugs = new Map(); // jobId -> tenantSlug
    this.scanTimers = new Map(); // jobId -> NodeJS.Timeout (ri-scansione periodica)
    this.watchedFolders = new Map(); // path normalizzato -> jobId (un solo watcher per cartella)
    this.fascicoloCache = new Map(); // jobId -> Map<folderName, Promise<fascicoloId>> (find-or-create per sottocartella)
    this.jobFingerprints = new Map(); // jobId -> impronta configurazione con cui è stato avviato
    this.failedStarts = new Map(); // jobId -> impronta di un avvio non riuscito (evita tentativi a vuoto)
    this.io = null;
  }

  setIO(io) {
    this.io = io;
  }

  async initialize() {
    try {
      const { active } = await this.reconcile();
      log.info({ jobCount: active }, 'FolderWatcher initialized');
    } catch (err) {
      log.error({ err: err.message }, 'FolderWatcher initialization error');
    }
  }

  /** true se il job è osservato in questo processo. */
  isWatching(jobId) {
    return this.watchers.has(jobId) || this.blobTimers.has(jobId);
  }

  /** Impronta della configurazione che conta per il watcher: se cambia, il job va riavviato. */
  _jobFingerprint(job) {
    return JSON.stringify([job.watchFolder, job.outputFolder || null, job.sourceType, job.structure,
      job.dipartimentoId || null, job.progettoId || null, job.processingOpts ?? null]);
  }

  /**
   * Riallinea i job osservati con quelli ACTIVE/COMPLETED nel DB di ogni tenant: avvia i nuovi, riavvia
   * quelli con configurazione cambiata, ferma quelli messi in pausa o eliminati. Idempotente:
   * gira all'avvio, su avviso dell'API (stack a più container) e periodicamente.
   */
  async reconcile() {
    if (this._reconciling) return this._reconciling;
    this._reconciling = (async () => {
      const tenants = await systemPrisma.tenant.findMany({ where: { isActive: true } });
      const activeIds = new Set();
      const unreachableTenants = new Set();
      let started = 0; let restarted = 0; let stopped = 0;

      for (const tenant of tenants) {
        let activeJobs;
        try {
          const { prisma: tenantPrisma, pool: tenantPool } = await tenantManager.getTenantClient(tenant.slug);
          activeJobs = await tenantContext.run(
            { prisma: tenantPrisma, pool: tenantPool, tenantSlug: tenant.slug },
            () => prisma.batchJob.findMany({ where: { status: { in: WATCHED_STATUSES } } }),
          );
        } catch (err) {
          unreachableTenants.add(tenant.slug);
          log.error({ err: err.message, tenant: tenant.slug }, 'Failed to init batch jobs for tenant');
          continue;
        }
        for (const job of activeJobs) {
          activeIds.add(job.id);
          const fp = this._jobFingerprint(job);
          if (this.isWatching(job.id)) {
            if (this.jobFingerprints.get(job.id) !== fp) {
              await this.stopWatching(job.id);
              await this.startWatching(job, tenant.slug);
              restarted++;
            }
          } else if (this.failedStarts.get(job.id) !== fp) {
            // Un job che non è partito (es. cartella non valida) si ritenta solo se cambia la configurazione
            await this.startWatching(job, tenant.slug);
            if (this.isWatching(job.id)) started++;
            else this.failedStarts.set(job.id, fp);
          }
        }
      }

      for (const [jobId, slug] of [...this.jobTenantSlugs]) {
        if (!activeIds.has(jobId) && !unreachableTenants.has(slug)) {
          await this.stopWatching(jobId);
          stopped++;
        }
      }
      for (const jobId of [...this.failedStarts.keys()]) {
        if (!activeIds.has(jobId)) this.failedStarts.delete(jobId);
      }
      if (started || restarted || stopped) log.info({ started, restarted, stopped }, 'Job batch riallineati');
      return { active: activeIds.size, started, restarted, stopped };
    })();
    try { return await this._reconciling; } finally { this._reconciling = null; }
  }

  /** Riallineamento periodico (container watcher): recupera avvisi persi e modifiche fatte altrove. */
  startPeriodicReconcile(intervalMs = Number(process.env.BATCH_RECONCILE_MS) || 30000) {
    if (this._reconcileTimer) return;
    this._reconcileTimer = setInterval(() => {
      this.reconcile().catch((err) => log.error({ err: err.message }, 'Riallineamento job batch fallito'));
    }, intervalMs);
    this._reconcileTimer.unref?.();
  }

  stopPeriodicReconcile() {
    clearInterval(this._reconcileTimer);
    this._reconcileTimer = null;
  }

  async startWatching(job, tenantSlug) {
    // Accept explicit tenantSlug or fall back to the current async context
    const slug = tenantSlug || tenantContext.getStore()?.tenantSlug;
    if (!slug) {
      log.error({ jobId: job.id }, 'Cannot start watching: tenantSlug unavailable');
      return;
    }

    if (this.watchers.has(job.id) || this.blobTimers.has(job.id)) {
      log.debug({ jobId: job.id }, 'Already watching job');
      return;
    }

    // Un solo watcher per cartella fisica: due job sulla stessa cartella causavano
    // doppia lettura e documenti duplicati.
    if (job.sourceType !== 'blob' && job.watchFolder) {
      const key = this._folderKey(job.watchFolder);
      const ownerId = this.watchedFolders.get(key);
      if (ownerId && ownerId !== job.id) {
        log.warn({ jobId: job.id, watchFolder: job.watchFolder, ownerJobId: ownerId },
          'Cartella già osservata da un altro job: watcher NON avviato (evita duplicati)');
        return;
      }
      this.watchedFolders.set(key, job.id);
    }

    this.jobTenantSlugs.set(job.id, slug);
    this.jobFingerprints.set(job.id, this._jobFingerprint(job));
    this.processing.set(job.id, new Set());
    this.seen.set(job.id, new Set());
    this.queues.set(job.id, []);

    if (job.sourceType === 'blob') {
      await this._startBlobWatcher(job);
    } else {
      await this._startFolderWatcher(job);
    }
    // Avvio non riuscito (es. cartella non valida): libera lo stato e la cartella "prenotata"
    if (!this.isWatching(job.id)) await this.stopWatching(job.id);
  }

  /** Add file to queue only if not already seen (dedup). Returns true if added. */
  _enqueueIfNew(job, filePath) {
    const seen = this.seen.get(job.id);
    if (!seen) return false;
    if (seen.has(filePath)) {
      log.debug({ jobId: job.id, filePath }, 'Skipping already-seen file');
      return false;
    }
    seen.add(filePath);
    this.queues.get(job.id).push(filePath);
    return true;
  }

  /** Chiave normalizzata della cartella (per "un solo watcher per cartella"). */
  _folderKey(p) {
    try { return path.resolve(p); } catch { return String(p); }
  }

  /** Scansiona la cartella e accoda i file nuovi. Idempotente (il Set `seen` evita doppioni).
   *  In modalità `structure='fascicoli'` scende di un livello: ogni sottocartella è un fascicolo. */
  _scanFolder(job) {
    const watchPath = job.watchFolder;
    const fascMode = job.structure === 'fascicoli';
    let added = 0;
    try {
      for (const entry of fs.readdirSync(watchPath)) {
        if (entry.startsWith('.')) continue; // ignora .processed/.failed e dotfile
        const fullPath = path.join(watchPath, entry);
        let stat;
        try { stat = fs.statSync(fullPath); } catch { continue; }
        if (stat.isFile()) {
          const ext = path.extname(entry).toLowerCase();
          if (ALLOWED_EXTENSIONS.includes(ext) && this._enqueueIfNew(job, fullPath)) added++;
        } else if (stat.isDirectory() && fascMode) {
          // Sottocartella = fascicolo: accoda i suoi file (un solo livello)
          try {
            for (const sub of fs.readdirSync(fullPath)) {
              if (sub.startsWith('.')) continue;
              const subPath = path.join(fullPath, sub);
              const ext = path.extname(sub).toLowerCase();
              try {
                if (ALLOWED_EXTENSIONS.includes(ext) && fs.statSync(subPath).isFile() && this._enqueueIfNew(job, subPath)) added++;
              } catch { /* file sparito */ }
            }
          } catch { /* sottocartella illeggibile */ }
        }
      }
    } catch (err) {
      log.warn({ err: err.message, jobId: job.id }, 'Error scanning folder');
      return;
    }
    if (added > 0) {
      log.info({ jobId: job.id, count: added }, 'Enqueued files from scan');
      this._processQueue(job);
    }
  }

  /** Find-or-create del fascicolo per nome sottocartella, sotto il progetto del job.
   *  Cache per-job di Promise per serializzare le richieste concorrenti sulla stessa cartella. */
  _resolveFascicolo(job, folderName) {
    let cache = this.fascicoloCache.get(job.id);
    if (!cache) { cache = new Map(); this.fascicoloCache.set(job.id, cache); }
    if (cache.has(folderName)) return cache.get(folderName);
    const p = (async () => {
      try {
        const fasc = await prisma.fascicolo.upsert({
          where: { progettoId_codice: { progettoId: job.progettoId, codice: folderName } },
          update: {},
          create: { codice: folderName, nome: folderName, progettoId: job.progettoId },
        });
        return fasc.id;
      } catch (err) {
        // Race su create concorrente → rileggi
        const existing = await prisma.fascicolo.findFirst({ where: { progettoId: job.progettoId, codice: folderName } });
        if (existing) return existing.id;
        throw err;
      }
    })();
    cache.set(folderName, p);
    return p;
  }

  async _startFolderWatcher(job) {
    const watchPath = job.watchFolder;
    // Percorso non raggiungibile dal container (es. "D:/..." salvato prima della validazione):
    // non creiamo una cartella vuota dentro il container, lo segnaliamo e basta.
    if (!isUsableWatchFolder(watchPath)) {
      log.error({ jobId: job.id, watchPath },
        'Cartella del job batch non valida nel container: ricrea il job con un percorso sotto la radice montata (es. /app/watch/...)');
      return;
    }
    if (!fs.existsSync(watchPath)) {
      try {
        fs.mkdirSync(watchPath, { recursive: true });
      } catch (err) {
        log.error({ err: err.message, watchPath }, 'Cannot create watch folder');
        return;
      }
    }

    // Ensure processed and failed subfolders exist
    const processedDir = path.join(watchPath, PROCESSED_DIR_NAME);
    const failedDir = path.join(watchPath, FAILED_DIR_NAME);
    for (const dir of [processedDir, failedDir]) {
      if (!fs.existsSync(dir)) {
        try { fs.mkdirSync(dir, { recursive: true }); } catch {}
      }
    }

    // Scansione iniziale della cartella (file già presenti)
    this._scanFolder(job);

    // Watch for new files
    const watcher = chokidar.watch(watchPath, {
      // eslint-disable-next-line no-useless-escape
      ignored: /(^|[\/\\])\../, // ignore dotfiles AND .processed/.failed subdirs (start with dot)
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 500 },
      depth: 1,
      usePolling: true,        // Required for Docker bind mounts on Windows/macOS
      interval: 3000,          // Poll every 3 seconds
    });

    watcher.on('add', async (filePath) => {
      const ext = path.extname(filePath).toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext)) return;

      if (this._enqueueIfNew(job, filePath)) {
        log.info({ jobId: job.id, filePath }, 'New file detected');
        this._processQueue(job);
      }
    });

    watcher.on('error', (err) => {
      log.error({ err: err.message, jobId: job.id }, 'Watcher error');
    });

    this.watchers.set(job.id, watcher);

    // Ri-scansione periodica: il polling di chokidar sui bind-mount Docker Desktop/WSL2
    // può non rilevare i file aggiunti dall'host. La ri-scansione li prende comunque.
    const rescan = setInterval(() => this._scanFolder(job), RESCAN_INTERVAL_MS);
    this.scanTimers.set(job.id, rescan);

    log.info({ jobId: job.id, watchPath, rescanMs: RESCAN_INTERVAL_MS }, 'Started watching folder');
  }

  async _startBlobWatcher(job) {
    const provider = getSharedProvider();
    if (!provider.isRemote || !provider.isConfigured) {
      log.warn({ jobId: job.id, backend: provider.name }, 'Blob polling skipped: storage remoto non configurato');
      return;
    }

    log.info({ jobId: job.id, prefix: job.watchFolder, backend: provider.name }, 'Started watching remote storage prefix');

    // Configura intervallo di check ogni 10 secondi
    const pollInterval = setInterval(async () => {
      // Se ce ne sono troppi in coda, evita di scaricare all'infinito e intasare il disco locale
      if (this.queues.get(job.id).length > 10) return;

      try {
        const blobs = await provider.list(job.watchFolder);
        for (const blobName of blobs) {
          const ext = path.extname(blobName).toLowerCase();
          if (!ALLOWED_EXTENSIONS.includes(ext)) continue;

          // Dedup: skip if already seen (blob name as key to avoid re-downloading)
          const seen = this.seen.get(job.id);
          if (seen.has(`blob:${blobName}`)) continue;
          seen.add(`blob:${blobName}`);

          const uploadDir = process.env.UPLOAD_DIR || '/app/uploads';
          if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

          const filename = path.basename(blobName);
          const destPath = path.join(uploadDir, `batch-blob-${Date.now()}-${filename.replace(/[^a-zA-Z0-9.-]/g, '_')}`);

          try {
            log.info({ jobId: job.id, blobName }, 'Downloading blob');
            await provider.downloadToFile(blobName, destPath);
            await provider.delete(blobName);

            // Add to queue — blob already removed from source, no need to dedup by destPath
            this.queues.get(job.id).push(destPath);
            log.info({ jobId: job.id, blobName, destPath }, 'Blob queued for processing');
            this._processQueue(job);
          } catch (downloadErr) {
            log.error({ err: downloadErr.message, jobId: job.id, blobName }, 'Blob download failed');
            // Remove from seen so it can be retried next poll cycle
            seen.delete(`blob:${blobName}`);
          }
        }
      } catch (err) {
        log.error({ err: err.message, jobId: job.id }, 'Blob polling error');
      }
    }, 10000);

    this.blobTimers.set(job.id, pollInterval);
  }

  async _processQueue(job) {
    const processing = this.processing.get(job.id);
    const queue = this.queues.get(job.id);

    while (queue.length > 0 && processing.size < MAX_CONCURRENT) {
      const filePath = queue.shift();
      processing.add(filePath);

      this._processFile(job, filePath).finally(() => {
        processing.delete(filePath);
        this._processQueue(job);
      });
    }
  }

  /**
   * Move a source file into the given subfolder inside the watch directory.
   * Only applies to local sourceType (blob downloads are elsewhere).
   */
  _moveSourceFile(job, filePath, subfolder) {
    if (job.sourceType === 'blob') return; // blob files are in /app/uploads, not in watchFolder
    try {
      const dir = path.join(job.watchFolder, subfolder);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const base = path.basename(filePath);
      const dest = path.join(dir, `${Date.now()}-${base}`);
      fs.renameSync(filePath, dest);
      log.debug({ jobId: job.id, from: filePath, to: dest }, 'Moved source file');
    } catch (err) {
      log.warn({ err: err.message, jobId: job.id, filePath }, 'Failed to move source file');
    }
  }

  async _processFile(job, filePath) {
    const tenantSlug = this.jobTenantSlugs.get(job.id);
    if (!tenantSlug) {
      log.error({ jobId: job.id, filePath }, 'No tenantSlug stored for job, cannot process file');
      return;
    }

    const { prisma: tenantPrisma, pool: tenantPool } = await tenantManager.getTenantClient(tenantSlug);
    const filename = path.basename(filePath);

    await tenantContext.run({ prisma: tenantPrisma, pool: tenantPool, tenantSlug }, async () => {
      try {
        // Check for duplicate
        const fileHash = await computeFileHash(filePath);
        const existing = await prisma.document.findFirst({
          where: { fileHash },
          select: { id: true },
        });

        if (existing) {
          log.info({ jobId: job.id, filename }, 'Duplicate detected, skipping');
          this._emitBatchEvent(job.id, 'batch-file-skipped', { filename, reason: 'duplicate' });
          this._moveSourceFile(job, filePath, PROCESSED_DIR_NAME);
          return;
        }

        // Copy to uploads directory
        const uploadDir = process.env.UPLOAD_DIR || '/app/uploads';
        const destFilename = `batch-${Date.now()}-${filename}`;
        const destPath = path.join(uploadDir, destFilename);
        fs.copyFileSync(filePath, destPath);

        // Detect file type
        const ext = path.extname(filename).toLowerCase();
        const mimeType = EXT_MIME[ext] || `image/${ext.slice(1)}`;
        const fileInfo = await detectFileType(destPath, mimeType);
        const stat = fs.statSync(destPath);

        // Modalità "cartella di fascicoli": la sottocartella di provenienza è il fascicolo
        // (find-or-create per nome sotto il progetto del job).
        let fascicoloId = null;
        if (job.sourceType !== 'blob' && job.structure === 'fascicoli' && job.progettoId) {
          const segs = path.relative(job.watchFolder, filePath).split(path.sep);
          if (segs.length > 1 && segs[0] && !segs[0].startsWith('.')) {
            try { fascicoloId = await this._resolveFascicolo(job, segs[0]); }
            catch (e) { log.warn({ err: e.message, jobId: job.id, folder: segs[0] }, 'Fascicolo find-or-create failed'); }
          }
        }

        // Analisi forense Fase 1 (come l'upload singolo, ma source = 'folder-watcher').
        // Opt-in: se disabilitata, forensicStatus null → il gate non blocca (invariato).
        const docSource = 'folder-watcher';
        let forensicStatus = null;
        let forensicReport = null;
        let forensicConfig = { enabled: false };
        try {
          const t = await systemPrisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { metadata: true } });
          forensicConfig = getForensicConfig((t?.metadata && typeof t.metadata === 'object') ? t.metadata : {});
        } catch { /* default: disabilitata */ }
        if (forensicConfig.enabled) {
          if (isCertifiedSource(docSource, forensicConfig.certifiedSources)) {
            forensicStatus = 'SKIPPED_CERTIFIED';
            forensicReport = { type: 'skipped', reason: 'certified_source', source: docSource, analyzedAt: new Date().toISOString() };
          } else {
            try {
              const fr = await analyzeForensic(destPath, mimeType, {
                fileName: filename,
                signatureCheck: forensicConfig.signatureCheck,
                imageForensics: forensicConfig.imageForensics,
                copyMove: forensicConfig.copyMove,
                verifierUrl: process.env.SIGNATURE_VERIFIER_URL,
                timeoutMs: Number(process.env.SIGNATURE_VERIFIER_TIMEOUT_MS) || 15000,
              });
              forensicStatus = fr.status;
              forensicReport = fr.report;
            } catch (e) {
              log.warn({ err: e.message, jobId: job.id, filename }, 'Analisi forense batch fallita');
            }
          }
        }

        // Create document record + increment batch counter atomically
        const doc = await prisma.$transaction(async (tx) => {
          const created = await tx.document.create({
            data: {
              filename: destFilename,
              originalName: filename,
              mimeType,
              fileSize: stat.size,
              filePath: destPath,
              fileHash,
              isDigital: fileInfo.isDigital,
              pageCount: fileInfo.pageCount,
              rawText: fileInfo.extractedText || null,
              uploadedById: job.createdById,
              batchJobId: job.id,
              dipartimentoId: job.dipartimentoId,
              progettoId: job.progettoId,
              fascicoloId,
              source: docSource,
              forensicStatus,
              forensicReport,
              status: 'UPLOADED',
            },
          });
          await tx.batchJob.update({
            where: { id: job.id },
            data: { totalFiles: { increment: 1 } },
          });
          // Nuovo file su un job già "completato": torna ACTIVE finché non è elaborato
          await tx.batchJob.updateMany({ where: { id: job.id, status: 'COMPLETED' }, data: { status: 'ACTIVE' } });
          return created;
        });

        this._emitBatchEvent(job.id, 'batch-file-added', { filename, docId: doc.id });

        // Run pipeline asynchronously via Queue (pass tenantSlug so worker can set context)
        const opts = job.processingOpts || {};
        await addDocumentToQueue(doc.id, {
          method: opts.method,
          engine: opts.engine,
          provider: opts.provider || process.env.DEFAULT_LLM_PROVIDER,
          model: opts.model,
          extractionStrategy: opts.extractionStrategy,
          forcedTemplateId: opts.forcedTemplateId,
          forcedCategory: opts.forcedCategory, // tipologia forzata (ingestione da ambito "tipologia")
        }, 5, tenantSlug);

        this._emitBatchEvent(job.id, 'batch-file-queued', { filename, docId: doc.id });
        log.info({ jobId: job.id, filename, docId: doc.id }, 'File queued for pipeline');

        // Move the source file out of the watch folder so it's not reprocessed on restart
        this._moveSourceFile(job, filePath, PROCESSED_DIR_NAME);
      } catch (err) {
        log.error({ err: err.message, jobId: job.id, filename }, 'Error processing file');

        await prisma.batchJob.update({
          where: { id: job.id },
          data: { failedFiles: { increment: 1 } },
        }).catch(() => {});

        this._emitBatchEvent(job.id, 'batch-file-failed', { filename, error: err.message });
        this._moveSourceFile(job, filePath, FAILED_DIR_NAME);
      }
    });
  }

  _emitBatchEvent(jobId, event, data) {
    if (this.io) {
      this.io.emit(event, { jobId, ...data });
    }
  }

  async stopWatching(jobId) {
    const watcher = this.watchers.get(jobId);
    if (watcher) {
      await watcher.close();
      this.watchers.delete(jobId);
    }

    const timer = this.blobTimers.get(jobId);
    if (timer) {
      clearInterval(timer);
      this.blobTimers.delete(jobId);
    }

    const scan = this.scanTimers.get(jobId);
    if (scan) {
      clearInterval(scan);
      this.scanTimers.delete(jobId);
    }

    // Libera la cartella se era questo job a osservarla
    for (const [key, owner] of this.watchedFolders) {
      if (owner === jobId) this.watchedFolders.delete(key);
    }

    this.processing.delete(jobId);
    this.seen.delete(jobId);
    this.queues.delete(jobId);
    this.jobTenantSlugs.delete(jobId);
    this.fascicoloCache.delete(jobId);
    this.jobFingerprints.delete(jobId);
    log.info({ jobId }, 'Stopped watching job');
  }

  async stopAll() {
    this.stopPeriodicReconcile();
    for (const jobId of [...this.jobTenantSlugs.keys()]) {
      await this.stopWatching(jobId);
    }
  }
}

export const folderWatcher = new FolderWatcherService();
