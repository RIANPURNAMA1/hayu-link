const WIB = 'Asia/Jakarta';
const WIB_OFFSET = 7 * 3600_000;

const number = new Intl.NumberFormat('id-ID');
export const formatNumber = (n: number) => number.format(n);

export const formatRupiah = (n: number) => `Rp ${formatNumber(n)}`;

const dateTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: WIB });
export const formatDateTime = (iso: string) => `${dateTime.format(new Date(iso))} WIB`;

const shortDay = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** Untuk tanggal YYYY-MM-DD. */
export const formatDay = (day: string) => shortDay.format(new Date(`${day}T00:00:00Z`));

const fullDay = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const formatFullDay = (day: string) => fullDay.format(new Date(`${day}T00:00:00Z`));

const month = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** Untuk bulan YYYY-MM. */
export const formatMonth = (value: string) => month.format(new Date(`${value}-01T00:00:00Z`));

export const wibDay = (time: number) => new Date(time + WIB_OFFSET).toISOString().slice(0, 10);

/** Isian waktu selalu dibaca sebagai WIB, apa pun zona waktu perangkatnya. */
export const toInputTime = (iso: string | null) =>
  iso ? new Date(Date.parse(iso) + WIB_OFFSET).toISOString().slice(0, 16) : '';
export const fromInputTime = (value: string) => (value ? new Date(`${value}:00+07:00`).toISOString() : null);

const regions = new Intl.DisplayNames('id', { type: 'region' });
export function countryName(code: string) {
  try {
    return regions.of(code) ?? code;
  } catch {
    return code;
  }
}

export const withoutScheme = (url: string) => url.replace(/^https?:\/\//, '');
