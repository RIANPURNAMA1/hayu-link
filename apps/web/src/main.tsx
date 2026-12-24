import '@fontsource-variable/inter';
import '@fontsource-variable/inter-tight';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app';
import './index.css';

// Isinya sengaja sesedikit ini: jika file ini dijalankan ulang saat development, React terpasang dua kali di halaman yang sama.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
