import { Router } from 'express';
import { z } from 'zod';
import { activePlan, db, linkState, Prisma, type Link } from '@hayuk/db';
import { env, mustVerify } from '../env';
import { hashPassword } from '../lib/crypto';
import { AppError } from '../lib/errors';
import { createLinkSchema, randomSlug, slugSchema, updateLinkSchema } from '../lib/link-input';
import { requireUser } from '../lib/session';
import { getPlans } from '../lib/settings';
import { checkUrl } from '../lib/url-check';

const PAGE_SIZE = 20;

export const linksRouter = Router();
linksRouter.use('/links', requireUser);

export const publicLink = (link: Link) => {
  const { passwordHash, userId: _userId, checkedAt: _checkedAt, ...rest } = link;
  return { ...rest, hasPassword: passwordHash !== null, state: linkState(link), shortUrl: `${env.SHORT_URL}/${link.slug}` };
};

/** Link milik orang lain dijawab 404, sama seperti link yang tidak ada. */
export async function findOwnLink(rawId: unknown, userId: number) {
  const id = z.coerce.number().int().positive().max(4294967295).safeParse(rawId);
  const link = id.success ? await db.link.findFirst({ where: { id: id.data, userId } }) : null;
  if (!link) throw new AppError(404, 'NOT_FOUND', 'Link tidak ditemukan.');
  return link;
}

function checkSchedule(startsAt: Date | null, expiresAt: Date | null) {
  if (startsAt && expiresAt && expiresAt <= startsAt) {
    throw new AppError(422, 'VALIDATION', 'Waktu berakhir harus setelah waktu mulai.');
  }
}

/** Mengembalikan waktu pemeriksaan, atau null jika layanan pemeriksa tidak menjawab; link itu diperiksa lagi berkala. */
async function assertSafe(url: string) {
  const result = await checkUrl(url);
  if (result === 'dangerous') {
    throw new AppError(422, 'UNSAFE_URL', 'URL tujuan ini tercatat sebagai situs berbahaya, jadi tidak bisa dipendekkan.');
  }
  return result === 'safe' ? new Date() : null;
}

const isDuplicate = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

linksRouter.post('/links', async (req, res) => {
  const { slug, password, ...input } = createLinkSchema.parse(req.body);
  if (mustVerify(req.user)) throw new AppError(403, 'EMAIL_UNVERIFIED', 'Verifikasi emailmu dulu sebelum membuat link.');
  checkSchedule(input.startsAt ?? null, input.expiresAt ?? null);
  const today = await db.link.count({ where: { userId: req.user.id, createdAt: { gt: new Date(Date.now() - 24 * 3600_000) } } });
  const { linksPerDay, name } = activePlan(req.user, await getPlans());
  if (today >= linksPerDay) {
    throw new AppError(403, 'PLAN_LIMIT', `Batas ${linksPerDay} link baru per 24 jam di paket ${name} sudah tercapai.`);
  }
  const checkedAt = await assertSafe(input.targetUrl);
  const data = { ...input, checkedAt, userId: req.user.id, passwordHash: password ? await hashPassword(password) : null };

  for (let attempt = 0; ; attempt++) {
    try {
      const link = await db.link.create({ data: { ...data, slug: slug ?? randomSlug() } });
      res.status(201).json({ link: publicLink(link) });
      return;
    } catch (err) {
      if (!isDuplicate(err)) throw err;
      if (slug) throw new AppError(409, 'SLUG_TAKEN', 'Alamat pendek ini sudah dipakai. Pilih yang lain.');
      if (attempt >= 5) throw err;
    }
  }
});

linksRouter.get('/links', async (req, res) => {
  const { q, status, sort, page } = z
    .object({
      q: z.string().trim().max(200).default(''),
      status: z.enum(['ALL', 'ACTIVE', 'DISABLED', 'ARCHIVED', 'BLOCKED']).default('ALL'),
      sort: z.enum(['newest', 'clicks']).default('newest'),
      page: z.coerce.number().int().min(1).max(100_000).default(1),
    })
    .parse(req.query);
  // Prisma tidak meng-escape wildcard LIKE.
  const like = q.replace(/[\\%_]/g, '\\$&');
  const where: Prisma.LinkWhereInput = {
    userId: req.user.id,
    status: status === 'ALL' ? { not: 'ARCHIVED' } : status,
    ...(like && { OR: [{ slug: { contains: like } }, { title: { contains: like } }, { targetUrl: { contains: like } }] }),
  };
  const [total, links] = await Promise.all([
    db.link.count({ where }),
    db.link.findMany({
      where,
      orderBy: [sort === 'clicks' ? { clickCount: 'desc' } : { createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  res.json({ links: links.map(publicLink), total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) });
});

linksRouter.get('/links/availability', async (req, res) => {
  const parsed = slugSchema.safeParse(req.query.slug);
  if (!parsed.success) {
    res.json({ available: false, message: parsed.error.issues[0]?.message });
    return;
  }
  const taken = await db.link.findUnique({ where: { slug: parsed.data }, select: { id: true } });
  res.json(taken ? { available: false, message: 'Alamat pendek ini sudah dipakai.' } : { available: true });
});

linksRouter.get('/links/:id', async (req, res) => {
  const link = await findOwnLink(req.params.id, req.user.id);
  const changes = await db.linkChange.findMany({
    where: { linkId: link.id },
    select: { id: true, oldUrl: true, newUrl: true, createdAt: true },
    orderBy: { id: 'desc' },
    take: 20,
  });
  res.json({ link: publicLink(link), changes });
});

linksRouter.patch('/links/:id', async (req, res) => {
  const link = await findOwnLink(req.params.id, req.user.id);
  if (link.status === 'BLOCKED') throw new AppError(403, 'BLOCKED', 'Link ini diblokir admin dan tidak bisa diubah.');
  const { password, ...input } = updateLinkSchema.parse(req.body);
  checkSchedule(
    input.startsAt === undefined ? link.startsAt : input.startsAt,
    input.expiresAt === undefined ? link.expiresAt : input.expiresAt,
  );
  const passwordHash = password ? await hashPassword(password) : password;
  const checkedAt = input.targetUrl && input.targetUrl !== link.targetUrl ? await assertSafe(input.targetUrl) : undefined;

  const updated = await db.$transaction(async (tx) => {
    // Syarat status mencegah blokir admin yang masuk bersamaan tertimpa.
    const { count } = await tx.link.updateMany({
      where: { id: link.id, status: { not: 'BLOCKED' } },
      data: { ...input, passwordHash, checkedAt },
    });
    if (count !== 1) throw new AppError(403, 'BLOCKED', 'Link ini diblokir admin dan tidak bisa diubah.');
    if (input.targetUrl && input.targetUrl !== link.targetUrl) {
      await tx.linkChange.create({
        data: { linkId: link.id, userId: req.user.id, oldUrl: link.targetUrl, newUrl: input.targetUrl },
      });
    }
    return tx.link.findUniqueOrThrow({ where: { id: link.id } });
  });
  res.json({ link: publicLink(updated) });
});
