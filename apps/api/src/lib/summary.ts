import { db, Prisma, wibDay, WIB_OFFSET_MS } from '@hayuk/db';

const DAY = 24 * 3600_000;
/** Klik bisa terlambat ditulis jika database sempat mati, jadi beberapa hari terakhir selalu diperiksa lagi. */
const RECHECK_DAYS = 7;

export const COUNTS = Prisma.sql`COUNT(*) AS clicks, COUNT(DISTINCT visitor_hash) AS visitors`;
export const WIB_DAY = Prisma.sql`DATE_FORMAT(clicked_at + INTERVAL 7 HOUR, '%Y-%m-%d')`;

/** Cara membaca tiap rincian dari tabel klik. Teks kosong berarti tidak diketahui. */
export const DIMENSIONS = {
  total: Prisma.sql`''`,
  hour: Prisma.sql`CAST(HOUR(clicked_at + INTERVAL 7 HOUR) AS CHAR)`,
  source: Prisma.sql`COALESCE(utm_source, referrer_host, '')`,
  country: Prisma.sql`COALESCE(country, '')`,
  city: Prisma.sql`COALESCE(CONCAT(city, ', ', country), '')`,
  device: Prisma.sql`device`,
  os: Prisma.sql`COALESCE(os, '')`,
  browser: Prisma.sql`COALESCE(browser, '')`,
};
export type Dimension = keyof typeof DIMENSIONS;

async function summarizeDay(day: string, start: Date, lastClickId: bigint) {
  const end = new Date(start.getTime() + DAY);
  await db.$transaction(
    async (tx) => {
      await tx.clickSummary.deleteMany({ where: { day } });
      for (const [dimension, column] of Object.entries(DIMENSIONS)) {
        await tx.$executeRaw`
          INSERT INTO click_summaries (user_id, dimension, link_id, day, name, clicks, visitors)
          SELECT links.user_id, ${dimension}, per_link.link_id, ${day}, per_link.name, per_link.clicks, per_link.visitors
          FROM (
            SELECT link_id, ${column} AS name, ${COUNTS} FROM clicks
            WHERE clicked_at >= ${start} AND clicked_at < ${end} AND is_bot = 0 GROUP BY link_id, name
          ) AS per_link JOIN links ON links.id = per_link.link_id`;
      }
      await tx.$executeRaw`
        INSERT INTO click_summaries (user_id, dimension, link_id, day, name, clicks, visitors)
        SELECT user_id, dimension, 0, day, name, SUM(clicks), SUM(visitors) FROM click_summaries
        WHERE day = ${day} AND link_id > 0 GROUP BY user_id, dimension, day, name`;
      await tx.summarizedDay.upsert({ where: { day }, create: { day, lastClickId }, update: { lastClickId } });
    },
    // READ COMMITTED: membaca klik tanpa menahan klik baru yang sedang ditulis redirect.
    { isolationLevel: 'ReadCommitted', timeout: 120_000 },
  );
}

/** Meringkas semua hari WIB yang sudah selesai. Aman diulang kapan saja. */
export async function summarizeClicks() {
  const [first] = await db.$queryRaw<{ at: Date | null }[]>`SELECT MIN(clicked_at) AS at FROM clicks`;
  if (!first?.at) return;
  const done = new Map((await db.summarizedDay.findMany()).map((r) => [r.day, r.lastClickId]));
  const today = wibDay(new Date());
  const recheckFrom = wibDay(new Date(Date.now() - RECHECK_DAYS * DAY));
  for (let time = Date.parse(`${wibDay(first.at)}T00:00:00Z`) - WIB_OFFSET_MS; ; time += DAY) {
    const start = new Date(time);
    const day = wibDay(start);
    if (day >= today) return;
    const known = done.get(day);
    if (known !== undefined && day < recheckFrom) continue;
    const [last] = await db.$queryRaw<{ id: bigint | null }[]>`
      SELECT MAX(id) AS id FROM clicks WHERE clicked_at >= ${start} AND clicked_at < ${new Date(time + DAY)}`;
    const lastClickId = BigInt(last?.id ?? 0);
    if (known === undefined || lastClickId > known) await summarizeDay(day, start, lastClickId);
  }
}
