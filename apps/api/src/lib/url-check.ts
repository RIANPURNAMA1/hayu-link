import { db } from '@hayuk/db';
import { env } from '../env';
import { log } from './log';

const RECHECK_AFTER = 7 * 24 * 3600_000;
const BATCH = 200;
export const DANGEROUS_REASON = 'Tercatat sebagai situs berbahaya oleh Google Web Risk';

/** Memeriksa URL ke Google Web Risk, versi komersial dari Safe Browsing. `unknown` jika tidak diatur atau tidak menjawab. */
export async function checkUrl(url: string): Promise<'safe' | 'dangerous' | 'unknown'> {
  if (!env.WEB_RISK_API_KEY) return 'unknown';
  const query = new URLSearchParams({ uri: url, key: env.WEB_RISK_API_KEY });
  for (const type of ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE']) query.append('threatTypes', type);
  try {
    const res = await fetch(`https://webrisk.googleapis.com/v1/uris:search?${query}`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const { threat } = (await res.json()) as { threat?: unknown };
    return threat ? 'dangerous' : 'safe';
  } catch (err) {
    log.warn(`Web Risk tidak menjawab: ${err instanceof Error ? err.message : 'tidak diketahui'}`);
    return 'unknown';
  }
}

/** Situs bisa berubah jadi berbahaya setelah link dibuat, jadi link aktif diperiksa ulang tiap minggu. */
export async function recheckLinks() {
  if (!env.WEB_RISK_API_KEY) return;
  const links = await db.link.findMany({
    where: { status: 'ACTIVE', OR: [{ checkedAt: null }, { checkedAt: { lt: new Date(Date.now() - RECHECK_AFTER) } }] },
    select: { id: true, slug: true, targetUrl: true },
    orderBy: { checkedAt: 'asc' },
    take: BATCH,
  });
  for (const { id, slug, targetUrl } of links) {
    const result = await checkUrl(targetUrl);
    if (result === 'unknown') return;
    // Syarat targetUrl: tujuan yang diganti pemilik selama pemeriksaan tidak ikut dinilai.
    await db.link.updateMany({
      where: { id, targetUrl, status: 'ACTIVE' },
      data: result === 'dangerous' ? { status: 'BLOCKED', blockedReason: DANGEROUS_REASON } : { checkedAt: new Date() },
    });
    if (result === 'dangerous') log.warn(`Link ${slug} diblokir otomatis`);
  }
}
