import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  WEB_URL: z.string().url().transform((u) => new URL(u).origin),
  SHORT_URL: z.string().url().transform((u) => new URL(u).origin).default('http://localhost:4200'),
  API_PORT: z.coerce.number().int().default(4100),
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: z.string().default(''),
  SMTP_PASSWORD: z.string().default(''),
  SIGNUP_OPEN: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  GOOGLE_CLIENT_ID: z.string().trim().default(''),
  GOOGLE_CLIENT_SECRET: z.string().trim().default(''),
  WEB_RISK_API_KEY: z.string().default(''),
  GA_MEASUREMENT_ID: z.string().trim().regex(/^(G-[A-Z0-9]+)?$/, 'Harus seperti G-XXXXXXX').default(''),
  BUSINESS_NAME: z.string().trim().default('').transform((s) => s || 'Hayu'),
  SUPPORT_EMAIL: z.string().trim().default(''),
  MAIL_FROM: z.string().default('Hayu <no-reply@example.com>'),
});

export const env = schema.parse(process.env);
export const isProduction = env.NODE_ENV === 'production';

/** Di produksi, pendaftaran umum baru terbuka jika email bisa terkirim dan URL tujuan bisa diperiksa. */
export const signupBlockers = isProduction ? (['SMTP_HOST', 'WEB_RISK_API_KEY', 'SUPPORT_EMAIL'] as const).filter((k) => !env[k]) : [];
export const signupOpen = env.SIGNUP_OPEN && !signupBlockers.length;
/** Tanpa SMTP (development) link verifikasi tidak bisa sampai ke pengguna, jadi verifikasi tidak diwajibkan. */
export const mustVerify = (user: { emailVerifiedAt: Date | null }) => env.SMTP_HOST !== '' && !user.emailVerifiedAt;
/** Kosong berarti masuk dengan Google belum disetel. */
export const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET } : null;
