import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redis } from '../config/redis.js';

const isProd = process.env.NODE_ENV === 'production';

// In produzione usa Redis come store (condiviso tra istanze).
// In sviluppo usa store in-memory con limiti più permissivi.
function makeStore(prefix) {
  if (!isProd) return undefined; // default in-memory
  return new RedisStore({
    sendCommand: (...args) => redis.call(...args),
    prefix: `rl:${prefix}:`,
  });
}

// Limiti: produzione / sviluppo
export const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProd ? 5000 : 50000,
  store: makeStore('global'),
  message: {
    error: 'Too Many Requests',
    message: 'Too many requests from this IP, please try again after 15 minutes.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Stricter limiter for auth endpoints (login, request-reset, reset-password)
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProd ? 50 : 500,
  store: makeStore('auth'),
  message: {
    error: 'Too Many Requests',
    message: 'Too many login attempts, please try again after 15 minutes.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Limiter for LLM/OCR processing (expensive operations)
export const processingLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isProd ? 30 : 300,
  store: makeStore('processing'),
  message: {
    error: 'Too Many Requests',
    message: 'Too many processing requests, please slow down.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});
