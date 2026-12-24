import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { log } from './log';

export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  if (err instanceof ZodError) {
    const message = err.issues[0]?.message ?? 'Data tidak valid.';
    res.status(422).json({ error: { code: 'VALIDATION', message } });
    return;
  }
  // Kesalahan dari pembaca body (JSON rusak, body terlalu besar).
  if (typeof err?.status === 'number' && err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: { code: 'BAD_REQUEST', message: 'Permintaan tidak valid.' } });
    return;
  }
  log.error({ err }, 'kesalahan tak terduga');
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Terjadi kesalahan di server. Coba lagi.' } });
};
