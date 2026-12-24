import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Counts, Ranked } from '../lib/api';
import { formatNumber } from '../lib/format';
import { cardClass } from './ui';

export type Column = Counts & { label: string };

/** Batas atas sumbu yang bulat: 4, 8, 20, 40, 100, ... selalu habis dibagi 4. */
function niceMax(max: number) {
  if (max <= 4) return 4;
  const unit = 10 ** Math.floor(Math.log10(max / 4));
  const step = [1, 2, 5, 10].find((m) => m * unit * 4 >= max)! * unit;
  return step * 4;
}

/** `bare` untuk grafik yang sudah berada di dalam kartu. */
export function ColumnChart({ title, columns, unit, bare }: { title: string; columns: Column[]; unit: string; bare?: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...columns.map((c) => c.clicks)));
  const last = columns.length - 1;
  const current = active === null ? undefined : columns[active];
  const ticks = last < 1 ? [0] : [0, Math.round(last / 2), last];

  function onPointer(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    setActive(Math.min(last, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * columns.length))));
  }
  function onKey(e: KeyboardEvent) {
    const from = active ?? last;
    const next = { ArrowLeft: Math.max(0, from - 1), ArrowRight: Math.min(last, from + 1), Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setActive(next);
  }

  return (
    <figure className={bare ? '-mx-5 -mt-5 sm:-mx-6 lg:mx-0' : cardClass}>
      <figcaption className="px-5 pt-5 font-display text-lg font-medium sm:px-6">{title}</figcaption>
      <div className="mx-4 mt-10 grid sm:mx-6 grid-cols-[auto_1fr] gap-x-2 text-xs tabular-nums text-ink-muted">
        <div className="relative w-10" aria-hidden>
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="absolute right-0 translate-y-1/2" style={{ bottom: `${i * 25}%` }}>
              {formatNumber((max / 4) * i)}
            </span>
          ))}
        </div>
        <div
          className="relative h-56 touch-pan-y"
          tabIndex={0}
          role="group"
          aria-label={`${title}. Pakai tombol panah kiri dan kanan untuk membaca nilainya.`}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setActive(null)}
          onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActive((a) => a ?? last)}
          onBlur={() => setActive(null)}
          onKeyDown={onKey}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="absolute inset-x-0 border-t border-dashed border-slate-200" style={{ bottom: `${i * 25}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end">
            {columns.map((c, i) => (
              <div key={c.label} className={`flex h-full min-w-0 flex-1 items-end justify-center ${i === active ? 'bg-slate-100' : ''}`}>
                <div
                  className={`${columns.length > 45 ? 'w-[calc(100%-1px)]' : 'w-[calc(100%-2px)]'} max-w-6 rounded-t ${i === active ? 'bg-brand-dark' : 'bg-brand'}`}
                  style={{ height: `${(c.clicks / max) * 100}%`, minHeight: c.clicks ? 2 : 0 }}
                />
              </div>
            ))}
          </div>
          <div
            role="status"
            className="pointer-events-none absolute bottom-full mb-1 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-white empty:hidden"
            style={
              active !== null && active > last / 2
                ? { right: `${((last - active) / columns.length) * 100}%` }
                : { left: `${((active ?? 0) / columns.length) * 100}%` }
            }
          >
            {current && (
              <>
                <b className="font-semibold">{formatNumber(current.clicks)} klik</b>, {formatNumber(current.visitors)} pengunjung
                <span className="ml-2 text-slate-300">{current.label}</span>
              </>
            )}
          </div>
        </div>
        <div className="col-start-2 mt-2 flex justify-between" aria-hidden>
          {[...new Set(ticks)].map((i) => (
            <span key={i}>{columns[i]?.label}</span>
          ))}
        </div>
      </div>
      <details className="mx-5 mb-5 mt-3 text-sm sm:mx-6">
        <summary className="w-fit cursor-pointer py-1 text-ink-soft hover:text-ink">Lihat sebagai tabel</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="sticky top-0 bg-white text-ink-muted">
              <tr>
                <th className="py-1.5 font-medium">{unit}</th>
                <th className="py-1.5 text-right font-medium">Klik</th>
                <th className="py-1.5 text-right font-medium">Pengunjung</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {columns.map((c) => (
                <tr key={c.label}>
                  <td className="py-1.5">{c.label}</td>
                  <td className="py-1.5 text-right">{formatNumber(c.clicks)}</td>
                  <td className="py-1.5 text-right">{formatNumber(c.visitors)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

export function BarList({ title, rows, name }: { title: string; rows: Ranked[]; name: (value: string | null) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.clicks));
  return (
    <section>
      <h3 className="mb-3 font-sans text-sm font-semibold">{title}</h3>
      <ol className="space-y-3 text-sm">
        {rows.map((r) => (
          <li key={r.name ?? ''} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] items-center gap-3">
            <span className="truncate" title={name(r.name)}>
              {name(r.name)}
            </span>
            <span className="h-2 rounded-full bg-brand-light">
              <span className="block h-2 rounded-full bg-brand" style={{ width: `${(r.clicks / max) * 100}%` }} />
            </span>
            <span className="min-w-10 text-right tabular-nums">{formatNumber(r.clicks)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
