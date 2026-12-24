import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Page } from '../components/shell';
import { Button, cardClass, CopyButton, ErrorText, linkButton, StateBadge } from '../components/ui';
import { api, type ShortLink } from '../lib/api';
import { formatFullDay, formatNumber, wibDay, withoutScheme } from '../lib/format';

const control = 'h-11 rounded-full border border-[#b9d3ea] bg-white px-4 text-base sm:text-sm';

const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });

const STATUSES = [
  ['ALL', 'Semua'],
  ['ACTIVE', 'Dinyalakan'],
  ['DISABLED', 'Nonaktif'],
  ['ARCHIVED', 'Arsip'],
  ['BLOCKED', 'Diblokir'],
] as const;

export function LinksPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = params.get('status') ?? 'ALL';
  const sort = params.get('sort') ?? 'newest';
  const page = Number(params.get('page')) || 1;
  const [search, setSearch] = useState(q);

  function update(next: Record<string, string>) {
    setParams(
      (old) => {
        const merged = new URLSearchParams(old);
        // Mengubah saringan selalu kembali ke halaman pertama.
        if (!('page' in next)) merged.delete('page');
        for (const [key, value] of Object.entries(next)) value ? merged.set(key, value) : merged.delete(key);
        return merged;
      },
      { replace: true },
    );
  }
  useEffect(() => {
    if (search.trim() === q) return;
    const timer = setTimeout(() => update({ q: search.trim() }), 300);
    return () => clearTimeout(timer);
  });

  const query = new URLSearchParams({ q, status, sort, page: String(page) }).toString();
  const list = useQuery({
    queryKey: ['links', query],
    queryFn: () => api<{ links: ShortLink[]; total: number; pages: number }>('GET', `/links?${query}`),
    placeholderData: keepPreviousData,
  });
  const data = list.data;
  const filtered = q !== '' || status !== 'ALL';

  return (
    <Page
      title="Link saya"
      actions={
        <Link to="/link/baru" className={`${linkButton} btn-dark`}>
          <Plus size={16} aria-hidden />
          Buat link
        </Link>
      }
    >
      <div role="group" aria-label="Status" className="flex w-fit max-w-full overflow-x-auto rounded-full bg-white p-1 shadow-card [scrollbar-width:none]">
        {STATUSES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            className={`h-11 shrink-0 rounded-full px-2 text-[13px] sm:px-4 sm:text-sm ${status === value ? 'bg-ink font-medium text-white' : 'text-ink-soft hover:bg-brand-light'}`}
            onClick={() => update({ status: value })}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input type="search" aria-label="Cari link" placeholder="Cari alamat, judul, atau URL tujuan" className={`${control} min-w-0 shrink-0 sm:shrink sm:flex-1`} value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Urutkan" className={control} value={sort} onChange={(e) => update({ sort: e.target.value })}>
          <option value="newest">Terbaru</option>
          <option value="clicks">Klik terbanyak</option>
        </select>
      </div>
      <ErrorText error={list.error} />
      {data && data.links.length === 0 && (
        <p className={`${cardClass} p-5 text-ink-soft`}>
          {filtered ? 'Tidak ada link yang cocok. Ubah kata pencarian atau statusnya.' : 'Belum ada link. Buat link pertamamu.'}
        </p>
      )}
      {data && data.links.length > 0 && (
        <ul className={`${cardClass} divide-y divide-slate-200 px-5 transition-opacity sm:px-6 ${list.isPlaceholderData ? 'opacity-60' : ''}`}>
          {data.links.map((l) => (
            <li key={l.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-3 py-5 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-center">
              <p className="text-sm text-ink-soft">
                <b className="block whitespace-nowrap font-display text-lg font-semibold leading-tight text-ink sm:text-2xl" title={formatNumber(l.clickCount)}>
                  {compact.format(l.clickCount)}
                </b>
                klik
              </p>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link to={`/link/${l.id}`} className="min-w-0 truncate font-display text-lg font-semibold text-brand-dark hover:underline">
                    {l.slug}
                  </Link>
                  <StateBadge state={l.state} />
                </p>
                {l.title && <p className="truncate">{l.title}</p>}
                <p className="truncate text-sm text-ink-soft" title={l.targetUrl}>
                  Menuju {withoutScheme(l.targetUrl)}
                </p>
                <p className="text-sm text-ink-soft">Dibuat {formatFullDay(wibDay(Date.parse(l.createdAt)))}</p>
              </div>
              <div className="col-start-2 sm:col-start-3">
                <CopyButton small label="Salin link" text={l.shortUrl} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {data && data.pages > 1 && (
        <nav aria-label="Halaman" className="flex items-center justify-between gap-3 text-sm text-ink-soft">
          <Button small variant="secondary" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>
            Sebelumnya
          </Button>
          <span>
            Halaman {page} dari {data.pages}
          </span>
          <Button small variant="secondary" disabled={page >= data.pages} onClick={() => update({ page: String(page + 1) })}>
            Berikutnya
          </Button>
        </nav>
      )}
    </Page>
  );
}
