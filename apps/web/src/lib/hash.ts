import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Datang dari halaman lain lewat tautan seperti /#harga: bagiannya baru ada setelah halaman digambar (`ready`). */
export function useHashScroll(ready = true) {
  const { hash } = useLocation();
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
    // Klik di halaman yang sama sudah ditangani Lenis, jadi cukup sekali saat siap.
  }, [ready]);
}
