import Bowser from 'bowser';
import { isbot } from 'isbot';

/** Browser asli selalu mengirim User-Agent, jadi yang kosong dianggap bot. */
export const isBotAgent = (ua: string) => ua === '' || isbot(ua);

// Browser di dalam aplikasi menyamar sebagai Chrome atau Safari.
const IN_APP: [RegExp, string][] = [
  [/Instagram/i, 'Instagram'],
  [/FBAN|FBAV/, 'Facebook'],
  [/musical_ly|BytedanceWebview|TikTok/i, 'TikTok'],
  [/\bLine\//, 'LINE'],
];

/** Potong per karakter utuh, supaya nilai aneh tidak pernah ditolak database. */
export const clip = (value: string, max: number) => [...value].slice(0, max).join('');

export function parseAgent(ua: string) {
  const parsed = ua ? Bowser.parse(ua) : null;
  const type = parsed?.platform.type;
  const browser = IN_APP.find(([pattern]) => pattern.test(ua))?.[1] ?? parsed?.browser.name;
  return {
    device: type === 'mobile' || type === 'tablet' || type === 'desktop' ? type : 'other',
    os: parsed?.os.name ? clip(parsed.os.name, 40) : null,
    browser: browser ? clip(browser, 40) : null,
  };
}

/** Hanya nama situsnya; alamat lengkap bisa memuat data pribadi. */
export function referrerHost(referrer: unknown): string | null {
  if (typeof referrer !== 'string' || !referrer) return null;
  try {
    return new URL(referrer).hostname.replace(/^www\./, '').slice(0, 191) || null;
  } catch {
    return null;
  }
}

export function utmSource(value: unknown): string | null {
  return typeof value === 'string' ? clip(value.trim().toLowerCase(), 100) || null : null;
}
