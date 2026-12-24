import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../components/shell';
import { Button, cardClass, ErrorText, Field, linkButton } from '../components/ui';
import { api, type LinkChange, type ShortLink } from '../lib/api';
import { fromInputTime, toInputTime } from '../lib/format';

function SlugField() {
  const [slug, setSlug] = useState('');
  const [checked, setChecked] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setChecked(slug.trim()), 400);
    return () => clearTimeout(timer);
  }, [slug]);
  const check = useQuery({
    queryKey: ['availability', checked],
    queryFn: () => api<{ available: boolean; message?: string }>('GET', `/links/availability?${new URLSearchParams({ slug: checked })}`),
    enabled: checked !== '',
    staleTime: 0,
  });
  const result = checked && checked === slug.trim() ? check.data : undefined;
  return (
    <div>
      <Field
        label="Alamat pendek (opsional)"
        name="slug"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={50}
        placeholder="promo-lebaran"
        value={slug}
        onChange={(e) => setSlug(e.target.value)}
        hint="Kosongkan untuk alamat acak. Tidak bisa diubah setelah dibuat."
      />
      <p role="status" className={`mt-1 text-sm empty:hidden ${result?.available ? 'text-green-800' : 'text-red-700'}`}>
        {result && (result.available ? 'Alamat ini tersedia.' : result.message)}
      </p>
    </div>
  );
}

function LinkForm({ link }: { link?: ShortLink }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [removePassword, setRemovePassword] = useState(false);
  const save = useMutation({
    mutationFn: (body: object) =>
      link ? api<{ link: ShortLink }>('PATCH', `/links/${link.id}`, body) : api<{ link: ShortLink }>('POST', '/links', body),
    onSuccess: ({ link: saved }) => {
      void client.invalidateQueries({ queryKey: ['links'] });
      void client.invalidateQueries({ queryKey: ['link', saved.id] });
      navigate(`/link/${saved.id}`, { replace: true });
    },
  });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '');
    save.mutate({
      targetUrl: text('targetUrl'),
      title: text('title'),
      startsAt: fromInputTime(text('startsAt')),
      expiresAt: fromInputTime(text('expiresAt')),
      ...(text('slug').trim() && { slug: text('slug') }),
      ...(removePassword ? { password: null } : text('password') && { password: text('password') }),
    });
  }
  const advanced = !!link && (link.hasPassword || !!link.startsAt || !!link.expiresAt);
  return (
    <form onSubmit={submit} className={`${cardClass} max-w-2xl space-y-5 p-4 sm:p-5`}>
      <Field label="URL tujuan" name="targetUrl" inputMode="url" autoComplete="off" placeholder="https://" defaultValue={link?.targetUrl} required autoFocus />
      {!link && <SlugField />}
      <Field label="Judul (opsional)" name="title" maxLength={200} autoComplete="off" defaultValue={link?.title ?? ''} hint="Hanya terlihat olehmu, untuk memudahkan pencarian." />
      <details open={advanced}>
        <summary className="w-fit cursor-pointer py-2 text-sm font-medium text-brand">Password dan jadwal</summary>
        <div className="mt-3 space-y-5">
          <Field
            label={link?.hasPassword ? 'Password baru' : 'Password'}
            name="password"
            type="text"
            autoComplete="off"
            minLength={4}
            maxLength={100}
            disabled={removePassword}
            hint={link?.hasPassword ? 'Link ini sudah memakai password. Kosongkan jika tidak diganti.' : 'Minimal 4 karakter. Catat dulu, karena tidak bisa dilihat lagi.'}
          />
          {link?.hasPassword && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-brand" checked={removePassword} onChange={(e) => setRemovePassword(e.target.checked)} />
              Hapus password
            </label>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Mulai (WIB)" name="startsAt" type="datetime-local" defaultValue={toInputTime(link?.startsAt ?? null)} />
            <Field label="Berakhir (WIB)" name="expiresAt" type="datetime-local" defaultValue={toInputTime(link?.expiresAt ?? null)} />
          </div>
        </div>
      </details>
      <ErrorText error={save.error} />
      <div className="flex gap-2">
        <Button type="submit" disabled={save.isPending}>
          {link ? 'Simpan perubahan' : 'Buat link'}
        </Button>
        <Link to={link ? `/link/${link.id}` : '/link'} className={`${linkButton} text-ink-soft hover:bg-slate-100`}>
          Batal
        </Link>
      </div>
    </form>
  );
}

export function NewLinkPage() {
  return (
    <Page title="Buat link">
      <LinkForm />
    </Page>
  );
}

export const useLink = (id: number) =>
  useQuery({ queryKey: ['link', id], queryFn: () => api<{ link: ShortLink; changes: LinkChange[] }>('GET', `/links/${id}`) });

export function EditLinkPage() {
  const { data, error } = useLink(Number(useParams().id));
  return (
    <Page title={data ? `Ubah ${data.link.slug}` : 'Ubah link'}>
      <ErrorText error={error} />
      {data && <LinkForm key={data.link.id} link={data.link} />}
    </Page>
  );
}
