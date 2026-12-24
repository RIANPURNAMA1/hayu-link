import type { Link } from '@prisma/client';

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/;

export type LinkState = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'DISABLED' | 'ARCHIVED' | 'BLOCKED';

/** Keadaan link saat ini: status yang diatur pemilik digabung dengan jadwalnya. */
export function linkState(link: Pick<Link, 'status' | 'startsAt' | 'expiresAt'>, now = new Date()): LinkState {
  if (link.status !== 'ACTIVE') return link.status;
  if (link.expiresAt && link.expiresAt <= now) return 'EXPIRED';
  if (link.startsAt && link.startsAt > now) return 'SCHEDULED';
  return 'ACTIVE';
}

export const WIB_OFFSET_MS = 7 * 3600_000;

/** Tanggal WIB dalam bentuk YYYY-MM-DD. */
export const wibDay = (date: Date) => new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
