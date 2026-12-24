import { Router } from 'express';
import { z } from 'zod';
import { db } from '@hayuk/db';
import { env, google, isProduction, signupOpen } from '../env';
import { AppError } from '../lib/errors';
import { consume, limiters } from '../lib/rate-limit';
import { emailSchema } from '../lib/schemas';
import { getBank, getPlans } from '../lib/settings';

/** Bisa dibuka tanpa masuk. */
export const publicRouter = Router();

/** Untuk pemantau: lewat alamat dashboard, sekaligus menguji Nginx dan database. */
publicRouter.get('/health', async (_req, res) => {
  await db.$queryRaw`SELECT 1`;
  res.json({ ok: true });
});

publicRouter.get('/config', async (_req, res) => {
  const [plans, bank] = await Promise.all([getPlans(), getBank()]);
  res.json({
    plans: Object.values(plans),
    signupOpen,
    // Saat development tombolnya tetap tampil dan memberi tahu cara menyetelnya.
    googleLogin: google !== null || !isProduction,
    paymentReady: bank !== null,
    businessName: env.BUSINESS_NAME,
    supportEmail: env.SUPPORT_EMAIL || null,
    analyticsId: env.GA_MEASUREMENT_ID || null,
    shortHost,
  });
});

const shortHost = new URL(env.SHORT_URL).host;

/** Menerima "https://hayu.id/promo", "hayu.id/promo", atau "promo". */
const reportedSlug = z
  .string({ error: 'Alamat link wajib diisi.' })
  .trim()
  .min(1, 'Alamat link wajib diisi.')
  .max(500, 'Alamat link terlalu panjang.')
  .transform((raw) => raw.replace(/^https?:\/\//i, '').split(/[?#]/)[0]!.toLowerCase())
  .transform((s) => (s.startsWith(`${shortHost}/`) ? s.slice(shortHost.length + 1) : s).replace(/\/$/, ''));

publicRouter.post('/reports', async (req, res) => {
  await consume(limiters.reportPerIp, req.ip ?? '');
  const { link: slug, ...input } = z
    .object({
      link: reportedSlug,
      reason: z.enum(['PHISHING', 'MALWARE', 'SPAM', 'ILLEGAL', 'OTHER'], { error: 'Pilih jenis masalahnya.' }),
      note: z.string().trim().max(1000, 'Penjelasan maksimal 1.000 karakter.').transform((s) => s || null).optional(),
      reporterEmail: z.union([z.literal('').transform(() => null), emailSchema]).optional(),
    })
    .parse(req.body);
  const link = await db.link.findUnique({ where: { slug }, select: { id: true } });
  if (!link) throw new AppError(404, 'NOT_FOUND', `Link tidak ditemukan. Contoh alamat yang benar: ${shortHost}/promo`);
  await db.report.create({ data: { ...input, linkId: link.id } });
  res.status(204).end();
});
