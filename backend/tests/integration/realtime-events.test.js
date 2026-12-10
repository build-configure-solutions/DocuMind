/**
 * REALTIME EVENTS (§B BACKLOG_SCALABILITY) — blinda l'invariante della barra di
 * avanzamento dopo lo split dei processi (SCALE-2):
 *
 *   worker/watcher --redis-emitter--> Redis --redis-adapter--> API --> client
 *
 * Un client Socket.IO connesso al processo "API" (server con redis-adapter,
 * stanza doc-<id>) deve ricevere ESATTAMENTE la sequenza di pipeline-step-update
 * pubblicata da un processo separato via redis-emitter — stesso ordine, stessi
 * step/status del golden-master (la sequenza emessa è letta da pipeline-golden.json,
 * così golden e trasporto restano agganciati alla stessa fonte di verità).
 *
 * Richiede: Redis (REDIS_URL, default redis://localhost:6379).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { io as ioClient } from 'socket.io-client';

process.env.REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

const { attachRealtimeAdapter, createRealtimeEmitter } = await import('../../src/config/realtime.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOLDEN_FILE = path.join(__dirname, '..', 'fixtures', 'pipeline-golden.json');

const DOC_ID = 'realtime-test-doc';

/** Attende che cond() sia vera (polling), con timeout esplicito. */
function waitFor(cond, { timeoutMs = 8000, intervalMs = 25 } = {}) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (cond()) return resolve();
      if (Date.now() - start > timeoutMs) return reject(new Error('waitFor: timeout'));
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}

describe('Realtime cross-processo (emitter → Redis → adapter → client)', () => {
  let httpServer, io, adapterClients, emitter, client;
  const received = [];
  const receivedGlobal = [];

  beforeAll(async () => {
    // ── Lato "API": server Socket.IO con redis-adapter ──────────────────────
    httpServer = createServer();
    io = new SocketIOServer(httpServer);
    adapterClients = attachRealtimeAdapter(io);

    // Join di test: replica la MECCANICA delle stanze dell'API reale
    // (index.js 'join-document'); l'RBAC del join è fuori scope qui.
    io.on('connection', (socket) => {
      socket.on('join-document', (documentId) => {
        socket.join(`doc-${documentId}`);
        socket.emit('joined', documentId);
      });
    });

    await new Promise((resolve) => httpServer.listen(0, resolve));
    const port = httpServer.address().port;

    // ── Lato "client browser" ────────────────────────────────────────────────
    client = ioClient(`http://localhost:${port}`, { transports: ['websocket'] });
    client.on('pipeline-step-update', (payload) => received.push(payload));
    client.on('global-document-update', (payload) => receivedGlobal.push(payload));

    await new Promise((resolve, reject) => {
      client.on('connect', resolve);
      client.on('connect_error', reject);
    });
    const joined = new Promise((resolve) => client.once('joined', resolve));
    client.emit('join-document', DOC_ID);
    await joined;

    // ── Lato "worker": emitter headless (processo separato simulato) ────────
    emitter = createRealtimeEmitter();
  }, 30000);

  afterAll(async () => {
    if (client) client.disconnect();
    if (io) io.close();
    if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
    if (adapterClients) {
      await adapterClients.pubClient.quit().catch(() => {});
      await adapterClients.subClient.quit().catch(() => {});
    }
    if (emitter?.redisClient) await emitter.redisClient.quit().catch(() => {});
  });

  it('consegna al client la sequenza canonica del golden, in ordine', async () => {
    // La sequenza emessa è QUELLA del golden-master: se il golden cambia
    // (nuovi step / status), questo test segue automaticamente.
    const golden = JSON.parse(fs.readFileSync(GOLDEN_FILE, 'utf-8'));
    const sequence = golden.events;
    expect(sequence.length).toBeGreaterThanOrEqual(10);

    for (const evt of sequence) {
      // Stesso shape di config/queue.js: { docId, step, status, ...details }
      emitter.to(`doc-${DOC_ID}`).emit('pipeline-step-update', { docId: DOC_ID, ...evt });
    }

    await waitFor(() => received.length >= sequence.length);

    expect(received).toHaveLength(sequence.length);
    expect(received.map(({ docId, ...rest }) => rest)).toEqual(sequence);
    expect(received.every((e) => e.docId === DOC_ID)).toBe(true);
  }, 20000);

  it('consegna gli eventi globali (senza stanza) emessi dal worker', async () => {
    emitter.emit('global-document-update', { docId: DOC_ID, stepKey: 'validation', status: 'completed' });
    await waitFor(() => receivedGlobal.length >= 1);
    expect(receivedGlobal[0]).toEqual({ docId: DOC_ID, stepKey: 'validation', status: 'completed' });
  }, 20000);

  it('NON consegna eventi di stanze a cui il client non è iscritto', async () => {
    const before = received.length;
    emitter.to('doc-altro-documento').emit('pipeline-step-update', { docId: 'altro', step: 'x', status: 'running' });
    // Ping globale come barriera di sincronizzazione: quando arriva, il
    // pub/sub ha già consegnato (o scartato) anche l'evento precedente.
    emitter.emit('global-document-update', { docId: 'barrier', stepKey: 'b', status: 'b' });
    await waitFor(() => receivedGlobal.some((e) => e.docId === 'barrier'));
    expect(received.length).toBe(before);
  }, 20000);
});
