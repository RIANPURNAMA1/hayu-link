import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@hayuk/db';
import { loadGeo, locate } from '../src/geo';
import { ClickRecorder, type RawClick } from '../src/recorder';
import { isBotAgent, parseAgent, referrerHost, utmSource } from '../src/visitor';
import { CHROME, clearDb, makeLink } from './helpers';

const click = (linkId: number, extra: Partial<RawClick> = {}): RawClick => ({
  linkId, at: new Date(), ip: '114.4.4.4', userAgent: CHROME, referrerHost: null, utmSource: null, ...extra,
});

beforeAll(loadGeo);
beforeEach(clearDb);
afterAll(() => db.$disconnect());

describe('pengenalan pengunjung', () => {
  it.each(['', 'WhatsApp/2.23.20.0 A', 'TelegramBot (like TwitterBot)', 'facebookexternalhit/1.1', 'Twitterbot/1.0', 'curl/8.0', 'Slackbot-LinkExpanding 1.0', 'Mozilla/5.0 (compatible; Googlebot/2.1)'])(
    'bot: "%s"', (ua) => expect(isBotAgent(ua)).toBe(true));

  const IG = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0.0';
  const FB = 'Mozilla/5.0 (Linux; Android 13; SM-A135F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/440.0;]';
  const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0';
  it.each([
    [CHROME, 'mobile', 'Android', 'Chrome'],
    [IG, 'mobile', 'iOS', 'Instagram'],
    [FB, 'mobile', 'Android', 'Facebook'],
    [WIN, 'desktop', 'Windows', 'Microsoft Edge'],
  ])('orang: %s', (ua, device, os, browser) => {
    expect(isBotAgent(ua)).toBe(false);
    expect(parseAgent(ua)).toEqual({ device, os, browser });
  });

  it('lokasi, situs asal, dan utm', () => {
    expect(locate('114.4.4.4').country).toBe('ID');
    expect(locate('::ffff:114.4.4.4').country).toBe('ID');
    expect(locate('2404:c0::1').country).toBe('ID');
    expect(locate('127.0.0.1')).toEqual({ country: null, city: null });
    expect(locate('ngawur')).toEqual({ country: null, city: null });
    expect(referrerHost('https://l.instagram.com/?u=x')).toBe('l.instagram.com');
    expect(referrerHost('ngawur')).toBeNull();
    expect(utmSource('  IG ')).toBe('ig');
    expect(utmSource(['a', 'b'])).toBeNull();
  });
});

describe('antrean klik', () => {
  it('menulis klik, tidak menghitung bot, dan tidak menyimpan IP', async () => {
    const link = await makeLink();
    const recorder = new ClickRecorder();
    recorder.push(click(link.id));
    recorder.push(click(link.id));
    recorder.push(click(link.id, { ip: '8.8.8.8', utmSource: '😀'.repeat(200).slice(0, 200) }));
    recorder.push(click(link.id, { userAgent: 'WhatsApp/2.23.20.0 A' }));
    expect(await recorder.close()).toBe(0);
    const rows = await db.click.findMany();
    expect(rows).toHaveLength(4);
    expect(rows.filter((r) => r.isBot)).toHaveLength(1);
    expect(new Set(rows.filter((r) => !r.isBot).map((r) => r.visitorHash)).size).toBe(2);
    expect(JSON.stringify(rows, (_k, v) => (typeof v === 'bigint' ? String(v) : v))).not.toContain('114.4.4.4');
    const after = await db.link.findUniqueOrThrow({ where: { id: link.id } });
    expect(after.clickCount).toBe(3);
    expect(after.updatedAt).toEqual(link.updatedAt);
  });

  it('orang yang sama di hari WIB berbeda mendapat sidik berbeda', async () => {
    const link = await makeLink();
    const recorder = new ClickRecorder();
    // 16.59 dan 17.01 UTC berarti 23.59 dan 00.01 WIB.
    for (const at of ['2026-12-20T16:58:00Z', '2026-12-20T16:59:00Z', '2026-12-20T17:01:00Z']) recorder.push(click(link.id, { at: new Date(at) }));
    await recorder.close();
    const hashes = (await db.click.findMany({ orderBy: { clickedAt: 'asc' } })).map((r) => r.visitorHash);
    expect(hashes[0]).toBe(hashes[1]);
    expect(hashes[1]).not.toBe(hashes[2]);
  });

  it('tidak kehilangan klik saat ramai, saat database gagal sesaat, dan saat ditutup', async () => {
    const written: number[] = [];
    let failures = 2;
    const recorder = new ClickRecorder(async (batch) => {
      await new Promise((r) => setTimeout(r, 2));
      if (failures-- > 0) throw new Error('mati');
      written.push(...batch.map((c) => c.linkId));
    });
    const all = Array.from({ length: 2500 }, (_, i) => i);
    for (const i of all) {
      recorder.push(click(i));
      if (i % 200 === 0) await new Promise((r) => setTimeout(r, 1));
    }
    expect(await recorder.close(5, 5)).toBe(0);
    expect(written).toEqual(all);
  });
});
