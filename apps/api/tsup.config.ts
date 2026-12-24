import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts', 'src/invite-admin.ts'],
  format: ['esm'],
  target: 'node20',
  clean: true,
  // Paket internal berupa TypeScript mentah, jadi harus ikut dibundel.
  noExternal: [/^@hayuk\//],
  // Prisma memuat mesin native, jadi harus tetap diambil dari node_modules.
  external: ['@prisma/client'],
});
