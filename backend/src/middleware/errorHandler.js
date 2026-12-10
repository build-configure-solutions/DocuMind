import { getLogger } from '../config/logger.js';

const log = getLogger('errorHandler');

export function errorHandler(err, req, res, next) {
  log.error({
    err: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    path: req.path,
    method: req.method,
  }, 'Request error');

  // Prisma errors
  if (err.code === 'P2002') {
    return res.status(409).json({
      error: 'Conflict',
      message: 'A record with this value already exists.',
      field: err.meta?.target,
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({
      error: 'Not Found',
      message: 'The requested resource was not found.',
    });
  }

  // Multer errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: 'File Too Large',
      message: 'File size exceeds the maximum allowed size (50MB).',
    });
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Unexpected file field.',
    });
  }

  // Richiesta multipart malformata (busboy): errore del client, non del server
  if (typeof err.message === 'string' && /^(Multipart: |Unexpected end of form|Malformed part header)/.test(err.message)) {
    return res.status(400).json({ error: 'Bad Request', message: 'Richiesta di upload non valida (multipart malformato o senza file).' });
  }

  // Errori applicativi con statusCode 4xx esplicito: il messaggio è pensato per l'utente
  if (err.statusCode >= 400 && err.statusCode < 500) {
    return res.status(err.statusCode).json({ error: err.name || 'Bad Request', message: err.message });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid authentication token.',
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentication token has expired.',
    });
  }

  // Default error
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    error: err.name || 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'An unexpected error occurred.',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}
