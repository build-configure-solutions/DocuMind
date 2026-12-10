import { create } from 'zustand';
import { api } from '../api/client.js';

export const useAuthStore = create((set) => ({
  user: null,
  token: localStorage.getItem('documind_token') || null,
  isAuthenticated: !!localStorage.getItem('documind_token'),
  loading: false,
  error: null,
  errorStatus: null,

  login: async (username, password) => {
    set({ loading: true, error: null, errorStatus: null });
    try {
      const result = await api.login(username, password);
      localStorage.setItem('documind_token', result.token);
      set({ user: result.user, token: result.token, isAuthenticated: true, loading: false });
      // Propaga mustChangePassword al chiamante per redirect condizionale
      return result;
    } catch (err) {
      // errorStatus permette alla UI di distinguere i casi (es. 404 = tenant
      // inesistente nel path → messaggio dedicato) senza match sulla stringa
      set({ error: err.message, errorStatus: err.status ?? null, loading: false });
      throw err;
    }
  },

  logout: () => {
    localStorage.removeItem('documind_token');
    set({ user: null, token: null, isAuthenticated: false });
  },

  fetchMe: async () => {
    try {
      const data = await api.getMe();
      set({ user: data.user, isAuthenticated: true });
    } catch {
      localStorage.removeItem('documind_token');
      set({ user: null, token: null, isAuthenticated: false });
    }
  },
}));
