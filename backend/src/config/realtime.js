/**
 * realtime.js — SCALE-2 (split container)
 *
 * Quando API, worker e watcher girano in PROCESSI separati, il worker/watcher non
 * possono emettere direttamente sui socket dei client (che sono connessi al processo
 * API). Soluzione standard Socket.IO multi-processo:
 *
 *   - processo API     → `@socket.io/redis-adapter` sul server Socket.IO: riceve via
 *                        Redis gli eventi pubblicati dagli altri processi e li consegna
 *                        ai client connessi (oltre a fare da fan-out tra repliche API).
 *   - worker/watcher   → `@socket.io/redis-emitter`: un emitter "headless" (nessun server
 *                        Socket.IO) che PUBBLICA gli eventi su Redis. Stessa API di `io`
 *                        (`.to(room).emit(...)`, `.emit(...)`) → drop-in per setQueueIO /
 *                        folderWatcher.setIO.
 *
 * In modalità monolite (PROCESS_ROLE=all) niente di tutto questo: worker e watcher usano
 * direttamente il `io` in-process (un solo processo → nessun adapter/emitter necessario).
 */

import Redis from 'ioredis';
import { createAdapter } from '@socket.io/redis-adapter';
import { Emitter } from '@socket.io/redis-emitter';
import { getLogger } from './logger.js';

const log = getLogger('realtime');

/** Crea un client ioredis dalla stessa configurazione usata da BullMQ (REDIS_URL o host/port). */
export function makeRedisClient() {
  if (process.env.REDIS_URL) {
    return new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
  }
  return new Redis({
    host: process.env.REDIS_HOST || 'redis',
    port: process.env.REDIS_PORT || 6379,
    maxRetriesPerRequest: null,
  });
}

/**
 * Aggancia il Redis adapter al server Socket.IO del processo API.
 * Da chiamare SOLO nel ruolo `api` (clustered): consente di consegnare ai client
 * gli eventi emessi dai processi worker/watcher (via emitter) e il fan-out tra repliche.
 */
export function attachRealtimeAdapter(io) {
  const pubClient = makeRedisClient();
  const subClient = pubClient.duplicate();
  pubClient.on('error', (err) => log.error({ err: err.message }, 'Redis adapter pub error'));
  subClient.on('error', (err) => log.error({ err: err.message }, 'Redis adapter sub error'));
  io.adapter(createAdapter(pubClient, subClient));
  log.info('Socket.IO Redis adapter agganciato (fan-out multi-processo abilitato)');
  return { pubClient, subClient };
}

/**
 * Crea un emitter headless per i processi worker/watcher: pubblica gli eventi Socket.IO
 * su Redis senza avviare un server Socket.IO. L'API (con l'adapter) li recapita ai client.
 * Espone la stessa interfaccia di `io` usata dal worker/watcher: `.to(room).emit()` e `.emit()`.
 */
export function createRealtimeEmitter() {
  const client = makeRedisClient();
  client.on('error', (err) => log.error({ err: err.message }, 'Redis emitter error'));
  log.info('Socket.IO Redis emitter creato (worker/watcher → client via Redis)');
  return new Emitter(client);
}
