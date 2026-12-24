import { Menu, X } from 'lucide-react';
import { useEffect, useRef, useState, type AnchorHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useConfig } from '../lib/config';
import { openCookieSettings } from '../lib/consent';
import { useMe } from '../lib/me';
import { useScene, useSeen } from '../lib/motion';
import { LetterH, Words } from './motion';
import { Logo } from './ui';

const item = 'inline-flex h-11 items-center rounded-full px-4 text-sm transition-colors';
const quiet = 'text-white/80 hover:text-white';

const SECTIONS = [
  ['fitur', 'Fitur'],
  ['harga', 'Harga'],
  ['tanya', 'Tanya jawab'],
] as const;

/** Bagian halaman depan yang sedang berada di tengah layar. `ready` berubah saat bagian harga selesai dimuat. */
function useCurrentSection(ready: boolean) {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) setCurrent((now) => (isIntersecting ? target.id : now === target.id ? null : now));
      },
      { rootMargin: '-45% 0px -54% 0px' },
    );
    for (const [id] of SECTIONS) {
      const section = document.getElementById(id);
      if (section) watcher.observe(section);
    }
    return () => watcher.disconnect();
  }, [ready]);
  return current;
}

/** Tautan ke bagian halaman depan, dari halaman depan sendiri (`home`) atau dari halaman lain. */
function SectionLink({ home, id, ...props }: { home?: boolean; id: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return home ? <a href={`#${id}`} {...props} /> : <Link to={`/#${id}`} {...props} />;
}

/** Menu bagian di tengah navbar. Penandanya bergeser ke bagian yang sedang dibaca. */
function SectionNav({ current, home }: { current: string | null; home?: boolean }) {
  const nav = useRef<HTMLElement>(null);
  const [mark, setMark] = useState({ left: 0, width: 0 });
  useEffect(() => {
    const link = nav.current?.querySelector<HTMLElement>('[aria-current]');
    if (link) setMark({ left: link.offsetLeft, width: link.offsetWidth });
  }, [current]);
  return (
    <nav ref={nav} aria-label="Halaman depan" className="relative hidden md:flex">
      <span
        aria-hidden
        className={`absolute inset-y-1 left-0 rounded-full bg-white/15 transition-[transform,width,opacity] duration-300 ease-out ${current ? '' : 'opacity-0'}`}
        style={{ width: mark.width, transform: `translateX(${mark.left}px)` }}
      />
      {SECTIONS.map(([id, label]) => (
        <SectionLink key={id} home={home} id={id} aria-current={current === id ? 'true' : undefined} className={`${item} relative ${current === id ? 'text-white' : quiet}`}>
          {label}
        </SectionLink>
      ))}
    </nav>
  );
}

/** Menu halaman umum, selalu menempel di atas saat digulir. */
export function PublicHeader({ home }: { home?: boolean }) {
  const config = useConfig().data;
  const signedIn = Boolean(useMe().data);
  const signupOpen = config?.signupOpen && !signedIn;
  const current = useCurrentSection(config !== undefined);
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== 'Escape') return;
        toggle.current?.focus();
      } else if (toggle.current?.closest('header')?.contains(e.target as Node)) return;
      setOpen(false);
    };
    addEventListener('keydown', close);
    addEventListener('pointerdown', close);
    return () => {
      removeEventListener('keydown', close);
      removeEventListener('pointerdown', close);
    };
  }, [open]);
  return (
    <div className={`mx-auto w-full max-w-[1000px] px-3 pt-3 sm:px-6 sm:pt-6 pointer-events-none sticky top-0 z-40 [&>*]:pointer-events-auto ${home ? 'nav-in' : ''}`}>
      {/* Kolom kiri dan kanan sama lebar, jadi menu selalu tepat di tengah. */}
      <header className="on-dark bar-dark relative grid h-14 grid-cols-[1fr_auto] items-center px-1.5 md:grid-cols-[1fr_auto_1fr]">
        <Link
          to="/"
          aria-label="Hayu, halaman depan"
          // Di halaman depan sendiri alamatnya tidak berubah, jadi gulir ke atas dilakukan di sini.
          onClick={() => home && scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex h-11 items-center justify-self-start rounded-full pl-1.5 pr-3"
        >
          <Logo light />
        </Link>
        <SectionNav current={current} home={home} />
        <div className="flex items-center gap-1 justify-self-end">
          <Link to={signedIn ? '/dasbor' : '/masuk'} className={`${item} ${signupOpen ? `${quiet} max-md:hidden` : 'btn-light font-medium'}`}>
            {signedIn ? 'Dasbor' : 'Masuk'}
          </Link>
          {signupOpen && (
            <Link to="/daftar" className={`${item} btn-light font-medium sm:px-5`}>
              Daftar
            </Link>
          )}
          <button
            ref={toggle}
            type="button"
            aria-expanded={open}
            aria-controls="menu-hp"
            aria-label={open ? 'Tutup menu' : 'Buka menu'}
            className="grid h-11 w-11 place-items-center rounded-full transition-colors hover:bg-white/10 md:hidden"
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
          </button>
        </div>
        <nav
          id="menu-hp"
          aria-label="Menu"
          className={`absolute inset-x-0 top-full mt-2 origin-top rounded-3xl bg-ink p-2 shadow-float transition duration-200 ease-out md:hidden ${open ? '' : 'invisible -translate-y-2 scale-[0.98] opacity-0'}`}
          onClick={() => setOpen(false)}
        >
          {SECTIONS.map(([id, label]) => (
            <SectionLink key={id} home={home} id={id} className={`flex h-12 items-center rounded-2xl px-4 ${current === id ? 'bg-white/15' : 'hover:bg-white/10'}`}>
              {label}
            </SectionLink>
          ))}
          {signupOpen && (
            <Link to="/masuk" className="mt-2 flex h-12 items-center rounded-2xl px-4 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)] hover:bg-white/10">
              Masuk
            </Link>
          )}
        </nav>
      </header>
    </div>
  );
}

function FooterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <nav aria-label={title}>
      <h2 className="font-sans text-sm text-white/60">{title}</h2>
      <ul className="mt-2">{children}</ul>
    </nav>
  );
}

const footerLink = 'inline-flex min-h-11 items-center transition-colors hover:text-brand-sky sm:min-h-10';
const FooterLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <li>
    <Link to={to} className={footerLink}>
      {children}
    </Link>
  </li>
);

/** Nama besar di dasar halaman; hurufnya naik satu per satu saat terlihat. */
function Wordmark() {
  const [ref, seen] = useSeen<HTMLDivElement>();
  return (
    <div ref={ref} aria-hidden className="pointer-events-none flex select-none justify-center overflow-clip font-display pb-[0.08em] pr-[0.05em] text-[min(42vw,450px)] font-semibold leading-none tracking-[-0.05em]">
      {[...'hayu'].map((letter, i) => (
        <span
          key={i}
          className={`pb-[0.06em] bg-gradient-to-b from-white via-brand-sky via-60% to-brand bg-clip-text pr-[0.05em] text-transparent -mr-[0.05em] motion-safe:transition-transform motion-safe:duration-1000 motion-safe:ease-[cubic-bezier(0.16,1,0.3,1)] ${seen ? '' : 'motion-safe:translate-y-full'}`}
          style={{ transitionDelay: `${i * 70}ms` }}
        >
          {letter}
        </span>
      ))}
    </div>
  );
}

export function PublicFooter({ home }: { home?: boolean }) {
  const config = useConfig().data;
  const signedIn = Boolean(useMe().data);
  const name = config?.businessName ?? 'Hayu';
  return (
    <footer className="on-dark relative overflow-clip rounded-t-[28px] bg-ink text-white sm:rounded-t-[40px]">
      {/* Cahaya langit dari balik nama besar. */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[70%] bg-[radial-gradient(ellipse_60%_75%_at_50%_100%,rgb(42_140_240/0.45),transparent)]" />
      <div className="relative mx-auto max-w-[1000px] px-5 pt-14 sm:px-6 sm:pt-20">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_2fr]">
          <div>
            <Logo light />
            <p className="mt-5 max-w-[17rem] font-display text-xl leading-snug text-white/85">Link pendek yang menunjukkan promosi mana yang diklik.</p>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 text-[15px] sm:grid-cols-3">
            <FooterGroup title="Produk">
              {SECTIONS.map(([id, label]) => (
                <li key={id}>
                  <SectionLink home={home} id={id} className={footerLink}>
                    {label}
                  </SectionLink>
                </li>
              ))}
            </FooterGroup>
            <FooterGroup title="Akun">
              {signedIn ? (
                <>
                  <FooterLink to="/dasbor">Dasbor</FooterLink>
                  <FooterLink to="/link">Link</FooterLink>
                  <FooterLink to="/paket">Paket</FooterLink>
                </>
              ) : (
                <>
                  {config?.signupOpen && <FooterLink to="/daftar">Daftar</FooterLink>}
                  <FooterLink to="/masuk">Masuk</FooterLink>
                  <FooterLink to="/lupa-password">Lupa password</FooterLink>
                </>
              )}
            </FooterGroup>
            <FooterGroup title="Bantuan">
              <FooterLink to="/lapor">Laporkan link</FooterLink>
              <FooterLink to="/ketentuan">Ketentuan layanan</FooterLink>
              <FooterLink to="/privasi">Kebijakan privasi</FooterLink>
              <li>
                <button type="button" onClick={openCookieSettings} className={footerLink}>
                  Pengaturan cookie
                </button>
              </li>
            </FooterGroup>
          </div>
        </div>
        <div className="mt-14 flex flex-wrap items-center justify-between gap-x-8 gap-y-1 border-t border-white/15 pt-5 text-sm text-white/70">
          <p>
            © {new Date().getFullYear()} {name}
          </p>
          {config?.supportEmail && (
            <a href={`mailto:${config.supportEmail}`} className={footerLink}>
              {config.supportEmail}
            </a>
          )}
        </div>
        <div className="mt-4 sm:mt-6">
          <Wordmark />
        </div>
      </div>
    </footer>
  );
}

/** Halaman umum selain halaman depan. `top` tampil di bawah judul, `aside` di kiri kartu pada layar lebar. */
export function PublicPage({ title, top, aside, children }: { title: string; top?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useScene(root, title);
  return (
    <div ref={root} className="sky-deep flex min-h-dvh flex-col [--card-radius:0.375rem]">
      <PublicHeader />
      <main className="relative -mt-20 flex-1 overflow-clip pb-20 pt-36 sm:pb-28 sm:pt-48">
        <div className="sky-layer">
          <div className="cloud -left-[25%] top-0 h-[480px] w-[80%] opacity-60" />
          <div className="cloud -right-[20%] top-[260px] h-[480px] w-[70%]" />
        </div>
        <div data-parallax="0.3" className="absolute inset-x-0 top-0 mx-auto h-[560px] max-w-[1000px]">
          <LetterH className="right-0 top-[185px] h-[140px] w-[140px] sm:right-0 sm:top-36 sm:h-[240px] sm:w-[240px] lg:-right-4 lg:top-24 lg:h-[380px] lg:w-[380px]" />
        </div>
        <div className="relative mx-auto max-w-[1000px] px-3 sm:px-6">
          <Words key={title} as="h1" text={title} className="max-w-xl px-2 text-5xl font-medium leading-[1.02] text-white sm:px-0 sm:text-6xl lg:text-7xl" />
          {top}
          <div className={`mt-10 sm:mt-14 ${aside ? 'gap-6 lg:grid lg:grid-cols-[220px_1fr]' : 'max-w-2xl'}`}>
            {aside}
            <div className="min-w-0 rounded-card bg-white p-5 shadow-card sm:p-10">{children}</div>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
