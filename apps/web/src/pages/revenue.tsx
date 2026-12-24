import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Page } from '../components/shell';
import { cardClass, ErrorText } from '../components/ui';
import { api, type Revenue } from '../lib/api';
import { formatMonth, formatNumber, formatRupiah } from '../lib/format';

function Figure({ label, value, note }: { label: string; value: string; note: ReactNode }) {
  return (
    <div className={`${cardClass} p-4 sm:p-5`}>
      <h2 className="font-sans text-sm text-ink-soft">{label}</h2>
      <p className="mt-1 font-display text-xl font-semibold tracking-tight sm:text-2xl">{value}</p>
      <p className="mt-1 text-sm text-ink-soft">{note}</p>
    </div>
  );
}

function Figures({ data: { months, allTime, waiting, customers } }: { data: Revenue }) {
  const [now, before] = [months[0]!, months[1]!];
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <Figure label="Bulan ini" value={formatRupiah(now.total)} note={`Bulan lalu ${formatRupiah(before.total)}`} />
      <Figure
        label="Menunggu dicek"
        value={formatRupiah(waiting.total)}
        note={
          waiting.orders ? (
            <Link to="/pesanan" className="font-medium text-brand-dark underline">
              {formatNumber(waiting.orders)} pesanan
            </Link>
          ) : (
            'Tidak ada pesanan'
          )
        }
      />
      <Figure label="Pelanggan aktif" value={formatNumber(customers.PRO + customers.BISNIS)} note={`${formatNumber(customers.PRO)} Pro, ${formatNumber(customers.BISNIS)} Bisnis`} />
      <Figure label="Sejak awal" value={formatRupiah(allTime)} note="Semua pesanan lunas" />
    </div>
  );
}

function Months({ months }: { months: Revenue['months'] }) {
  const max = Math.max(...months.map((m) => m.total));
  const cell = 'px-3 py-3 text-right tabular-nums';
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <h2 className="px-4 pb-2 pt-5 text-lg font-semibold sm:px-5">12 bulan terakhir</h2>
      <table className="w-full text-sm">
        <thead className="text-ink-soft">
          <tr>
            <th className="px-4 py-2 text-left font-normal sm:px-5">Bulan</th>
            <th className="hidden w-2/5 md:table-cell" aria-hidden />
            <th className={`${cell} hidden py-2 font-normal sm:table-cell`}>Pro</th>
            <th className={`${cell} hidden py-2 font-normal sm:table-cell`}>Bisnis</th>
            <th className={`${cell} py-2 font-normal`}>Pesanan</th>
            <th className={`${cell} py-2 pr-4 font-normal sm:pr-5`}>Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 border-t border-slate-200">
          {months.map((m) => (
            <tr key={m.month} className="hover:bg-field">
              <th className="whitespace-nowrap px-4 py-3 text-left font-normal sm:px-5">{formatMonth(m.month)}</th>
              <td className="hidden md:table-cell" aria-hidden>
                {m.total > 0 && <div className="h-3 min-w-1 rounded-r bg-brand" style={{ width: `${(m.total / max) * 100}%` }} />}
              </td>
              <td className={`${cell} hidden sm:table-cell`}>{formatRupiah(m.PRO)}</td>
              <td className={`${cell} hidden sm:table-cell`}>{formatRupiah(m.BISNIS)}</td>
              <td className={cell}>{formatNumber(m.orders)}</td>
              <td className={`${cell} whitespace-nowrap pr-4 font-semibold sm:pr-5`}>{formatRupiah(m.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function RevenuePage() {
  const revenue = useQuery({ queryKey: ['revenue'], queryFn: () => api<Revenue>('GET', '/admin/revenue'), staleTime: 0 });
  return (
    <Page title="Pemasukan">
      <ErrorText error={revenue.error} />
      {revenue.data && (
        <>
          <Figures data={revenue.data} />
          <Months months={revenue.data.months} />
          <p className="text-sm text-ink-soft">
            Dihitung dari pesanan yang sudah diaktifkan, menurut bulan pengaktifannya (WIB) dan termasuk kode unik. Pengembalian dana dan paket yang diberikan manual tidak tercatat di sini.
          </p>
        </>
      )}
    </Page>
  );
}
