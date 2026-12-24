import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { RangePicker, StatsView, useRange } from '../components/stats';
import { Page } from '../components/shell';
import { Button, cardClass, CopyButton, ErrorText, linkButton, StateBadge } from '../components/ui';
import { api, type Stats } from '../lib/api';
import { formatDateTime, withoutScheme } from '../lib/format';
import { useMe } from '../lib/me';
import { useLink } from './link-form';

export function LinkDetailPage() {
  const id = Number(useParams().id);
  const client = useQueryClient();
  const range = useRange();
  const csv = useMe().data?.plan.csv;
  const detail = useLink(id);
  const stats = useQuery({
    queryKey: ['stats', id, range.query],
    queryFn: () => api<Stats>('GET', `/links/${id}/stats?${range.query}`),
    placeholderData: keepPreviousData,
    refetchInterval: 5_000,
    enabled: !!detail.data,
  });
  const setStatus = useMutation({
    mutationFn: (status: 'ACTIVE' | 'DISABLED' | 'ARCHIVED') => api('PATCH', `/links/${id}`, { status }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['link', id] });
      void client.invalidateQueries({ queryKey: ['links'] });
    },
  });

  if (!detail.data) {
    return (
      <Page title="Detail link">
        <ErrorText error={detail.error} />
      </Page>
    );
  }
  const { link, changes } = detail.data;
  const archived = link.state === 'ARCHIVED';
  const disabled = link.state === 'DISABLED';
  const facts = [
    link.hasPassword && 'Memakai password',
    link.startsAt && `Mulai ${formatDateTime(link.startsAt)}`,
    link.expiresAt && `Berakhir ${formatDateTime(link.expiresAt)}`,
  ].filter(Boolean);

  return (
    <Page title={link.title ?? link.slug}>
      <section className={`${cardClass} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="min-w-0 break-all text-2xl font-medium">{withoutScheme(link.shortUrl)}</h2>
          <StateBadge state={link.state} />
        </div>
        <a href={link.targetUrl} target="_blank" rel="noreferrer" className="mt-1 block truncate text-sm text-ink-soft hover:underline">
          {link.targetUrl}
        </a>
        {link.state === 'BLOCKED' && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">Link ini diblokir. {link.blockedReason}</p>}
        {facts.length > 0 && <p className="mt-2 text-sm text-ink-soft">{facts.join(' · ')}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <CopyButton text={link.shortUrl} label="Salin link" />
          {link.state !== 'BLOCKED' && (
            <>
              <Link to={`/link/${id}/ubah`} className={`${linkButton} btn-light`}>
                Ubah
              </Link>
              {!archived && (
                <Button variant="secondary" disabled={setStatus.isPending} onClick={() => setStatus.mutate(disabled ? 'ACTIVE' : 'DISABLED')}>
                  {disabled ? 'Aktifkan' : 'Nonaktifkan'}
                </Button>
              )}
              <Button
                variant={archived ? 'secondary' : 'danger'}
                disabled={setStatus.isPending}
                onClick={() => {
                  if (!archived && !confirm('Arsipkan link ini? Link berhenti bekerja sampai kamu memulihkannya.')) return;
                  setStatus.mutate(archived ? 'ACTIVE' : 'ARCHIVED');
                }}
              >
                {archived ? 'Pulihkan' : 'Arsipkan'}
              </Button>
            </>
          )}
        </div>
        <div className="mt-3 empty:hidden">
          <ErrorText error={setStatus.error} />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <RangePicker range={range} />
        {csv ? (
          <a href={`/api/v1/links/${id}/stats.csv?${range.query}`} download className={`${linkButton} btn-light`}>
            <Download size={16} aria-hidden />
            Unduh CSV
          </a>
        ) : (
          <Link to="/paket" className={`${linkButton} btn-light`}>
            <Download size={16} aria-hidden />
            Unduh CSV dengan paket Pro
          </Link>
        )}
      </div>
      <ErrorText error={stats.error} />
      {stats.data && !stats.error && <StatsView stats={stats.data} stale={stats.isPlaceholderData} />}

      {changes.length > 0 && (
        <section className={`${cardClass} p-4 sm:p-5`}>
          <h2 className="mb-3 font-semibold">Riwayat URL tujuan</h2>
          <ul className="space-y-3 text-sm">
            {changes.map((c) => (
              <li key={c.id}>
                <p className="text-ink-muted">{formatDateTime(c.createdAt)}</p>
                <p className="break-all">
                  Dari {c.oldUrl} ke {c.newUrl}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}
