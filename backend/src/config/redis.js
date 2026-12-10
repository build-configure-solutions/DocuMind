/**
 * redis.js — client Redis condiviso per uso generale (non BullMQ).
 *
 * Funzioni esportate:
 *   blacklistUser(userId)    — invalida tutti i JWT di un utente (su soft-delete)
 *   unblacklistUser(userId)  — riabilita l'utente (su restore)
 *   isUserBlacklisted(userId) — check nel middleware authenticate
 *
 * In caso di errore Redis le funzioni falliscono silenziosamente (fail-open):
 * l'autenticazione non viene bloccata se Redis non è raggiungibile.
 */

import Redis from 'ioredis';
import { getLogger } from './logger.js';

const log = getLogger('redis');

const REDIS_URL = process.env.REDIS_URL;
const baseOpts = {
  lazyConnect: true,
  retryStrategy: (times) => Math.min(times * 200, 5000),
  enableOfflineQueue: true, // true per permettere a rate-limit-redis di accodare lo script LOAD all'avvio
};

export const redis = REDIS_URL
  ? new Redis(REDIS_URL, baseOpts)
  : new Redis({ host: process.env.REDIS_HOST || 'redis', port: parseInt(process.env.REDIS_PORT) || 6379, ...baseOpts });

redis.on('error', (err) => {
  // Log solo warn: Redis è opzionale per le funzionalità core
  log.warn({ err: err.message }, 'Redis (shared) errore connessione');
});

// Converte JWT_EXPIRY (es. "8h", "1d") in secondi per i TTL Redis
function parseJwtExpiry(expiry = '8h') {
  const m = String(expiry).match(/^(\d+)([smhd])$/i);
  if (!m) return 8 * 3600;
  const mul = { s: 1, m: 60, h: 3600, d: 86400 };
  return parseInt(m[1]) * (mul[m[2].toLowerCase()] || 3600);
}

// TTL leggermente superiore alla durata del JWT in modo da coprire token emessi al momento del ban
const JWT_TTL = parseJwtExpiry(process.env.JWT_EXPIRY || '8h') + 300;

/**
 * Inserisce userId nella blacklist JWT.
 * Ogni richiesta con un token appartenente a questo userId verrà rifiutata
 * finché il token non scade naturalmente (o il TTL Redis non scade).
 */
export async function blacklistUser(userId) {
  try {
    await redis.setex(`jwt:blocked:${userId}`, JWT_TTL, '1');
    log.info({ userId }, 'JWT blacklist: utente bloccato');
  } catch (err) {
    log.warn({ err: err.message, userId }, 'JWT blacklist: impossibile bloccare utente (Redis non disponibile)');
  }
}

/**
 * Rimuove userId dalla blacklist JWT (restore utente).
 */
export async function unblacklistUser(userId) {
  try {
    await redis.del(`jwt:blocked:${userId}`);
    log.info({ userId }, 'JWT blacklist: utente riabilitato');
  } catch (err) {
    log.warn({ err: err.message, userId }, 'JWT blacklist: impossibile riabilitare utente');
  }
}

/**
 * Ritorna true se l'utente è nella blacklist.
 * In caso di errore Redis ritorna false (fail-open: non blocca l'accesso).
 */
// Se AUTH_FAIL_CLOSED_ON_REDIS_ERROR=true, un errore Redis NEGA l'accesso (fail-closed)
// anziché consentirlo. Default: fail-open (priorità alla disponibilità — un Redis
// momentaneamente irraggiungibile non deve bloccare tutti i login).
const BLACKLIST_FAIL_CLOSED = process.env.AUTH_FAIL_CLOSED_ON_REDIS_ERROR === 'true';

export async function isUserBlacklisted(userId) {
  try {
    return (await redis.exists(`jwt:blocked:${userId}`)) === 1;
  } catch (err) {
    if (BLACKLIST_FAIL_CLOSED) {
      log.error({ err: err.message, userId }, 'JWT blacklist: Redis non raggiungibile — accesso negato (fail-closed)');
      throw new Error('Authentication temporarily unavailable');
    }
    return false; // fail-open (default)
  }
}
