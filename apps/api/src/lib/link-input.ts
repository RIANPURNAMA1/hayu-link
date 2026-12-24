import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { SLUG_PATTERN } from '@hayuk/db';
import { env } from '../env';

// Tanpa 0 o 1 l i supaya tidak salah baca.
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
export const randomSlug = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

/** Dipakai sistem atau mudah disalahgunakan untuk menyamar sebagai halaman resmi. */
const RESERVED = new Set(
  'app api admin login logout masuk keluar daftar akun account report lapor health status www mail help bantuan support static assets kebijakan privasi privacy terms ketentuan hayu hayuk'.split(' '),
);

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Alamat pendek minimal 3 karakter.')
  .max(50, 'Alamat pendek maksimal 50 karakter.')
  .regex(SLUG_PATTERN, 'Alamat pendek hanya boleh huruf, angka, dan tanda hubung di tengah.')
  .refine((s) => !RESERVED.has(s), 'Alamat pendek ini dipakai sistem. Pilih yang lain.');

const shortHost = new URL(env.SHORT_URL).host;

export const targetUrlSchema = z
  .string({ error: 'URL tujuan wajib diisi.' })
  .trim()
  .min(1, 'URL tujuan wajib diisi.')
  .transform((raw, ctx) => {
    const fail = (message: string) => {
      ctx.addIssue({ code: 'custom', message });
      return z.NEVER;
    };
    let url: URL;
    try {
      url = new URL(raw.includes('://') ? raw : `https://${raw}`);
    } catch {
      return fail('URL tujuan tidak valid.');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return fail('URL tujuan harus diawali http:// atau https://.');
    // Alamat seperti https://bank.id@situs-lain.com menipu mata, dan "mailto:a@b.id" juga berakhir di sini.
    if (url.username || url.password || !url.hostname.includes('.')) return fail('URL tujuan tidak valid.');
    if (url.host === shortHost) return fail('URL tujuan tidak boleh berupa short link lain.');
    if (url.href.length > 2048) return fail('URL tujuan terlalu panjang.');
    return url.href;
  });

const dateSchema = z.iso.datetime({ offset: true, error: 'Format waktu tidak valid.' }).transform((s) => new Date(s)).nullable();

const optional = {
  title: z
    .string()
    .trim()
    .max(200, 'Judul maksimal 200 karakter.')
    .transform((s) => s || null)
    .nullable()
    .optional(),
  password: z.string().min(4, 'Password link minimal 4 karakter.').max(100, 'Password link maksimal 100 karakter.').nullable().optional(),
  startsAt: dateSchema.optional(),
  expiresAt: dateSchema.optional(),
};

export const createLinkSchema = z.object({ targetUrl: targetUrlSchema, slug: slugSchema.optional(), ...optional }).strict();
export const updateLinkSchema = z
  .object({ targetUrl: targetUrlSchema.optional(), status: z.enum(['ACTIVE', 'DISABLED', 'ARCHIVED']).optional(), ...optional })
  .strict();
