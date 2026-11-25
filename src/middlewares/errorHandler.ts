import type { ErrorRequestHandler, RequestHandler } from 'express';
import logger from '../config/logger.js';
import { ApiError } from '../utils/apiError.js';

interface HttpLikeError {
  status?: number;
  type?: string;
}

/**
 * Turns every error into the JSON envelope. Only ApiError messages reach the
 * client; anything else is logged and answered with a generic 500.
 */
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.errors.length > 0 && { errors: err.errors }),
    });
    return;
  }

  // Errors raised by express.json() (malformed JSON, body too large).
  const { status, type } = (err ?? {}) as HttpLikeError;
  if (type === 'entity.parse.failed') {
    res.status(400).json({ success: false, message: 'Invalid JSON body' });
    return;
  }
  if (type === 'entity.too.large') {
    res.status(413).json({ success: false, message: 'Request body too large' });
    return;
  }
  if (status && status >= 400 && status < 500) {
    res.status(status).json({ success: false, message: 'Bad request' });
    return;
  }

  logger.error(`${req.method} ${req.originalUrl} failed`, err instanceof Error ? err : { err });
  res.status(500).json({ success: false, message: 'Internal server error' });
};

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.path} not found` });
};
