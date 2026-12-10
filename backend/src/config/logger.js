import pino from 'pino';

/**
 * Centralized structured logger (pino).
 *
 * Usage:
 *   import { logger } from '../config/logger.js';
 *   logger.info({ docId, userId }, 'Document processed');
 *   logger.error({ err, docId }, 'Pipeline failed');
 *
 * Child loggers add contextual fields to every log line:
 *   const log = logger.child({ module: 'queue' });
 *   log.info({ jobId }, 'Job started');
 */
const isProd = process.env.NODE_ENV === 'production';
const level = process.env.LOG_LEVEL || (isProd ? 'info' : 'debug');

export const logger = pino({
  level,
  base: {
    service: 'documind-backend',
    env: process.env.NODE_ENV || 'development',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  // In development, pretty-print to console if pino-pretty is available.
  // In production, output JSON (parsed by log aggregators).
  ...(isProd
    ? {}
    : {
        transport: {
          target: 'pino/file', // fallback: always works, no extra deps
          options: { destination: 1 }, // stdout
        },
      }),
  redact: {
    // Never log secrets or authentication tokens
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.token',
      '*.apiKey',
      '*.api_key',
    ],
    censor: '[REDACTED]',
  },
});

/**
 * Helper: create a child logger with a module tag.
 */
export function getLogger(moduleName) {
  return logger.child({ module: moduleName });
}
