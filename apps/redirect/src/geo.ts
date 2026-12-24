import { createRequire } from 'node:module';
import { isIPv4 } from 'node:net';
import { open, type Reader, type Response } from 'maxmind';
import { log } from './log';

export interface Place {
  country: string | null;
  city: string | null;
}
const UNKNOWN: Place = { country: null, city: null };

// DB-IP City Lite (CC BY 4.0). Halaman yang menampilkan hasilnya wajib menautkan DB-IP.com.
const require = createRequire(import.meta.url);
type Row = Response & { country_code?: string; city?: string };
const load = async (family: 'ipv4' | 'ipv6') => {
  try {
    return await open<Row>(require.resolve(`@ip-location-db/dbip-city-mmdb/dbip-city-${family}.mmdb`));
  } catch (err) {
    // Redirect tetap harus jalan; klik dicatat tanpa lokasi.
    log.error({ err }, `data GeoIP ${family} tidak bisa dibuka`);
    return null;
  }
};

let readers: { v4: Reader<Row> | null; v6: Reader<Row> | null } = { v4: null, v6: null };
export async function loadGeo() {
  const [v4, v6] = await Promise.all([load('ipv4'), load('ipv6')]);
  readers = { v4, v6 };
}

export function locate(rawIp: string): Place {
  const ip = rawIp.replace(/^::ffff:(?=\d+\.)/i, '');
  try {
    const row = (isIPv4(ip) ? readers.v4 : readers.v6)?.get(ip);
    return row ? { country: row.country_code || null, city: row.city || null } : UNKNOWN;
  } catch {
    return UNKNOWN;
  }
}
