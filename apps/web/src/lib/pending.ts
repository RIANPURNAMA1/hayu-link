const KEY = 'hayuk:link-tertunda';

/** Link yang ditempel di halaman depan sebelum masuk. Memakai localStorage karena link verifikasi email terbuka di tab baru. */
export const pendingLink = {
  save: (url: string) => localStorage.setItem(KEY, url),
  read: () => localStorage.getItem(KEY) ?? '',
  clear: () => localStorage.removeItem(KEY),
};
