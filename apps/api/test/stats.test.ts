import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, wibDay, type Prisma } from '@hayuk/db';
import { summarizeClicks } from '../src/lib/summary';
import { csvCell } from '../src/modules/stats';
import { clearDb, createUser, loginAs } from './helpers';

let agent: Awaited<ReturnType<typeof loginAs>>;
let linkId: number;
let otherId: number;
const range = { from: '2026-12-01', to: '2026-12-03' };
const click = (at: string, visitor: string, extra: Partial<Prisma.ClickCreateManyInput> = {}): Prisma.ClickCreateManyInput => ({
  linkId, clickedAt: new Date(at), visitorHash: visitor.padEnd(32, '0'), device: 'mobile', os: 'Android', browser: 'Chrome', country: 'ID', city: 'Jakarta', isBot: false, ...extra,
});

// Batas riwayat paket dihitung dari hari ini, jadi tanggalnya dikunci di dekat data uji.
vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T03:00:00Z') });

beforeEach(async () => {
  await clearDb();
  const [a, b] = [await createUser('a@uji.test'), await createUser('b@uji.test')];
  await db.user.update({ where: { id: a.id }, data: { plan: 'BISNIS' } });
  linkId = (await db.link.create({ data: { userId: a.id, slug: 'satu', targetUrl: 'https://x.test/' } })).id;
  otherId = (await db.link.create({ data: { userId: b.id, slug: 'milik-b', targetUrl: 'https://x.test/' } })).id;
  agent = await loginAs('a@uji.test');
  await db.click.createMany({
    data: [
      // 1 Des 00.00 WIB sampai 3 Des 23.59 WIB, tepat di tepi rentang.
      click('2026-11-30T17:00:00Z', 'a', { utmSource: 'ig', referrerHost: 'l.instagram.com' }),
      click('2026-12-01T02:00:00Z', 'a', { referrerHost: 'google.com' }),
      click('2026-12-03T16:59:59Z', 'b', { utmSource: '=1+1', city: null, country: null, os: null }),
      click('2026-12-03T17:00:00Z', 'c'),
      click('2026-11-30T16:59:59Z', 'd'),
      click('2026-12-02T00:00:00Z', 'e', { isBot: true }),
      click('2026-12-02T00:00:00Z', 'f', { linkId: otherId }),
    ],
  });
});
afterAll(() => db.$disconnect());

describe('analitik', () => {
  it('menghitung dalam hari WIB, tanpa bot dan tanpa link orang lain', async () => {
    const { body } = await agent.get(`/api/v1/links/${linkId}/stats`).query(range).expect(200);
    expect(body.current).toEqual({ clicks: 3, visitors: 2 });
    expect(body.previous).toEqual({ clicks: 1, visitors: 1 });
    expect(body.daily).toEqual([
      { day: '2026-12-01', clicks: 2, visitors: 1 },
      { day: '2026-12-02', clicks: 0, visitors: 0 },
      { day: '2026-12-03', clicks: 1, visitors: 1 },
    ]);
    expect(body.hourly).toHaveLength(24);
    expect([0, 9, 23].map((h) => body.hourly[h].clicks)).toEqual([1, 1, 1]);
    expect(body.sources.map((s: { name: string }) => s.name).sort()).toEqual(['=1+1', 'google.com', 'ig']);
    expect(body.cities).toEqual([{ name: 'Jakarta, ID', clicks: 2, visitors: 1 }, { name: null, clicks: 1, visitors: 1 }]);
  });

  it('ringkasan, detail, CSV, dan database cocok', async () => {
    const overview = (await agent.get('/api/v1/stats/overview').query(range).expect(200)).body;
    expect(overview.current).toEqual({ clicks: 3, visitors: 2 });
    expect(overview.topLinks).toEqual([{ id: linkId, slug: 'satu', title: null, state: 'ACTIVE', clicks: 3 }]);
    const csv = await agent.get(`/api/v1/links/${linkId}/stats.csv`).query(range).expect(200);
    expect(csv.headers['content-disposition']).toContain('hayu-satu-2026-12-01-2026-12-03.csv');
    const lines = csv.text.trim().split('\r\n');
    expect(lines).toHaveLength(1 + 3);
    expect(lines[1]).toBe('"2026-12-01 00:00:00","ig","ID","Jakarta","mobile","Android","Chrome"');
    expect(lines[3]).toContain('"\'=1+1"');
  });

  it('hasil dari ringkasan harian sama dengan hitungan langsung', async () => {
    await db.click.createMany({ data: [click('2026-12-24T01:00:00Z', 'hari-ini', { city: 'Bandung' }), click('2026-12-23T16:59:59Z', 'kemarin')] });
    const paths = [`links/${linkId}/stats`, 'stats/overview'];
    const ranges = [range, { from: '2026-12-02', to: '2026-12-24' }, { from: '2026-12-24', to: '2026-12-24' }, {}];
    const read = async () => {
      const all = [];
      for (const p of paths) for (const q of ranges) all.push((await agent.get(`/api/v1/${p}`).query(q).expect(200)).body);
      return all;
    };
    const direct = await read();
    expect(direct[1].current.clicks).toBe(4);
    await summarizeClicks();
    expect(await db.summarizedDay.count()).toBe(24);
    expect(await db.clickSummary.count({ where: { day: '2026-12-24' } })).toBe(0);
    expect(await read()).toEqual(direct);
    // Tanpa klik mentah, hari yang lewat tetap terbaca: bukti ringkasannya memang dipakai.
    await db.click.deleteMany();
    expect((await read())[0]).toEqual(direct[0]);
  });

  it('klik yang datang terlambat membuat harinya diringkas ulang', async () => {
    await summarizeClicks();
    await db.click.create({ data: click('2026-12-20T03:00:00Z', 'telat') });
    await summarizeClicks();
    const { body } = await agent.get(`/api/v1/links/${linkId}/stats`).query({ from: '2026-12-20', to: '2026-12-20' }).expect(200);
    expect(body.current).toEqual({ clicks: 1, visitors: 1 });
  });

  it('CSV lengkap melewati batas satu halaman data', async () => {
    await db.click.createMany({ data: Array.from({ length: 4500 }, () => click('2026-12-02T03:00:00Z', 'z')) });
    const csv = await agent.get(`/api/v1/links/${linkId}/stats.csv`).query(range).expect(200);
    expect(csv.text.trim().split('\r\n')).toHaveLength(1 + 4503);
  });

  it('menolak rentang yang salah dan link orang lain', async () => {
    const path = `/api/v1/links/${linkId}/stats`;
    for (const q of [{ from: '2026-12-03', to: '2026-12-01' }, { from: '2026-01-01', to: '2026-12-01' }, { from: '2026-02-30', to: '2026-03-01' }, { from: 'x' }]) {
      await agent.get(path).query(q).expect(422);
    }
    await agent.get(path).query({ from: '2026-09-04', to: '2026-12-02' }).expect(200);
    await agent.get(`/api/v1/links/${otherId}/stats`).expect(404);
    await agent.get(`/api/v1/links/${otherId}/stats.csv`).expect(404);
  });

  it('paket Gratis hanya melihat 30 hari terakhir dan tidak bisa mengunduh CSV', async () => {
    await db.user.updateMany({ data: { plan: 'FREE' } });
    const path = `/api/v1/links/${linkId}/stats`;
    await agent.get(path).query({ from: '2026-11-25', to: '2026-12-24' }).expect(200);
    for (const p of [path, '/api/v1/stats/overview']) {
      expect((await agent.get(p).query({ from: '2026-11-24', to: '2026-12-01' }).expect(403)).body.error.code).toBe('PLAN_LIMIT');
    }
    await agent.get(`${path}.csv`).query(range).expect(403);
  });

  it('bawaannya 30 hari sampai hari ini', async () => {
    const { body } = await agent.get('/api/v1/stats/overview').expect(200);
    expect(body.daily).toHaveLength(30);
    expect(body.to).toBe(wibDay(new Date()));
  });

  it('menetralkan rumus CSV', () => {
    expect(csvCell('+62')).toBe(`"'+62"`);
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell(null)).toBe('""');
  });
});
