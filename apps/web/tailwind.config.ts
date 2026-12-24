import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.tsx'],
  theme: {
    extend: {
      colors: {
        // DEFAULT untuk grafik dan tanda pilihan, dark untuk teks dan tautan, sky untuk latar atas halaman.
        brand: { DEFAULT: '#2A8CF0', dark: '#0B5CAD', light: '#E6F3FF', sky: '#58B0FA' },
        ink: { DEFAULT: '#0E1116', soft: '#47505E', muted: '#5D6675' },
        field: '#F1F7FD',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'system-ui', 'sans-serif'],
        display: ['"Inter Tight Variable"', '"Inter Variable"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { card: 'var(--card-radius, 20px)' },
      boxShadow: {
        card: '0 0 0 4px rgb(255 255 255 / 0.4), 0 16px 40px -24px rgb(11 60 110 / 0.35)',
        float: '0 16px 36px -12px rgb(11 60 110 / 0.4)',
      },
    },
  },
} satisfies Config;
