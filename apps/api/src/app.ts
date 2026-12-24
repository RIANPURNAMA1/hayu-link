import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { db } from '@hayuk/db';
import { env } from './env';
import { AppError, errorHandler } from './lib/errors';
import { adminRouter } from './modules/admin';
import { authRouter } from './modules/auth';
import { billingRouter } from './modules/billing';
import { googleRouter } from './modules/google';
import { linksRouter } from './modules/links';
import { ownerRouter } from './modules/owner';
import { publicRouter } from './modules/public';
import { statsRouter } from './modules/stats';

export function createApp() {
  const app = express();
  // Hanya percaya X-Forwarded-For dari Nginx di mesin yang sama.
  app.set('trust proxy', 'loopback');
  app.use(helmet());

  app.get('/health', async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  });

  app.use('/api/v1', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    // Perlindungan CSRF, melengkapi cookie SameSite=Lax.
    const origin = req.get('origin');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin && origin !== env.WEB_URL) {
      throw new AppError(403, 'BAD_ORIGIN', 'Permintaan ditolak.');
    }
    next();
  });
  app.use(express.json({ limit: '32kb' }), cookieParser());
  app.use('/api/v1', publicRouter);
  app.use('/api/v1', authRouter);
  app.use('/api/v1', googleRouter);
  app.use('/api/v1', linksRouter);
  app.use('/api/v1', statsRouter);
  app.use('/api/v1', billingRouter);
  app.use('/api/v1/admin', ownerRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use(() => {
    throw new AppError(404, 'NOT_FOUND', 'Alamat tidak ditemukan.');
  });
  app.use(errorHandler);
  return app;
}
