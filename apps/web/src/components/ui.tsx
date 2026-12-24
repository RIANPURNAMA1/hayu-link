import { useEffect, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiError, type LinkState } from '../lib/api';

const control =
  'h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base sm:text-sm placeholder:text-ink-muted disabled:bg-field disabled:text-ink-muted';

export function Field({ label, hint, ...props }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const password = props.type === 'password';
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-describedby={hint ? `${id}-hint` : undefined}
          {...props}
          type={password && shown ? 'text' : props.type}
          className={`${control} ${password ? 'pr-12 [&::-ms-reveal]:hidden' : ''}`}
        />
        {password && (
          <button
            type="button"
            aria-label="Tampilkan password"
            aria-pressed={shown}
            onClick={() => setShown(!shown)}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-xl text-ink-soft hover:text-ink"
          >
            {shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-ink-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

const variants = {
  primary: 'btn-dark',
  secondary: 'btn-light',
  danger: 'bg-white text-red-700 shadow-[inset_0_0_0_1px_#fecaca] hover:bg-red-50',
};

export function Button({
  variant = 'primary',
  small,
  className = '',
  ...props
}: { variant?: keyof typeof variants; small?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${small ? 'h-11 px-4 sm:h-9' : 'h-11 px-5'} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

export function ErrorText({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
      {error.message}
      {error instanceof ApiError && error.code === 'PLAN_LIMIT' && (
        <>
          {' '}
          <Link to="/paket" className="font-semibold underline">
            Lihat paket
          </Link>
        </>
      )}
    </p>
  );
}

/** Dua bagian huruf h: link panjang di kiri, link pendek di kanan. Salinannya ada di public/favicon.svg, folder merek, dan apps/redirect/src/pages.ts. */
export const LOGO_PATHS = ['M9.4 7v18', 'M16.7 13.3a6.2 6.2 0 0 1 6.2 6.2V25'] as const;
export const LOGO_STROKE = 5.6;

/** `light` untuk latar gelap, `mark` untuk lambang h saja tanpa tulisan, `wordClass` untuk gaya tulisannya. */
export function Logo({ light, mark, wordClass }: { light?: boolean; mark?: boolean; wordClass?: string }) {
  return (
    <span className={`flex w-fit items-center gap-2 font-display text-2xl font-semibold leading-none tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
      <svg viewBox="0 0 32 32" className={`shrink-0 ${mark ? 'h-14 w-14' : 'h-8 w-8'}`} fill="none" strokeWidth={LOGO_STROKE} strokeLinecap="round" aria-hidden>
        <rect width="32" height="32" rx="9" className={light ? 'fill-[#8FCFFF]' : 'fill-brand'} />
        <path d={LOGO_PATHS[0]} stroke={light ? '#0E1116' : '#fff'} />
        <path d={LOGO_PATHS[1]} stroke={light ? '#0B5CAD' : '#BFE4FF'} />
      </svg>
      {!mark && <span className={wordClass}>hayu</span>}
    </span>
  );
}

/** Halaman masuk dan daftar: panel langit di kiri pada layar lebar, isian di kanan. */
export function AuthCard({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-white p-3 lg:grid-cols-2">
      <div aria-hidden className="relative hidden overflow-hidden rounded-card bg-gradient-to-b from-[#2583e0] via-[#6fb9fb] to-[#dff0ff] lg:sticky lg:top-3 lg:block lg:h-[calc(100dvh-1.5rem)]">
        <svg viewBox="0 0 32 32" className="absolute -bottom-[12%] left-1/2 h-[95%] -translate-x-1/2" fill="none" strokeWidth={LOGO_STROKE} strokeLinecap="round">
          <path d={LOGO_PATHS[0]} stroke="#fff" strokeOpacity=".9" />
          <path d={LOGO_PATHS[1]} stroke="#0B5CAD" strokeOpacity=".85" />
        </svg>
      </div>
      <main className="flex flex-col items-center justify-center px-3 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <Link to="/" aria-label="Hayu, halaman depan" className="mx-auto block w-fit">
            <Logo mark />
          </Link>
          <h1 className="mt-7 text-center text-3xl font-semibold">{title}</h1>
          {note && <p className="mt-2 text-center text-sm text-ink-soft">{note}</p>}
          <div className="mt-7">{children}</div>
        </div>
      </main>
    </div>
  );
}

export function CopyButton({ text, label = 'Salin', small }: { text: string; label?: string; small?: boolean }) {
  const [result, setResult] = useState<'ok' | 'failed' | null>(null);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 2000);
    return () => clearTimeout(timer);
  }, [result]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult('ok');
    } catch {
      setResult('failed');
    }
  }
  return (
    <Button small={small} variant="secondary" onClick={copy}>
      <span aria-live="polite">{result === 'ok' ? 'Tersalin' : result === 'failed' ? 'Gagal menyalin' : label}</span>
    </Button>
  );
}

const stateStyle: Record<LinkState, [label: string, className: string]> = {
  ACTIVE: ['Aktif', 'bg-green-50 text-green-800'],
  SCHEDULED: ['Terjadwal', 'bg-brand-light text-brand-dark'],
  EXPIRED: ['Berakhir', 'bg-amber-50 text-amber-800'],
  DISABLED: ['Nonaktif', 'bg-slate-100 text-ink-soft'],
  ARCHIVED: ['Diarsipkan', 'bg-slate-100 text-ink-soft'],
  BLOCKED: ['Diblokir', 'bg-red-50 text-red-700'],
};
export function StateBadge({ state }: { state: LinkState }) {
  const [label, className] = stateStyle[state];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${className}`}>{label}</span>;
}

export const linkButton =
  'inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-sm font-medium transition-colors';
export const cardClass = 'rounded-card bg-white shadow-card';
