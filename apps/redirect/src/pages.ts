const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(title: string, body: string) {
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escape(title)}</title>
<link rel="preload" href="/_/inter-tight.woff2" as="font" type="font/woff2" crossorigin>
<style>
@font-face{font-family:"Inter Tight";src:url(/_/inter-tight.woff2) format("woff2");font-weight:100 900;font-display:swap}
@font-face{font-family:Inter;src:url(/_/inter.woff2) format("woff2");font-weight:100 900;font-display:swap}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px 16px;background:linear-gradient(#58b0fa,#a9d7ff 40%,#f1f7fd) fixed;color:#0e1116;font:16px/1.5 Inter,system-ui,sans-serif}
.logo{display:flex;align-items:center;gap:8px;font:700 24px/1 "Inter Tight",system-ui,sans-serif;letter-spacing:-.02em}
main{width:100%;max-width:28rem;margin-top:24px;padding:32px 24px;border-radius:20px;background:#fff;box-shadow:0 0 0 4px rgb(255 255 255/.4),0 16px 40px -24px rgb(11 60 110/.35)}
h1{margin:0 0 8px;font:600 24px/1.25 "Inter Tight",system-ui,sans-serif;letter-spacing:-.02em}
p{margin:0;color:#47505e}
form{margin-top:24px}
label{display:block;margin-bottom:6px;font-size:14px;font-weight:500}
input,button{width:100%;height:44px;border-radius:12px;font:inherit}
input{border:1px solid #cbd5e1;padding:0 14px;background:#fff}
button{margin-top:16px;border:0;border-radius:999px;background:linear-gradient(#3b3f47,#0b0d11);color:#fff;font:500 15px Inter,system-ui,sans-serif;cursor:pointer}
button:hover{background:linear-gradient(#4c515b,#1c2027)}
.report{margin-top:24px;color:#47505e;font-size:14px}
:focus-visible{outline:2px solid #0b5cad;outline-offset:2px}
.error{margin-top:16px;padding:10px 14px;border-radius:12px;background:#fef2f2;color:#b91c1c;font-size:14px}
</style>
</head>
<body><div class="logo"><svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke-width="5.6" stroke-linecap="round" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#2a8cf0"/><path d="M9.4 7v18" stroke="#fff"/><path d="M16.7 13.3a6.2 6.2 0 0 1 6.2 6.2V25" stroke="#bfe4ff"/></svg>hayu</div><main>${body}</main><a class="report" href="/lapor">Laporkan link berbahaya</a></body>
</html>`;
}

export const messagePage = (title: string, text: string) => page(title, `<h1>${escape(title)}</h1><p>${escape(text)}</p>`);

/** Form dikirim ke alamat yang sama, jadi utm_source tetap terbawa. `referrer` menjaga sumber klik yang asli. */
export const passwordPage = (referrer: string | null, error?: string) =>
  page(
    'Link ini memakai password',
    `<h1>Link ini memakai password</h1><p>Masukkan password dari pemilik link untuk melanjutkan.</p>
${error ? `<p class="error" role="alert">${escape(error)}</p>` : ''}
<form method="post">
<input type="hidden" name="ref" value="${escape(referrer ?? '')}">
<label for="password">Password</label>
<input id="password" name="password" type="password" autocomplete="off" maxlength="100" required autofocus>
<button type="submit">Buka link</button>
</form>`,
  );
