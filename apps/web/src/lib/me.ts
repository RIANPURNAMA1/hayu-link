import { useQuery } from '@tanstack/react-query';
import { api, ApiError, type Me } from './api';

/** `data` bernilai null jika belum masuk. */
export const useMe = () =>
  useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return (await api<{ user: Me }>('GET', '/me')).user;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
  });
