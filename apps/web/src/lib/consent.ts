import { useSyncExternalStore } from 'react';

const KEY = 'hayuk:izin-cookie';
const OPEN = 'hayuk:buka-izin-cookie';
/** Naikkan jika jenis cookie bertambah, supaya izin ditanyakan lagi. */
const VERSION = 1;
export type Consent = { analytics: boolean };

const listeners = new Set<() => void>();
const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
function parse(raw: string | null): Consent | null {
  try {
    const value = JSON.parse(raw ?? 'null');
    return value?.version === VERSION ? { analytics: value.analytics === true } : null;
  } catch {
    return null;
  }
}

/** Bernilai null selama pengunjung belum memilih. Belum memilih berarti belum mengizinkan. */
export function useConsent() {
  return parse(
    useSyncExternalStore((notify) => {
      listeners.add(notify);
      // Pilihan di tab lain ikut berlaku di sini.
      addEventListener('storage', notify);
      return () => {
        listeners.delete(notify);
        removeEventListener('storage', notify);
      };
    }, read),
  );
}
export function saveConsent({ analytics }: Consent) {
  localStorage.setItem(KEY, JSON.stringify({ version: VERSION, analytics, at: new Date().toISOString() }));
  listeners.forEach((notify) => notify());
}

export const openCookieSettings = () => dispatchEvent(new Event(OPEN));
export function onOpenCookieSettings(open: () => void) {
  addEventListener(OPEN, open);
  return () => removeEventListener(OPEN, open);
}
