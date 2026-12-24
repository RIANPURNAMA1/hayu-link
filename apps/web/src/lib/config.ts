import { useQuery } from '@tanstack/react-query';
import { api, type Config } from './api';

/** Paket, status pendaftaran, dan identitas usaha. Bisa dibaca tanpa masuk. */
export const useConfig = () => useQuery({ queryKey: ['config'], queryFn: () => api<Config>('GET', '/config') });
