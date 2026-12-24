import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useConfig } from './config';
import { useConsent } from './consent';

type Gtag = (...args: unknown[]) => void;
type Page = Window & { dataLayer?: unknown[]; gtag?: Gtag } & Record<`ga-disable-${string}`, boolean>;

/** Alamat halaman ini memuat token rahasia, jadi skrip pihak lain tidak pernah dimuat di sini. */
const SECRET_PAGES = ['/reset-password', '/undangan', '/verifikasi-email'];

function load(id: string) {
  const page = window as unknown as Page;
  if (page.gtag) return page.gtag;
  page.dataLayer = [];
  // gtag.js hanya mengenali objek `arguments`, bukan array.
  page.gtag = function () {
    page.dataLayer!.push(arguments);
  };
  page.gtag('js', new Date());
  page.gtag('config', id, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.append(script);
  return page.gtag;
}

function removeCookies() {
  const parts = location.hostname.split('.');
  const domains = ['', ...parts.map((_, i) => `; domain=.${parts.slice(i).join('.')}`)];
  for (const cookie of document.cookie.split('; ')) {
    const name = cookie.split('=')[0]!;
    if (/^_ga(_|$)/.test(name)) for (const domain of domains) document.cookie = `${name}=; path=/; max-age=0${domain}`;
  }
}

/** Google Analytics untuk situs ini sendiri. Hanya hidup jika disetel di .env dan pengunjung mengizinkan. */
export function useAnalytics() {
  const id = useConfig().data?.analyticsId;
  const allowed = useConsent()?.analytics ?? false;
  const { pathname } = useLocation();
  useEffect(() => {
    if (!id) return;
    (window as unknown as Page)[`ga-disable-${id}`] = !allowed;
    if (!allowed) return removeCookies();
    if (SECRET_PAGES.includes(pathname)) return;
    const gtag = load(id);
    // Hanya jalur halaman yang dikirim, tanpa isi pencarian.
    gtag('set', { page_location: location.origin + pathname });
    gtag('event', 'page_view');
  }, [id, allowed, pathname]);
}
