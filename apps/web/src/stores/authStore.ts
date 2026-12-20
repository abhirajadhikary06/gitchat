import { create } from 'zustand';
import { api } from '@/services/api';
import { connectSocket, disconnectSocket } from '@/services/socket';

interface AuthUser {
  id: string;
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
  identities?: Array<{ provider: string; username: string; profileUrl: string | null }>;
  settings?: Record<string, unknown>;
}

interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  initialized: boolean;
  fetchMe: () => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: false,
  initialized: false,

  fetchMe: async () => {
    set({ loading: true });
    try {
      const user = await api.me();
      set({ user, loading: false, initialized: true });
      connectSocket();
    } catch {
      set({ user: null, loading: false, initialized: true });
      disconnectSocket();
    }
  },

  logout: async () => {
    try {
      await api.logout();
    } finally {
      disconnectSocket();
      set({ user: null });
    }
  },
}));
