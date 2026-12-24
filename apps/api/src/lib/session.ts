import type { CookieOptions, RequestHandler, Response } from 'express';
import { db, type User } from '@hayuk/db';
import { isProduction } from '../env';
import { hashToken, newToken } from './crypto';
import { AppError } from './errors';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user: User;
    }
  }
}

export const COOKIE = isProduction ? '__Host-hayuk_session' : 'hayuk_session';
const LIFETIME = 30 * 24 * 3600_000;
const cookieOptions: CookieOptions = { httpOnly: true, secure: isProduction, sameSite: 'lax', path: '/' };

export async function startSession(res: Response, userId: number) {
  const token = newToken();
  await db.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + LIFETIME) },
  });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: LIFETIME });
}

export async function endSession(res: Response, token: unknown) {
  if (typeof token === 'string') await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  res.clearCookie(COOKIE, cookieOptions);
}

/** Pengguna dibaca ulang setiap permintaan, jadi perubahan peran atau status langsung berlaku. */
export const requireUser: RequestHandler = async (req, _res, next) => {
  const token = req.cookies[COOKIE];
  const session =
    typeof token === 'string'
      ? await db.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } })
      : null;
  if (!session || session.expiresAt <= new Date() || session.user.status !== 'ACTIVE') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Silakan masuk dulu.');
  }
  req.user = session.user;
  next();
};

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (req.user.role === 'USER') throw new AppError(403, 'FORBIDDEN', 'Halaman ini khusus admin.');
  next();
};

export const requireSuperAdmin: RequestHandler = (req, _res, next) => {
  if (req.user.role !== 'SUPER_ADMIN') throw new AppError(403, 'FORBIDDEN', 'Halaman ini khusus Super Admin.');
  next();
};
