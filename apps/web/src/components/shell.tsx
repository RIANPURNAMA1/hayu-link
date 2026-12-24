import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChartColumn, CreditCard, Flag, House, Link2, LogOut, ReceiptText, Settings, Users, Wallet } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { api, type Me, type Role } from '../lib/api';
import { roleLabel } from '../lib/labels';
import { useMe } from '../lib/me';
import { Button, ErrorText, Logo } from './ui';

const MENU = [
  { to: '/dasbor', label: 'Beranda', icon: House },
  { to: '/link', label: 'Link', icon: Link2 },
  { to: '/analitik', label: 'Analitik', icon: ChartColumn },
  { to: '/paket', label: 'Paket', icon: CreditCard },
];
const ADMIN_MENU = [
  { to: '/pesanan', label: 'Pesanan', icon: ReceiptText },
  { to: '/laporan', label: 'Laporan', icon: Flag },
  { to: '/pengguna', label: 'Pengguna', icon: Users },
];
const OWNER_MENU = [
  { to: '/pemasukan', label: 'Pemasukan', icon: Wallet },
  { to: '/pengaturan', label: 'Pengaturan', icon: Settings },
];
const adminMenu = (role: Role) => (role === 'USER' ? [] : role === 'ADMIN' ? ADMIN_MENU : [...ADMIN_MENU, ...OWNER_MENU]);

/** Tulisan di sidebar: tersembunyi selama sidebar sempit, muncul sesudah mulai melebar. Tetap terbaca pembaca layar. */
const word =
  'whitespace-nowrap opacity-0 -translate-x-2 transition duration-200 ease-out group-hover/side:translate-x-0 group-hover/side:opacity-100 group-hover/side:delay-100 group-has-[:focus-visible]/side:translate-x-0 group-has-[:focus-visible]/side:opacity-100';
const row = 'relative flex h-11 w-full shrink-0 items-center rounded-2xl text-sm transition-colors';
const iconBox = 'grid h-11 w-11 shrink-0 place-items-center';

/** Hanya ikon, lalu melebar di atas isi halaman saat disorot atau dicapai lewat keyboard. Isi halaman tidak ikut bergeser. */
function Sidebar({ me, onLogout, leaving }: { me: Me; onLogout: () => void; leaving: boolean }) {
  const nav = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const [mark, setMark] = useState<number | null>(null);
  useEffect(() => {
    const link = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
    setMark(link ? link.offsetTop : null);
    // Di layar pendek menunya bisa digulir.
    link?.scrollIntoView({ block: 'nearest' });
  }, [pathname, me.role]);
  const items = (menu: typeof MENU) =>
    menu.map(({ to, label, icon: Icon }) => (
      <NavLink key={to} to={to} className={({ isActive }) => `${row} group/item ${isActive ? 'font-medium text-white' : 'text-white/70 hover:bg-white/[0.07] hover:text-white'}`}>
        <span className={iconBox}>
          <Icon size={20} aria-hidden className="transition-transform duration-300 ease-out group-hover/item:scale-110" />
        </span>
        <span className={word}>{label}</span>
      </NavLink>
    ));
  const admin = adminMenu(me.role);
  return (
    <aside className="group/side on-dark fixed inset-y-3 left-3 z-30 hidden w-[72px] flex-col overflow-hidden rounded-[26px] bg-gradient-to-b from-[#2b2f36] to-[#07080a] p-3.5 text-white shadow-float transition-[width,box-shadow] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:w-60 hover:shadow-[0_30px_70px_-16px_rgb(11_60_110/0.6)] has-[:focus-visible]:w-60 md:flex">
      <Link to="/" aria-label="Hayu, halaman depan" className="flex h-11 w-fit shrink-0 items-center rounded-2xl pl-1.5">
        <Logo light wordClass={word} />
      </Link>
      <nav ref={nav} aria-label="Menu utama" className="relative mt-5 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden [scrollbar-width:none]">
        <span
          aria-hidden
          className={`absolute inset-x-0 top-0 h-11 rounded-2xl bg-white/15 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${mark === null ? 'opacity-0' : ''}`}
          style={{ transform: `translateY(${mark ?? 0}px)` }}
        />
        {items(MENU)}
        {admin.length > 0 && (
          <>
            {/* Garis saat sempit, nama peran saat lebar. */}
            <p className="relative flex h-9 shrink-0 items-center text-xs text-white/60">
              <span aria-hidden className="absolute left-2.5 w-6 border-t border-white/20 transition-opacity duration-200 group-hover/side:opacity-0 group-has-[:focus-visible]/side:opacity-0" />
              <span className={`${word} pl-3`}>{roleLabel[me.role]}</span>
            </p>
            {items(admin)}
          </>
        )}
      </nav>
      <div className="mt-3 shrink-0 border-t border-white/10 pt-3">
        <div className="flex h-11 items-center" title={me.email}>
          <span className={iconBox}>
            <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-brand-sky font-display text-sm font-semibold text-ink">
              {me.name.charAt(0).toUpperCase()}
            </span>
          </span>
          <span className={`min-w-0 flex-1 leading-tight ${word}`}>
            <span className="block truncate text-sm font-medium">{me.name}</span>
            <span className="block truncate text-xs text-white/60">{me.email}</span>
          </span>
        </div>
        <button type="button" disabled={leaving} onClick={onLogout} className={`${row} mt-1 text-white/70 hover:bg-white/[0.07] hover:text-white`}>
          <span className={iconBox}>
            <LogOut size={20} aria-hidden />
          </span>
          <span className={word}>Keluar</span>
        </button>
      </div>
    </aside>
  );
}

function AdminMenu({ role }: { role: Role }) {
  const nav = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  // Di HP menunya bisa digeser; yang sedang dibuka selalu dibawa ke tengah.
  useEffect(() => {
    const center = () => {
      const [box, link] = [nav.current, nav.current?.querySelector<HTMLElement>('[aria-current]')];
      if (box && link) box.scrollLeft = link.offsetLeft - (box.clientWidth - link.offsetWidth) / 2;
    };
    center();
    // Lebar menu berubah setelah font selesai dimuat.
    void document.fonts.ready.then(center);
  }, [pathname]);
  return (
    <nav ref={nav} aria-label="Menu admin" className="relative mt-3 flex w-fit max-w-full items-center overflow-x-auto rounded-full bg-white/70 px-1.5 text-sm [scrollbar-width:none] md:hidden">
      <span className="whitespace-nowrap px-3 text-ink-soft max-sm:sr-only">{roleLabel[role]}</span>
      {adminMenu(role).map(({ to, label }) => (
        <NavLink key={to} to={to} className={({ isActive }) => `my-1 flex h-9 shrink-0 items-center rounded-full px-3 ${isActive ? 'bg-ink font-medium text-white' : 'hover:bg-white'}`}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function VerifyBanner({ email }: { email: string }) {
  const resend = useMutation({ mutationFn: () => api('POST', '/auth/verify-email/resend') });
  return (
    <section aria-label="Verifikasi email" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-card bg-amber-50 p-4 text-sm text-amber-900 sm:px-5">
      <p className="min-w-0 flex-1 basis-72 break-words">
        Buka link yang kami kirim ke <b className="font-semibold">{email}</b> supaya kamu bisa membuat link. Tidak ada? Cek folder spam.
      </p>
      {resend.isSuccess ? (
        <p role="status" className="font-medium">
          Link baru sudah dikirim.
        </p>
      ) : (
        <Button small variant="secondary" disabled={resend.isPending} onClick={() => resend.mutate()}>
          Kirim ulang
        </Button>
      )}
      {resend.error && (
        <div className="w-full">
          <ErrorText error={resend.error} />
        </div>
      )}
    </section>
  );
}

/** Menu utama di sidebar pada layar lebar, dan di bilah bawah pada HP supaya terjangkau jempol. */
export function Shell() {
  const me = useMe();
  const { pathname, search } = useLocation();
  const client = useQueryClient();
  const logout = useMutation({
    mutationFn: () => api('POST', '/auth/logout'),
    onSuccess: () => {
      client.clear();
      client.setQueryData(['me'], null);
    },
  });

  if (me.isPending) return null;
  if (me.error) {
    return (
      <main className="mx-auto max-w-sm space-y-4 px-4 py-16">
        <ErrorText error={me.error} />
        <Button onClick={() => me.refetch()}>Coba lagi</Button>
      </main>
    );
  }
  if (!me.data) return <Navigate to={`/masuk?${new URLSearchParams({ next: pathname + search })}`} replace />;
  const { name, email, role, mustVerifyEmail } = me.data;

  return (
    <div className="sky min-h-dvh pb-28 md:pb-10 md:pl-[84px]">
      <Sidebar me={me.data} leaving={logout.isPending} onLogout={() => logout.mutate()} />
      <div className="pointer-events-none sticky top-0 z-30 px-3 pt-3 md:hidden">
        <header className="on-dark bar-dark pointer-events-auto flex h-14 items-center gap-6 pl-3 pr-1.5">
          <Link to="/" aria-label="Hayu, halaman depan">
            <Logo light />
          </Link>
          <p className="ml-auto min-w-0 truncate text-sm" title={email}>
            {name}
          </p>
          <button
            type="button"
            className="btn-light -ml-2 inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium"
            disabled={logout.isPending}
            onClick={() => logout.mutate()}
          >
            <LogOut size={16} aria-hidden />
            Keluar
          </button>
        </header>
      </div>
      <div className="mx-auto max-w-6xl px-3 sm:px-6">
        {role !== 'USER' && <AdminMenu role={role} />}
        {mustVerifyEmail && <VerifyBanner email={email} />}
      </div>
      <Outlet />
      <nav aria-label="Menu utama" className="on-dark bar-dark fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 grid grid-cols-4 p-1.5 md:hidden">
        {MENU.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `flex h-[52px] flex-col items-center justify-center gap-0.5 rounded-full text-xs ${isActive ? 'bg-white/20 font-medium' : 'text-white/85'}`}>
            <Icon size={20} aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

/** Judul dan isi satu halaman di dalam Shell. */
export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pb-1">
        <h1 className="min-w-0 break-words text-4xl font-medium sm:text-5xl">{title}</h1>
        {actions}
      </div>
      {children}
    </main>
  );
}
