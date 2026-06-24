import type { ErrorRequestHandler } from 'express';
import { HttpError } from '../lib/errors.js';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err.status && err.errors) {
    res.status(err.status).json({ message: 'Request validation failed', errors: err.errors });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.statusCode).json({ message: err.message, ...(err.details ?? {}) });
    return;
  }

  console.error(err);
  res.status(500).json({ message: 'Internal server error' });
};
