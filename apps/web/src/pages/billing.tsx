import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { PlanCards } from '../components/plans';
import { Page } from '../components/shell';
import { Button, cardClass, CopyButton, ErrorText, Field } from '../components/ui';
import { api, type Billing, type Order, type Plan } from '../lib/api';
import { useConfig } from '../lib/config';
import { formatDateTime, formatFullDay, formatNumber, formatRupiah, wibDay } from '../lib/format';
import { orderLabel, planLabel } from '../lib/labels';
import { useMe } from '../lib/me';

const day = (iso: string) => formatFullDay(wibDay(Date.parse(iso)));
const lengthLabel = (months: number) => (months === 12 ? '1 tahun' : `${months} bulan`);

export function OrderBadge({ status }: { status: Order['status'] }) {
  const [label, className] = orderLabel[status];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${className}`}>{label}</span>;
}

function CurrentPlan({ billing: { plan, linksUsed } }: { billing: Billing }) {
  const until = useMe().data?.planExpiresAt;
  const daysLeft = until ? Math.ceil((Date.parse(until) - Date.now()) / 86_400_000) : null;
  return (
    <section className={`${cardClass} grid gap-5 p-4 sm:grid-cols-2 sm:p-5`}>
      <div>
        <h2 className="font-sans text-sm text-ink-soft">Paketmu</h2>
        <p className="mt-1 font-display text-2xl font-semibold">{plan.name}</p>
        {until && (
          <p className={`mt-1 text-sm ${daysLeft! <= 7 ? 'font-medium text-amber-800' : 'text-ink-soft'}`}>
            Berlaku sampai {day(until)}
            {daysLeft! <= 7 && `, ${daysLeft} hari lagi. Perpanjang supaya batasnya tidak kembali ke Gratis.`}
          </p>
        )}
      </div>
      <div>
        <h2 className="font-sans text-sm text-ink-soft">Link baru dalam 24 jam terakhir</h2>
        <p className="mt-1 font-display text-2xl font-semibold">
          {formatNumber(linksUsed)} <span className="text-base font-medium text-ink-soft">dari {formatNumber(plan.linksPerDay)}</span>
        </p>
        <div className="mt-2 h-1.5 rounded-full bg-brand-light" aria-hidden>
          <div className="h-1.5 rounded-full bg-brand" style={{ width: `${Math.min(100, (linksUsed / plan.linksPerDay) * 100)}%` }} />
        </div>
      </div>
    </section>
  );
}

function OpenOrder({ order, bank }: { order: Order; bank: Billing['bank'] }) {
  const client = useQueryClient();
  const refresh = { onSettled: () => client.invalidateQueries({ queryKey: ['billing'] }) };
  const confirmPaid = useMutation({ mutationFn: (senderName: string) => api('POST', `/orders/${order.id}/confirm`, { senderName }), ...refresh });
  const cancel = useMutation({ mutationFn: () => api('POST', `/orders/${order.id}/cancel`), ...refresh });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    confirmPaid.mutate(String(new FormData(e.currentTarget).get('senderName')));
  }
  const title = `Paket ${planLabel[order.plan]}, ${lengthLabel(order.months)}`;
  if (order.status === 'WAITING') {
    return (
      <section className={`${cardClass} p-4 sm:p-5`}>
        <OrderBadge status="WAITING" />
        <h2 className="mt-3 text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-ink-soft">Transfer {formatRupiah(order.amount)} sedang kami cocokkan. Kami kirim email begitu paketnya aktif.</p>
      </section>
    );
  }
  return (
    <section className={`${cardClass} p-4 sm:p-5`}>
      <OrderBadge status="PENDING" />
      <h2 className="mt-3 text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-ink-soft">Transfer sebelum {formatDateTime(order.payBefore)}. Lewat dari itu, pesanan dibatalkan otomatis.</p>
      <dl className="mt-4 grid gap-4 rounded-xl bg-field p-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-ink-soft">Transfer tepat sebesar</dt>
          <dd className="mt-1 flex items-center gap-3">
            <span className="font-display text-2xl font-semibold">{formatRupiah(order.amount)}</span>
            <CopyButton small text={String(order.amount)} />
          </dd>
          <dd className="mt-1 text-sm text-ink-soft">Sudah termasuk kode unik {order.uniqueCode} supaya pembayaranmu mudah dicocokkan.</dd>
        </div>
        {bank ? (
          <div>
            <dt className="text-sm text-ink-soft">Ke rekening {bank.name}</dt>
            <dd className="mt-1 flex items-center gap-3">
              <span className="font-display text-2xl font-semibold">{bank.account}</span>
              <CopyButton small text={bank.account} />
            </dd>
            <dd className="mt-1 text-sm text-ink-soft">a.n. {bank.holder}</dd>
          </div>
        ) : (
          <p className="text-sm text-red-700">Rekening tujuan sedang tidak tersedia. Jangan transfer dulu.</p>
        )}
      </dl>
      <form onSubmit={submit} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field label="Nama pemilik rekening pengirim" name="senderName" autoComplete="name" maxLength={100} required />
        </div>
        <Button type="submit" disabled={confirmPaid.isPending}>
          Saya sudah transfer
        </Button>
        <Button variant="secondary" disabled={cancel.isPending} onClick={() => confirm('Batalkan pesanan ini?') && cancel.mutate()}>
          Batalkan
        </Button>
      </form>
      <div className="mt-3 empty:hidden">
        <ErrorText error={confirmPaid.error ?? cancel.error} />
      </div>
    </section>
  );
}

export function BillingPage() {
  const client = useQueryClient();
  const me = useMe().data;
  const config = useConfig();
  const billing = useQuery({ queryKey: ['billing'], queryFn: () => api<Billing>('GET', '/billing'), staleTime: 0 });
  const buy = useMutation({
    mutationFn: (body: { plan: string; months: number }) => api('POST', '/orders', body),
    onSuccess: () => scrollTo({ top: 0 }),
    onSettled: () => client.invalidateQueries({ queryKey: ['billing'] }),
  });
  const data = billing.data;
  const open = data?.orders.find((o) => o.status === 'PENDING' || o.status === 'WAITING');
  const closed = data?.orders.filter((o) => o !== open) ?? [];
  const unlimited = (me && me.role !== 'USER') || (me?.plan.code !== 'FREE' && !me?.planExpiresAt);

  function action(plan: Plan, months: 1 | 12) {
    if (plan.code === 'FREE') return <p className="py-2.5 text-center text-sm text-ink-soft">{data?.plan.code === 'FREE' ? 'Paketmu sekarang' : 'Berlaku setelah paketmu habis'}</p>;
    const current = data?.plan.code === plan.code;
    return (
      <Button className="w-full" variant={plan.code === 'PRO' ? 'primary' : 'secondary'} disabled={buy.isPending || !config.data?.paymentReady} onClick={() => buy.mutate({ plan: plan.code, months })}>
        {current ? 'Perpanjang' : `Pilih ${plan.name}`}
      </Button>
    );
  }

  return (
    <Page title="Paket dan tagihan">
      <ErrorText error={billing.error ?? config.error ?? buy.error} />
      {data && <CurrentPlan billing={data} />}
      {data && open && <OpenOrder order={open} bank={data.bank} />}
      {data && !open && !unlimited && config.data && (
        <section className="pt-4">
          <h2 className="mb-4 text-lg font-semibold">Pilih paket</h2>
          {!config.data.paymentReady && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-800">Paket berbayar belum bisa dipesan.</p>}
          <PlanCards plans={config.data.plans} action={action} />
          <p className="mt-4 text-sm text-ink-soft">
            Perpanjangan menambah masa berlaku yang tersisa. Jika pindah paket, sisa masa paket lama dihitung ke paket baru menurut harganya.
          </p>
        </section>
      )}
      {closed.length > 0 && (
        <section className="pt-4">
          <h2 className="mb-3 text-lg font-semibold">Riwayat pesanan</h2>
          <ul className={`${cardClass} divide-y divide-slate-200 text-sm`}>
            {closed.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
                <div>
                  <p className="font-medium">
                    #{o.id} Paket {planLabel[o.plan]}, {lengthLabel(o.months)}
                  </p>
                  <p className="text-ink-soft">
                    {day(o.paidAt ?? o.createdAt)}, {formatRupiah(o.amount)}
                  </p>
                  {o.note && <p className="mt-1 text-red-700">{o.note}</p>}
                </div>
                <OrderBadge status={o.status} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}
