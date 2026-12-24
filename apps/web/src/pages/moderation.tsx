import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Page } from '../components/shell';
import { Button, cardClass, ErrorText, StateBadge } from '../components/ui';
import { api, type AdminLink, type Report } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { reasonLabel } from '../lib/labels';

export function ModerationPage() {
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const reports = useQuery({ queryKey: ['moderation', 'reports'], queryFn: () => api<{ reports: Report[] }>('GET', '/admin/reports') });
  const links = useQuery({
    queryKey: ['moderation', 'links', q],
    queryFn: () => api<{ links: AdminLink[] }>('GET', `/admin/links?${new URLSearchParams({ q })}`),
  });
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: object }) => api('POST', path, body),
    onSettled: () => client.invalidateQueries({ queryKey: ['moderation'] }),
  });
  function block(id: number, slug: string, suggestion = '') {
    const reason = prompt(`Blokir ${slug}? Link langsung berhenti bekerja.\n\nAlasan, akan terlihat oleh pemilik link:`, suggestion)?.trim();
    if (reason) act.mutate({ path: `/admin/links/${id}/block`, body: { reason } });
  }

  return (
    <Page title="Laporan">
      <ErrorText error={act.error ?? reports.error ?? links.error} />
      <h2 className="font-semibold">Laporan yang belum ditangani</h2>
      {reports.data?.reports.length === 0 && <p className={`${cardClass} p-5 text-ink-soft`}>Tidak ada laporan.</p>}
      {!!reports.data?.reports.length && (
        <ul className={`${cardClass} divide-y divide-slate-200 text-sm`}>
          {reports.data.reports.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="min-w-0">
                <p className="font-medium">
                  {r.link.slug}: {reasonLabel[r.reason]}
                </p>
                {/* Teks biasa, bukan tautan: tujuannya mungkin berbahaya. */}
                <p className="break-all text-ink-soft">{r.link.targetUrl}</p>
                {r.note && <p className="mt-1 whitespace-pre-line break-words">{r.note}</p>}
                <p className="mt-1 break-words text-ink-soft">
                  {formatDateTime(r.createdAt)}, pemilik {r.link.user.email}
                  {r.reporterEmail && `, pelapor ${r.reporterEmail}`}
                </p>
              </div>
              <div className="flex gap-2">
                <Button small variant="danger" disabled={act.isPending} onClick={() => block(r.link.id, r.link.slug, reasonLabel[r.reason])}>
                  Blokir
                </Button>
                <Button small variant="secondary" disabled={act.isPending} onClick={() => act.mutate({ path: `/admin/reports/${r.id}/dismiss` })}>
                  Abaikan
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className="pt-4 font-semibold">{q ? 'Hasil pencarian' : 'Link yang diblokir'}</h2>
      <input
        type="search"
        aria-label="Cari link"
        placeholder="Cari alamat, URL tujuan, atau email pemilik"
        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {links.data?.links.length === 0 && <p className={`${cardClass} p-5 text-ink-soft`}>{q ? 'Tidak ada link yang cocok.' : 'Tidak ada link yang diblokir.'}</p>}
      {!!links.data?.links.length && (
        <ul className={`${cardClass} divide-y divide-slate-200 text-sm`}>
          {links.data.links.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {l.slug} <StateBadge state={l.state} />
                </p>
                <p className="truncate text-ink-soft">{l.targetUrl}</p>
                <p className="truncate text-ink-soft">{l.owner}</p>
                {l.blockedReason && <p className="text-red-700">{l.blockedReason}</p>}
              </div>
              {l.state === 'BLOCKED' ? (
                <Button small variant="secondary" disabled={act.isPending} onClick={() => confirm(`Buka blokir ${l.slug}?`) && act.mutate({ path: `/admin/links/${l.id}/unblock` })}>
                  Buka blokir
                </Button>
              ) : (
                <Button small variant="danger" disabled={act.isPending} onClick={() => block(l.id, l.slug)}>
                  Blokir
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
