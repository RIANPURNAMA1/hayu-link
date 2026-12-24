import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Page } from '../components/shell';
import { Button, cardClass, ErrorText } from '../components/ui';
import { api, type AdminOrder } from '../lib/api';
import { formatDateTime, formatRupiah } from '../lib/format';
import { planLabel } from '../lib/labels';
import { OrderBadge } from './billing';

export function OrdersPage() {
  const client = useQueryClient();
  const [status, setStatus] = useState<'WAITING' | 'ALL'>('WAITING');
  const list = useQuery({
    queryKey: ['orders', status],
    queryFn: () => api<{ orders: AdminOrder[] }>('GET', `/admin/orders?status=${status}`),
    refetchInterval: 30_000,
  });
  const decide = useMutation({
    mutationFn: ({ id, action, note }: { id: number; action: 'approve' | 'reject'; note?: string }) =>
      api<{ emailSent: boolean }>('POST', `/admin/orders/${id}/${action}`, note ? { note } : undefined),
    onSettled: () => client.invalidateQueries({ queryKey: ['orders'] }),
  });
  const orders = list.data?.orders;

  function approve(o: AdminOrder) {
    if (!confirm(`Aktifkan paket ${planLabel[o.plan]} untuk ${o.user.name}?\n\nPastikan ${formatRupiah(o.amount)} sudah masuk ke rekening.`)) return;
    decide.mutate({ id: o.id, action: 'approve' });
  }
  function reject(o: AdminOrder) {
    const note = prompt('Alasan, akan terlihat oleh pelanggan:', 'Dana belum masuk ke rekening kami.')?.trim();
    if (note) decide.mutate({ id: o.id, action: 'reject', note });
  }

  return (
    <Page title="Pesanan">
      <select aria-label="Tampilkan" className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
        <option value="WAITING">Perlu dicek</option>
        <option value="ALL">50 pesanan terbaru</option>
      </select>
      <ErrorText error={list.error ?? decide.error} />
      {decide.data && !decide.data.emailSent && (
        <p role="status" className="rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
          Tersimpan, tetapi email ke pelanggan tidak terkirim. Kabari sendiri.
        </p>
      )}
      {orders?.length === 0 && <p className={`${cardClass} p-5 text-ink-soft`}>{status === 'WAITING' ? 'Tidak ada transfer yang perlu dicek.' : 'Belum ada pesanan.'}</p>}
      {!!orders?.length && (
        <ul className={`${cardClass} divide-y divide-slate-200 text-sm`}>
          {orders.map((o) => (
            <li key={o.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-display text-lg font-semibold">{formatRupiah(o.amount)}</span>
                  <OrderBadge status={o.status} />
                </p>
                <p className="mt-1">
                  #{o.id} Paket {planLabel[o.plan]}, {o.months === 12 ? '1 tahun' : '1 bulan'}
                  {o.senderName && `, pengirim ${o.senderName}`}
                </p>
                <p className="truncate text-ink-soft">
                  {o.user.name}, {o.user.email}
                </p>
                <p className="text-ink-soft">
                  {o.paidAt ? `Diaktifkan ${formatDateTime(o.paidAt)} oleh ${o.approvedBy?.name}` : `Dipesan ${formatDateTime(o.createdAt)}`}
                </p>
                {o.note && <p className="text-red-700">{o.note}</p>}
              </div>
              {o.status !== 'PAID' && (
                <div className="flex gap-2">
                  <Button small disabled={decide.isPending} onClick={() => approve(o)}>
                    Aktifkan
                  </Button>
                  {o.status === 'WAITING' && (
                    <Button small variant="danger" disabled={decide.isPending} onClick={() => reject(o)}>
                      Tolak
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
