import { once } from 'node:events';
import { Router } from 'express';
import { z } from 'zod';
import { activePlan, db, linkState, Prisma, type User, wibDay, WIB_OFFSET_MS } from '@hayuk/db';
import { AppError } from '../lib/errors';
import { requireUser } from '../lib/session';
import { getPlans } from '../lib/settings';
import { COUNTS, type Dimension, DIMENSIONS, WIB_DAY } from '../lib/summary';
import { findOwnLink } from './links';

const DAY = 24 * 3600_000;
const MAX_DAYS = 90;

export const statsRouter = Router();

const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus berbentuk YYYY-MM-DD.')
  .refine((s) => new Date(`${s}T00:00:00Z`).toJSON()?.startsWith(s), 'Tanggal tidak valid.');

/** Rentang tanggal WIB, termasuk hari pertama dan terakhir. Bawaan: 30 hari terakhir. */
const rangeSchema = z
  .object({ from: daySchema.optional(), to: daySchema.optional() })
  .transform(({ from, to = wibDay(new Date()) }) => {
    const end = new Date(midnight(to).getTime() + DAY);
    const start = from ? midnight(from) : new Date(end.getTime() - 30 * DAY);
    return { start, end, days: Math.round((end.getTime() - start.getTime()) / DAY) };
  })
  .refine((r) => r.days >= 1, 'Tanggal akhir harus sama dengan atau setelah tanggal awal.')
  .refine((r) => r.days <= MAX_DAYS, `Rentang paling lama ${MAX_DAYS} hari.`);
type Range = z.output<typeof rangeSchema>;

async function parseRange(query: unknown, user: User): Promise<Range> {
  const range = rangeSchema.parse(query);
  const { historyDays, name } = activePlan(user, await getPlans());
  if (wibDay(range.start) < wibDay(new Date(Date.now() - (historyDays - 1) * DAY))) {
    throw new AppError(403, 'PLAN_LIMIT', `Paket ${name} menampilkan analitik ${historyDays} hari terakhir.`);
  }
  return range;
}

type Count = { clicks: number; visitors: number };
/** Semua link milik pengguna, atau satu link saja. Pemanggil wajib memastikan link itu miliknya. */
type Scope = { userId: number; linkId?: number };

const midnight = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - WIB_OFFSET_MS);
const toCount = <T extends object>(row: T & Record<keyof Count, unknown>) => ({ ...row, clicks: Number(row.clicks), visitors: Number(row.visitors) });
/** Lebih dari yang ditampilkan, supaya peringkat tetap benar setelah ringkasan dan klik terbaru digabung. */
const MAX_NAMES = 200;

/** Hari yang sudah selesai dibaca dari ringkasan; sisanya, biasanya hanya hari ini, dihitung dari klik. */
async function reader({ userId, linkId }: Scope, from: Date, end: Date) {
  const [days, first] = await Promise.all([
    db.summarizedDay.findMany({ where: { day: { gte: wibDay(from), lt: wibDay(end) } } }),
    db.summarizedDay.findFirst({ orderBy: { day: 'asc' } }),
  ]);
  const done = new Set(days.map((r) => r.day));
  // Peringkasan dimulai dari klik paling awal, jadi hari sebelum itu pasti kosong.
  const isDone = (day: string) => done.has(day) || (first !== null && day < first.day);
  const clicksIn = (a: Date, b: Date) => Prisma.sql`
    ${linkId ? Prisma.sql`link_id = ${linkId}` : Prisma.sql`link_id IN (SELECT id FROM links WHERE user_id = ${userId})`}
    AND is_bot = 0 AND clicked_at >= ${a} AND clicked_at < ${b}`;
  const summaryIn = (dimension: Dimension, a: Date, b: Date) => Prisma.sql`
    user_id = ${userId} AND dimension = ${dimension} AND link_id = ${linkId ?? 0} AND day >= ${wibDay(a)} AND day < ${wibDay(b)}`;

  /** Awal hari pertama yang harus dihitung dari klik. Hari terakhir yang terpotong tidak bisa memakai ringkasan. */
  function split(a: Date, b: Date) {
    let at = a;
    while (at.getTime() + DAY <= b.getTime() && isDone(wibDay(at))) at = new Date(at.getTime() + DAY);
    return at;
  }

  return {
    split,
    clicksIn,
    async byDay(a: Date, b: Date) {
      const live = split(a, b);
      const rows = await Promise.all([
        a < live ? db.$queryRaw<(Count & { day: string })[]>`SELECT day, clicks, visitors FROM click_summaries WHERE ${summaryIn('total', a, live)}` : [],
        live < b
          ? db.$queryRaw<(Count & { day: string })[]>`
              SELECT ${WIB_DAY} AS day, ${COUNTS} FROM clicks WHERE ${clicksIn(live, b)} GROUP BY day`
          : [],
      ]);
      return rows.flat().map(toCount);
    },
    async byName(dimension: Dimension, a: Date, b: Date) {
      const live = split(a, b);
      type Row = Count & { name: string };
      const rows = await Promise.all([
        a < live
          ? db.$queryRaw<Row[]>`
              SELECT name, SUM(clicks) AS clicks, SUM(visitors) AS visitors FROM click_summaries
              WHERE ${summaryIn(dimension, a, live)} GROUP BY name ORDER BY clicks DESC, name LIMIT ${MAX_NAMES}`
          : [],
        live < b
          ? db.$queryRaw<Row[]>`
              SELECT ${DIMENSIONS[dimension]} AS name, ${COUNTS} FROM clicks
              WHERE ${clicksIn(live, b)} GROUP BY name ORDER BY clicks DESC, name LIMIT ${MAX_NAMES}`
          : [],
      ]);
      const merged = new Map<string, Count>();
      for (const { name, clicks, visitors } of rows.flat().map(toCount)) {
        const old = merged.get(name);
        merged.set(name, { clicks: clicks + (old?.clicks ?? 0), visitors: visitors + (old?.visitors ?? 0) });
      }
      return [...merged].map(([name, count]) => ({ name: name || null, ...count })).sort((x, y) => y.clicks - x.clicks || (x.name ?? '').localeCompare(y.name ?? ''));
    },
  };
}

const sum = (rows: Count[]): Count => rows.reduce((t, r) => ({ clicks: t.clicks + r.clicks, visitors: t.visitors + r.visitors }), { clicks: 0, visitors: 0 });

async function collect(scope: Scope, { start, end, days }: Range) {
  // Hari ini belum selesai, jadi periode pembanding dipotong di jam yang sama supaya adil.
  const span = days * DAY;
  const until = new Date(Math.max(start.getTime(), Math.min(end.getTime(), Date.now())));
  const before = new Date(start.getTime() - span);
  const read = await reader(scope, before, end);

  // Dua-dua, supaya satu pengguna dengan banyak klik tidak menghabiskan koneksi database.
  const [current, previous] = await Promise.all([read.byDay(start, end), read.byDay(before, new Date(until.getTime() - span))]);
  const [hourly, sources] = await Promise.all([read.byName('hour', start, end), read.byName('source', start, end)]);
  const [countries, cities] = await Promise.all([read.byName('country', start, end), read.byName('city', start, end)]);
  const [devices, os] = await Promise.all([read.byName('device', start, end), read.byName('os', start, end)]);
  const browsers = await read.byName('browser', start, end);

  const byDay = new Map(current.map((r) => [r.day, r]));
  const byHour = new Map(hourly.map((r) => [Number(r.name), r]));
  const point = (r: Count | undefined) => ({ clicks: r?.clicks ?? 0, visitors: r?.visitors ?? 0 });
  return {
    from: wibDay(start),
    to: wibDay(new Date(end.getTime() - 1)),
    current: sum(current),
    previous: sum(previous),
    daily: Array.from({ length: days }, (_, i) => {
      const day = wibDay(new Date(start.getTime() + i * DAY));
      return { day, ...point(byDay.get(day)) };
    }),
    hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, ...point(byHour.get(hour)) })),
    sources: sources.slice(0, 10),
    countries: countries.slice(0, 10),
    cities: cities.slice(0, 10),
    devices: devices.slice(0, 10),
    os: os.slice(0, 10),
    browsers: browsers.slice(0, 10),
  };
}

statsRouter.get('/stats/overview', requireUser, async (req, res) => {
  const range = await parseRange(req.query, req.user);
  const scope = { userId: req.user.id };
  const stats = await collect(scope, range);
  const read = await reader(scope, range.start, range.end);
  const live = read.split(range.start, range.end);
  const rows = await db.$queryRaw<{ id: number | bigint; clicks: unknown }[]>`
    SELECT id, SUM(clicks) AS clicks FROM (
      SELECT link_id AS id, clicks FROM click_summaries
      WHERE user_id = ${req.user.id} AND dimension = 'total' AND link_id > 0 AND day >= ${wibDay(range.start)} AND day < ${wibDay(live)}
      UNION ALL
      SELECT link_id, COUNT(*) FROM clicks WHERE ${read.clicksIn(live, range.end)} GROUP BY link_id
    ) AS per_link GROUP BY id ORDER BY clicks DESC, id DESC LIMIT 5`;
  const links = new Map((await db.link.findMany({ where: { id: { in: rows.map((r) => Number(r.id)) } } })).map((l) => [l.id, l]));
  const topLinks = rows.flatMap((r) => {
    const link = links.get(Number(r.id));
    return link ? [{ id: link.id, slug: link.slug, title: link.title, state: linkState(link), clicks: Number(r.clicks) }] : [];
  });
  res.json({ ...stats, topLinks });
});

statsRouter.get('/links/:id/stats', requireUser, async (req, res) => {
  const link = await findOwnLink(req.params.id, req.user.id);
  res.json(await collect({ userId: req.user.id, linkId: link.id }, await parseRange(req.query, req.user)));
});

/** Isi yang diawali tanda rumus dinetralkan supaya tidak dijalankan Excel. */
export function csvCell(value: string | null) {
  const text = value ?? '';
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}
const csvRow = (cells: (string | null)[]) => `${cells.map(csvCell).join(',')}\r\n`;

statsRouter.get('/links/:id/stats.csv', requireUser, async (req, res) => {
  const link = await findOwnLink(req.params.id, req.user.id);
  const { csv, name } = activePlan(req.user, await getPlans());
  if (!csv) throw new AppError(403, 'PLAN_LIMIT', `Unduh CSV tidak termasuk di paket ${name}.`);
  const { start, end } = await parseRange(req.query, req.user);
  res.type('text/csv; charset=utf-8');
  res.attachment(`hayu-${link.slug}-${wibDay(start)}-${wibDay(new Date(end.getTime() - 1))}.csv`);
  // BOM membuat Excel membaca huruf non-ASCII dengan benar.
  res.write('\uFEFF' + csvRow(['Waktu (WIB)', 'Sumber', 'Negara', 'Kota (perkiraan)', 'Perangkat', 'Sistem operasi', 'Browser']));
  let after = 0n;
  while (!res.destroyed) {
    const rows = await db.click.findMany({
      where: { linkId: link.id, isBot: false, clickedAt: { gte: start, lt: end }, id: { gt: after } },
      orderBy: { id: 'asc' },
      take: 2000,
    });
    if (!rows.length) break;
    after = rows.at(-1)!.id;
    const chunk = rows
      .map((c) => {
        const time = new Date(c.clickedAt.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ');
        return csvRow([time, c.utmSource ?? c.referrerHost, c.country, c.city, c.device, c.os, c.browser]);
      })
      .join('');
    if (!res.write(chunk)) await Promise.race([once(res, 'drain'), once(res, 'close')]);
  }
  res.end();
});
