import { createHash } from 'node:crypto';
import { z } from 'zod';
import { env, google } from '../env';

const REDIRECT_URI = `${env.WEB_URL}/api/v1/auth/google/callback`;

/** Halaman pilih akun Google. Memakai PKCE: kode yang bocor tidak bisa ditukar tanpa `verifier`. */
export function googleAuthUrl(state: string, verifier: string) {
  const query = new URLSearchParams({
    client_id: google!.id,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${query}`;
}

const claimsSchema = z.object({
  iss: z.enum(['https://accounts.google.com', 'accounts.google.com']),
  aud: z.string().refine((aud) => aud === google?.id),
  exp: z.number().refine((exp) => exp * 1000 > Date.now()),
  sub: z.string().min(1).max(191),
  email: z.string().max(191).transform((e) => e.trim().toLowerCase()),
  email_verified: z.boolean(),
  name: z.string().optional(),
  /** Hanya ada pada akun Google Workspace. */
  hd: z.string().optional(),
});

/** Menukar kode dengan identitas pengguna. Tanda tangan token tidak perlu diperiksa karena token diterima langsung dari Google lewat HTTPS. */
export async function googleIdentity(code: string, verifier: string) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: google!.id,
      client_secret: google!.secret,
      redirect_uri: REDIRECT_URI,
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => null)) as { id_token?: string; error?: string } | null;
  if (!res.ok || !body?.id_token) throw new Error(`Google menolak kode: ${body?.error ?? res.status}`);
  const claims = claimsSchema.parse(JSON.parse(Buffer.from(body.id_token.split('.')[1] ?? '', 'base64url').toString()));
  return {
    id: claims.sub,
    email: claims.email,
    emailVerified: claims.email_verified,
    // Hanya untuk Gmail dan Workspace Google menjamin pemilik akun masih memegang emailnya.
    ownsEmail: claims.email_verified && (claims.email.endsWith('@gmail.com') || claims.hd !== undefined),
    name: (claims.name?.trim() || claims.email.split('@')[0]!).slice(0, 100),
  };
}
