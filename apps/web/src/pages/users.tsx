import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, CopyButton, ErrorText, Field } from '../components/ui';
import { Page } from '../components/shell';
import { api, type AdminUser, type Invite, type PlanCode, type Role } from '../lib/api';
import { fromInputTime, wibDay } from '../lib/format';
import { planLabel, roleLabel } from '../lib/labels';
import { useMe } from '../lib/me';

const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' });
const selectClass = 'rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm disabled:bg-slate-100 disabled:text-ink-muted';

function CopyLink({ url }: { url: string }) {
  return (
    <div className="flex gap-2">
      <input
        readOnly
        value={url}
        aria-label="Link undangan"
        onFocus={(e) => e.currentTarget.select()}
        className="h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-ink"
      />
      <CopyButton text={url} label="Salin link" />
    </div>
  );
}

function RoleOptions() {
  return (Object.keys(roleLabel) as Role[]).map((role) => (
    <option key={role} value={role}>
      {roleLabel[role]}
    </option>
  ));
}

/** `owner`: Super Admin, satu-satunya yang boleh mengatur peran. */
function InviteForm({ owner }: { owner: boolean }) {
  const client = useQueryClient();
  const invite = useMutation({
    mutationFn: (body: { email: string; role: Role }) =>
      api<{ invite: Invite; url: string; emailSent: boolean }>('POST', '/admin/invites', body),
    onSuccess: () => client.invalidateQueries({ queryKey: ['invites'] }),
  });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    invite.mutate({ email: String(data.get('email')), role: (data.get('role') ?? 'USER') as Role }, { onSuccess: () => form.reset() });
  }
  return (
    <section className="rounded-card bg-white shadow-card p-4 sm:p-5">
      <h2 className="mb-4 font-semibold">Undang pengguna</h2>
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field label="Email" name="email" type="email" autoComplete="off" required />
        </div>
        {owner && (
          <label className="text-sm font-medium text-ink">
            <span className="mb-1.5 block">Peran</span>
            <select name="role" className={`${selectClass} h-11 w-full font-normal`}>
              <RoleOptions />
            </select>
          </label>
        )}
        <Button type="submit" disabled={invite.isPending}>
          Buat undangan
        </Button>
      </form>
      <div className="mt-4 empty:hidden">
        <ErrorText error={invite.error} />
        {invite.data && (
          <div role="status" className="space-y-3 rounded-lg bg-brand-light p-4 text-sm">
            <p>
              {invite.data.emailSent
                ? `Undangan sudah dikirim ke ${invite.data.invite.email}. Kamu juga bisa membagikan link ini.`
                : `Email tidak terkirim. Salin link ini dan kirim sendiri ke ${invite.data.invite.email}.`}{' '}
              Link hanya ditampilkan sekali dan berlaku 7 hari.
            </p>
            <CopyLink key={invite.data.url} url={invite.data.url} />
          </div>
        )}
      </div>
    </section>
  );
}

function PendingInvites() {
  const client = useQueryClient();
  const invites = useQuery({ queryKey: ['invites'], queryFn: () => api<{ invites: Invite[] }>('GET', '/admin/invites') });
  const cancel = useMutation({
    mutationFn: (id: number) => api('DELETE', `/admin/invites/${id}`),
    onSuccess: () => client.invalidateQueries({ queryKey: ['invites'] }),
  });
  if (invites.error) return <ErrorText error={invites.error} />;
  if (!invites.data?.invites.length) return null;
  return (
    <section>
      <h2 className="mb-3 mt-4 font-semibold">Undangan yang belum diterima</h2>
      <ErrorText error={cancel.error} />
      <ul className="divide-y divide-slate-200 rounded-card bg-white shadow-card">
        {invites.data.invites.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{i.email}</p>
              <p className="text-sm text-ink-muted">
                {roleLabel[i.role]}, berlaku sampai {date.format(new Date(i.expiresAt))}
              </p>
            </div>
            <Button small variant="secondary" disabled={cancel.isPending} onClick={() => cancel.mutate(i.id)}>
              Batalkan
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function planText(u: AdminUser) {
  if (u.role !== 'USER') return 'Memakai batas paket Bisnis';
  if (u.plan === 'FREE') return 'Paket Gratis';
  if (!u.planExpiresAt) return `Paket ${planLabel[u.plan]}, tanpa batas waktu`;
  const day = date.format(new Date(u.planExpiresAt));
  return Date.parse(u.planExpiresAt) > Date.now() ? `Paket ${planLabel[u.plan]} sampai ${day}` : `Paket ${planLabel[u.plan]} habis ${day}`;
}

const roleEffect: Record<Role, string> = {
  USER: 'Akun ini hanya bisa mengelola link miliknya.',
  ADMIN: 'Akun ini bisa mengecek pembayaran, mengurus pengguna biasa, dan memblokir link.',
  SUPER_ADMIN: 'Akun ini bisa mengatur harga, rekening, dan peran, termasuk peranmu.',
};

type Change = { id: number; role?: Role; status?: AdminUser['status']; plan?: PlanCode; planExpiresAt?: string | null };

function PlanForm({ user, busy, onSave }: { user: AdminUser; busy: boolean; onSave: (change: Change) => void }) {
  const [plan, setPlan] = useState(user.plan);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const until = String(new FormData(e.currentTarget).get('until') ?? '');
    onSave({ id: user.id, plan, planExpiresAt: until ? fromInputTime(`${until}T23:59`) : null });
  }
  return (
    <form onSubmit={submit} className="mt-3 flex flex-col gap-3 rounded-xl bg-field p-4 sm:flex-row sm:items-end">
      <label className="text-sm font-medium text-ink">
        <span className="mb-1.5 block">Paket</span>
        <select className={`${selectClass} h-11 w-full font-normal`} value={plan} onChange={(e) => setPlan(e.target.value as PlanCode)}>
          {Object.entries(planLabel).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {plan !== 'FREE' && (
        <div className="flex-1">
          <Field label="Berlaku sampai (kosong berarti tanpa batas)" name="until" type="date" min={wibDay(Date.now())} defaultValue={user.planExpiresAt ? wibDay(Date.parse(user.planExpiresAt)) : ''} />
        </div>
      )}
      <Button type="submit" disabled={busy}>
        Simpan paket
      </Button>
    </form>
  );
}

function UserList({ owner }: { owner: boolean }) {
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const me = useMe();
  const client = useQueryClient();
  const users = useQuery({
    queryKey: ['users', q],
    queryFn: () => api<{ users: AdminUser[]; total: number }>('GET', `/admin/users?${new URLSearchParams({ q })}`),
    placeholderData: keepPreviousData,
  });
  const update = useMutation({
    mutationFn: ({ id, ...body }: Change) =>
      api('PATCH', `/admin/users/${id}`, body),
    onSettled: () => client.invalidateQueries({ queryKey: ['users'] }),
  });
  return (
    <section>
      <h2 className="mb-3 mt-4 font-semibold">Daftar pengguna{users.data && ` (${users.data.total})`}</h2>
      <input type="search" aria-label="Cari pengguna" placeholder="Cari nama atau email" className={`${selectClass} mb-3 h-11 w-full`} value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="mb-3 empty:hidden">
        <ErrorText error={users.error ?? update.error} />
      </div>
      <ul className="divide-y divide-slate-200 rounded-card bg-white shadow-card">
        {users.data?.users.map((u) => {
          const self = u.id === me.data?.id;
          const active = u.status === 'ACTIVE';
          return (
            <li key={u.id} className="px-4 py-3 sm:px-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className={`truncate text-sm font-medium ${active ? '' : 'text-ink-muted'}`}>
                  {u.name}
                  {self && <span className="font-normal text-ink-muted"> (kamu)</span>}
                  {!active && <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-ink-soft">Nonaktif</span>}
                </p>
                <p className="truncate text-sm text-ink-muted">
                  {u.email}
                  {!u.emailVerifiedAt && ' (belum diverifikasi)'}
                </p>
                <p className="text-sm text-ink-muted">{planText(u)}</p>
              </div>
              {self || (u.role !== 'USER' && !owner) ? (
                <span className="text-sm text-ink-muted">{roleLabel[u.role]}</span>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {u.role === 'USER' && (
                    <Button small variant="secondary" aria-expanded={editing === u.id} onClick={() => setEditing(editing === u.id ? null : u.id)}>
                      Atur paket
                    </Button>
                  )}
                  {owner && (
                    <select
                      aria-label={`Peran ${u.name}`}
                      className={`${selectClass} h-11 sm:h-9`}
                      value={u.role}
                      disabled={update.isPending}
                      onChange={(e) => {
                        const role = e.target.value as Role;
                        if (confirm(`Jadikan ${u.name} ${roleLabel[role]}?\n\n${roleEffect[role]}`)) update.mutate({ id: u.id, role });
                      }}
                    >
                      <RoleOptions />
                    </select>
                  )}
                  <Button
                    small
                    variant={active ? 'danger' : 'secondary'}
                    disabled={update.isPending}
                    onClick={() => {
                      if (active && !confirm(`Nonaktifkan ${u.name}? Akun ini langsung dikeluarkan dan tidak bisa masuk.`)) return;
                      update.mutate({ id: u.id, status: active ? 'DISABLED' : 'ACTIVE' });
                    }}
                  >
                    {active ? 'Nonaktifkan' : 'Aktifkan'}
                  </Button>
                </div>
              )}
              </div>
              {editing === u.id && <PlanForm user={u} busy={update.isPending} onSave={(change) => update.mutate(change, { onSuccess: () => setEditing(null) })} />}
            </li>
          );
        })}
      </ul>
      {users.data && users.data.total > users.data.users.length && <p className="mt-3 text-sm text-ink-soft">Menampilkan {users.data.users.length} akun terbaru. Cari untuk menemukan yang lain.</p>}
    </section>
  );
}

export function UsersPage() {
  const owner = useMe().data?.role === 'SUPER_ADMIN';
  return (
    <Page title="Pengguna">
      <InviteForm owner={owner} />
      <PendingInvites />
      <UserList owner={owner} />
    </Page>
  );
}
