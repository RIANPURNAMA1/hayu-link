import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { verify } from '@node-rs/argon2';
import express, { type ErrorRequestHandler, type Request, type Response } from 'express';
import { RateLimiterMemory } from 'rate-limiter-flexible';
import { db, linkState, SLUG_PATTERN, type Link, type LinkState } from '@hayuk/db';
import { env } from './env';
import { log } from './log';
import { messagePage, passwordPage } from './pages';
import type { ClickRecorder } from './recorder';
import { clip, referrerHost, utmSource } from './visitor';

const NOT_FOUND = [404, 'Link tidak ditemukan', 'Periksa lagi alamatnya, atau minta link yang benar dari pengirimnya.'] as const;

const UNAVAILABLE: Record<Exclude<LinkState, 'ACTIVE'>, readonly [number, string, string]> = {
  SCHEDULED: [403, 'Link belum dibuka', ''],
  EXPIRED: [410, 'Link sudah berakhir', 'Masa berlaku link ini sudah habis.'],
  DISABLED: [410, 'Link tidak aktif', 'Pemilik menonaktifkan link ini.'],
  ARCHIVED: [410, 'Link tidak aktif', 'Pemilik menonaktifkan link ini.'],
  BLOCKED: [403, 'Link diblokir', 'Link ini diblokir karena melanggar ketentuan.'],
};

const openingTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Jakarta' });

const require = createRequire(import.meta.url);
const FONTS = ['inter-tight', 'inter'].map((name) => ({
  name,
  data: readFileSync(require.resolve(`@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`)),
}));

function send(res: Response, status: number, html: string) {
  res
    .status(status)
    .set({
      'X-Robots-Tag': 'noindex',
      'Referrer-Policy': 'no-referrer',
      // Sengaja tanpa form-action: Chrome menerapkannya juga ke redirect setelah password benar.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'",
    })
    .type('html')
    .send(html);
}

export function createRedirectApp(recorder: Pick<ClickRecorder, 'push' | 'failing'>) {
  // Setiap percobaan dihitung sebelum hash diperiksa, dan dikembalikan jika benar.
  const perVisitor = new RateLimiterMemory({ points: 10, duration: 900 });
  const perLink = new RateLimiterMemory({ points: 300, duration: 900 });

  const app = express();
  app.set('trust proxy', 'loopback');
  app.disable('x-powered-by');
  app.disable('etag');
  app.use((_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    next();
  });

  app.get('/health', async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    // Link tetap terbuka, tetapi pemantau harus tahu bahwa klik tidak tertulis.
    res.status(recorder.failing ? 503 : 200).json({ ok: !recorder.failing });
  });
  app.get('/', (_req, res) => send(res, 200, messagePage('Short link Hayu', 'Buka link lengkap yang kamu terima untuk melanjutkan.')));

  // Kedua kata ini dicadangkan, jadi tidak pernah menjadi slug.
  app.get(['/lapor', '/report'], (_req, res) => res.redirect(302, `${env.WEB_URL}/lapor`));

  // Dua ruas alamat, jadi tidak pernah bentrok dengan slug.
  for (const { name, data } of FONTS) {
    app.get(`/_/${name}.woff2`, (_req, res) => {
      res.set('Cache-Control', 'public, max-age=2592000').type('font/woff2').send(data);
    });
  }

  /** Mengembalikan link yang boleh dibuka, atau mengirim halaman statusnya. */
  async function openLink(req: Request, res: Response): Promise<Link | null> {
    const slug = String(req.params.slug).toLowerCase();
    const link = SLUG_PATTERN.test(slug) ? await db.link.findUnique({ where: { slug } }) : null;
    if (!link) {
      send(res, NOT_FOUND[0], messagePage(NOT_FOUND[1], NOT_FOUND[2]));
      return null;
    }
    const state = linkState(link);
    if (state === 'ACTIVE') return link;
    const [status, title, text] = UNAVAILABLE[state];
    send(res, status, messagePage(title, state === 'SCHEDULED' ? `Link ini bisa dibuka mulai ${openingTime.format(link.startsAt!)} WIB.` : text));
    return null;
  }

  function forward(req: Request, res: Response, link: Link, status: 302 | 303, referrer: string | null) {
    res.status(status).set('Location', link.targetUrl).end();
    if (req.method === 'HEAD') return;
    recorder.push({
      linkId: link.id,
      at: new Date(),
      ip: req.ip ?? '',
      userAgent: clip(req.get('user-agent') ?? '', 1000),
      referrerHost: referrer,
      utmSource: utmSource(req.query.utm_source),
    });
  }

  app.get('/:slug', async (req, res) => {
    // Browser yang memuat duluan disuruh menunggu sampai link benar-benar diklik, supaya klik tidak terhitung lebih awal.
    if (req.get('sec-purpose')?.includes('prefetch')) {
      res.status(503).end();
      return;
    }
    const link = await openLink(req, res);
    if (!link) return;
    const referrer = referrerHost(req.get('referer'));
    if (link.passwordHash) send(res, 200, passwordPage(referrer));
    else forward(req, res, link, 302, referrer);
  });

  app.post('/:slug', express.urlencoded({ extended: false, limit: '4kb' }), async (req, res) => {
    const link = await openLink(req, res);
    if (!link) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const referrer = typeof body.ref === 'string' && body.ref ? referrerHost(`https://${body.ref}`) : null;
    if (link.passwordHash) {
      const visitorKey = `${link.id}|${req.ip}`;
      const linkKey = String(link.id);
      try {
        await perVisitor.consume(visitorKey);
        await perLink.consume(linkKey);
      } catch {
        send(res, 429, passwordPage(referrer, 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.'));
        return;
      }
      const password = typeof body.password === 'string' ? body.password.slice(0, 100) : '';
      if (!(await verify(link.passwordHash, password))) {
        send(res, 401, passwordPage(referrer, 'Password salah.'));
        return;
      }
      await Promise.all([perVisitor.reward(visitorKey), perLink.reward(linkKey)]);
    }
    forward(req, res, link, 303, referrer);
  });

  app.use((_req, res) => send(res, NOT_FOUND[0], messagePage(NOT_FOUND[1], NOT_FOUND[2])));
  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (typeof err?.status === 'number' && err.status < 500) {
      send(res, NOT_FOUND[0], messagePage(NOT_FOUND[1], NOT_FOUND[2]));
      return;
    }
    log.error({ err }, 'kesalahan tak terduga');
    send(res, 503, messagePage('Link sedang tidak bisa dibuka', 'Ada gangguan di server kami. Coba lagi sebentar lagi.'));
  };
  app.use(onError);
  return app;
}
