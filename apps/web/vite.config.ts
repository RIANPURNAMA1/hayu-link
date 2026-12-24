import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5180,
    strictPort: true,
    // Satu origin dengan API, jadi cookie sesi berlaku tanpa CORS.
    proxy: { '/api': `http://127.0.0.1:${process.env.API_PORT ?? 4100}` },
  },
});
