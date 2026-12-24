import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Page } from '../components/shell';
import { ShortenBar } from '../components/shorten-bar';
import { Headline, TopLinks, useOverview } from '../components/stats';
import { CopyButton, ErrorText } from '../components/ui';
import { api, type ShortLink } from '../lib/api';
import { withoutScheme } from '../lib/format';
import { useMe } from '../lib/me';
import { pendingLink } from '../lib/pending';

function QuickCreate({ waiting }: { waiting: boolean }) {
  const client = useQueryClient();
  const [pending] = useState(pendingLink.read);
  // Selama email belum diverifikasi, link yang dibawa dari halaman depan disimpan dulu.
  useEffect(() => {
    if (!waiting) pendingLink.clear();
  }, [waiting]);
  const create = useMutation({
    mutationFn: (targetUrl: string) => api<{ link: ShortLink }>('POST', '/links', { targetUrl }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['links'] }),
  });
  const link = create.data?.link;
  return (
    <ShortenBar
      busy={create.isPending}
      defaultValue={pending}
      onSubmit={(url, form) =>
        create.mutate(url, {
          onSuccess: () => {
            const input = form.elements.namedItem('targetUrl') as HTMLInputElement;
            input.value = '';
          },
        })
      }
    >
      <div className="mb-3 empty:hidden">
        <ErrorText error={create.error} />
        {link && !create.error && (
          <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg bg-brand-light p-3">
            <Link to={`/link/${link.id}`} className="min-w-0 flex-1 truncate font-display text-base font-semibold text-brand-dark hover:underline">
              {withoutScheme(link.shortUrl)}
            </Link>
            <CopyButton key={link.id} text={link.shortUrl} />
          </div>
        )}
      </div>
      Mau pilih alamat sendiri, password, atau jadwal?{' '}
      <Link to="/link/baru" className="text-brand-dark underline">
        Pengaturan lengkap
      </Link>
    </ShortenBar>
  );
}

export function DashboardPage() {
  const { data: me } = useMe();
  const stats = useOverview('');
  return (
    <Page title={`Halo, ${me?.name}`}>
      <section className="rounded-card bg-white p-5 shadow-card sm:p-7">
        <h2 className="text-2xl font-medium">Mau pendekkan link apa?</h2>
        <div className="mt-4">
          <QuickCreate waiting={me?.mustVerifyEmail ?? false} />
        </div>
      </section>
      <div className="flex items-end justify-between gap-3 pt-2">
        <h2 className="text-2xl font-medium">30 hari terakhir</h2>
        <Link to="/analitik" className="py-1 text-sm font-medium text-brand-dark hover:underline">
          Lihat analitik lengkap
        </Link>
      </div>
      <ErrorText error={stats.error} />
      {stats.data && !stats.error && (
        <>
          <Headline stats={stats.data} />
          <TopLinks links={stats.data.topLinks} search="" />
        </>
      )}
    </Page>
  );
}
