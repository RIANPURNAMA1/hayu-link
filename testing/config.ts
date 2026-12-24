import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/** Setiap aplikasi memakai database uji sendiri supaya tesnya bisa berjalan bersamaan. */
export function testConfig(app: string) {
  try {
    process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
  } catch {
    // Tanpa .env: TEST_DATABASE_URL harus datang dari lingkungan.
  }
  const url = new URL(process.env.TEST_DATABASE_URL || 'mysql://kosong');
  if (!url.pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL harus diisi dan nama databasenya berakhiran _test.');
  }
  url.pathname = url.pathname.replace(/_test$/, `_${app}_test`);
  // Dibaca global-setup.ts, yang berjalan di proses ini.
  process.env.DATABASE_URL = url.href;
  return defineConfig({
    test: {
      globalSetup: fileURLToPath(new URL('./global-setup.ts', import.meta.url)),
      fileParallelism: false,
      env: {
        NODE_ENV: 'test',
        DATABASE_URL: url.href,
        WEB_URL: 'http://localhost:5180',
        SHORT_URL: 'http://localhost:4200',
        SMTP_HOST: '',
        SIGNUP_OPEN: 'true',
        GOOGLE_CLIENT_ID: 'klien-uji',
        GOOGLE_CLIENT_SECRET: 'rahasia-uji',
        WEB_RISK_API_KEY: 'kunci-uji',
      },
    },
  });
}
