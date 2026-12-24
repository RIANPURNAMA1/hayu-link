import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, type Counts, type Overview, type Stats } from '../lib/api';
import { countryName, formatDay, formatFullDay, formatNumber, wibDay } from '../lib/format';
import { useMe } from '../lib/me';
import { BarList, ColumnChart } from './charts';
import { cardClass, StateBadge } from './ui';

const DAY = 24 * 3600_000;
const PRESETS = [
  [1, 'Hari ini'],
  [7, '7 hari'],
  [30, '30 hari'],
  [90, '90 hari'],
] as const;

/** Rentang disimpan di alamat halaman, jadi tampilan bisa dibagikan dan tombol kembali tetap jalan. */
export function useRange() {
  const [params, setParams] = useSearchParams();
  const from = params.get('from');
  const to = params.get('to');
  const custom = from !== null && to !== null;
  const days = PRESETS.find(([d]) => String(d) === params.get('hari'))?.[0] ?? 30;
  const range = custom ? { from, to } : { from: wibDay(Date.now() - (days - 1) * DAY), to: wibDay(Date.now()) };
  return {
    ...range,
    query: new URLSearchParams(range).toString(),
    /** Untuk membawa rentang yang sama ke halaman lain. */
    search: custom ? `?${new URLSearchParams(range)}` : `?hari=${days}`,
    preset: custom ? null : days,
    set: (next: { hari: string } | { from: string; to: string }) => setParams(next, { replace: true }),
  };
}

export function useOverview(query: string) {
  return useQuery({
    queryKey: ['stats', 'overview', query],
    queryFn: () => api<Overview>('GET', `/stats/overview?${query}`),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });
}

export function RangePicker({ range }: { range: ReturnType<typeof useRange> }) {
  const history = useMe().data?.plan.historyDays ?? 90;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    addEventListener('pointerdown', outside);
    addEventListener('keydown', escape);
    return () => {
      removeEventListener('pointerdown', outside);
      removeEventListener('keydown', escape);
    };
  }, [open]);
  const input = 'mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-base sm:text-sm';
  const option = (selected: boolean) =>
    `h-11 px-3.5 text-sm rounded-full disabled:text-ink-muted ${selected ? 'bg-ink font-medium text-white' : 'enabled:hover:bg-brand-light'}`;
  const today = wibDay(Date.now());
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div role="group" aria-label="Rentang waktu" className="flex rounded-full bg-white p-1 shadow-card">
        {PRESETS.map(([days, label]) => (
          <button key={days} type="button" aria-pressed={range.preset === days} disabled={days > history} className={option(range.preset === days)} onClick={() => range.set({ hari: String(days) })}>
            {label}
            {days > history && ' (Pro)'}
          </button>
        ))}
      </div>
      <div ref={root} className="relative">
        <button
          ref={trigger}
          type="button"
          aria-expanded={open}
          className={`flex h-11 items-center gap-2 rounded-full px-4 text-sm ${range.preset === null ? 'btn-dark font-medium' : 'btn-light'}`}
          onClick={() => setOpen((o) => !o)}
        >
          {range.preset === null ? `${formatFullDay(range.from)} – ${formatFullDay(range.to)}` : 'Pilih tanggal'}
          <ChevronDown size={16} aria-hidden />
        </button>
        {open && (
          <div className="absolute left-0 top-full z-20 mt-1 grid w-72 grid-cols-2 gap-2 rounded-2xl bg-white p-3 text-sm shadow-float">
            <label>
              Dari
              <input type="date" className={input} value={range.from} min={wibDay(Date.now() - (history - 1) * DAY)} max={range.to} onChange={(e) => e.target.value && range.set({ from: e.target.value, to: range.to })} />
            </label>
            <label>
              Sampai
              <input type="date" className={input} value={range.to} min={range.from} max={today} onChange={(e) => e.target.value && range.set({ from: range.from, to: e.target.value })} />
            </label>
          </div>
        )}
      </div>
    </div>
  );
}

function change({ clicks: now }: Counts, { clicks: before }: Counts) {
  if (!before) return now ? 'Periode sebelumnya belum ada klik' : 'Belum ada klik';
  const percent = Math.round(((now - before) / before) * 100);
  if (!percent) return 'Sama dengan periode sebelumnya';
  return `${percent > 0 ? 'Naik' : 'Turun'} ${formatNumber(Math.abs(percent))}% dari periode sebelumnya`;
}

/** Angka utama di kiri, grafik harian di kanan. */
export function Headline({ stats }: { stats: Stats }) {
  const { current, previous, daily } = stats;
  const chart = current.clicks > 0 && daily.length > 1;
  const value = 'mt-1 font-display text-6xl font-medium tracking-tight';
  return (
    <div className={`grid grid-cols-1 gap-5 ${chart ? 'lg:grid-cols-[17rem_1fr]' : ''}`}>
      <dl className={`relative grid content-between gap-8 overflow-hidden rounded-card bg-white p-5 shadow-card sm:p-6 ${chart ? 'sm:grid-cols-2 lg:grid-cols-1' : 'sm:grid-cols-2'}`}>
        <div aria-hidden className="dots absolute right-0 top-0 h-40 w-40" />
        <div className="relative">
          <dt className="text-sm">Klik</dt>
          <dd className={value}>{formatNumber(current.clicks)}</dd>
          <dd className="mt-2 text-sm text-ink-soft">{change(current, previous)}</dd>
        </div>
        <div>
          <dt className="text-sm">Pengunjung unik harian (estimasi)</dt>
          <dd className={value}>{formatNumber(current.visitors)}</dd>
          <dd className="mt-2 text-sm text-ink-soft">Orang yang sama di hari berbeda dihitung lagi</dd>
        </div>
      </dl>
      {chart && <ColumnChart title="Klik per hari" unit="Tanggal" columns={daily.map((d) => ({ ...d, label: formatDay(d.day) }))} />}
    </div>
  );
}

/** Satu bagian halaman: judul di kiri, isi di kanan. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-x-8 gap-y-5 rounded-card bg-white p-5 shadow-card sm:p-6 lg:grid-cols-[14rem_1fr]">
      <h2 className="text-2xl font-medium">{title}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function TopLinks({ links, search }: { links: Overview['topLinks']; search: string }) {
  if (!links.length) return null;
  return (
    <Section title="Link teratas">
      <ol className="divide-y divide-slate-100">
        {links.map((l) => (
          <li key={l.id}>
            <Link to={`/link/${l.id}${search}`} className="flex items-center gap-4 py-3 text-sm hover:text-brand-dark">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{l.slug}</span>
                {l.title && <span className="block truncate text-ink-muted">{l.title}</span>}
              </span>
              {l.state !== 'ACTIVE' && <StateBadge state={l.state} />}
              <span className="text-right tabular-nums">
                <span className="block font-semibold">{formatNumber(l.clicks)}</span>
                <span className="block text-xs text-ink-muted">klik</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </Section>
  );
}

const deviceNames: Record<string, string> = { mobile: 'HP', tablet: 'Tablet', desktop: 'Komputer', other: 'Lainnya' };
const lists = 'grid gap-x-12 gap-y-8 sm:grid-cols-2';
const unknown = (value: string | null) => value ?? 'Tidak diketahui';

export function StatsView({ stats, stale, children }: { stats: Stats; stale: boolean; children?: ReactNode }) {
  const { current } = stats;
  return (
    <div className={`space-y-5 transition-opacity ${stale ? 'opacity-60' : ''}`}>
      <Headline stats={stats} />
      {current.clicks === 0 ? (
        <p className={`${cardClass} p-5 text-ink-soft`}>Belum ada klik di rentang ini. Klik baru muncul beberapa detik setelah link dibuka.</p>
      ) : (
        <>
          {children}
          <Section title="Dari mana">
            <div className={lists}>
              <BarList title="Sumber" rows={stats.sources} name={(v) => v ?? 'Langsung / tidak diketahui'} />
              <BarList title="Kota (perkiraan)" rows={stats.cities} name={unknown} />
              <BarList title="Negara" rows={stats.countries} name={(v) => (v ? countryName(v) : 'Tidak diketahui')} />
            </div>
          </Section>
          <Section title="Jam ramai">
            <ColumnChart
              bare
              title="Klik per jam (WIB)"
              unit="Jam"
              columns={stats.hourly.map((h) => ({ ...h, label: `${String(h.hour).padStart(2, '0')}.00` }))}
            />
          </Section>
          <Section title="Memakai apa">
            <div className={lists}>
              <BarList title="Perangkat" rows={stats.devices} name={(v) => deviceNames[v ?? ''] ?? unknown(v)} />
              <BarList title="Sistem operasi" rows={stats.os} name={unknown} />
              <BarList title="Browser" rows={stats.browsers} name={unknown} />
            </div>
          </Section>
          <p className="px-1 text-sm text-ink-soft">
            Bot dan pratinjau chat tidak dihitung. Lokasi dari{' '}
            <a href="https://db-ip.com" target="_blank" rel="noreferrer" className="underline">
              IP Geolocation by DB-IP
            </a>
            .
          </p>
        </>
      )}
    </div>
  );
}
