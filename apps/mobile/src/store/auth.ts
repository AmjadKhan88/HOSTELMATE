import { create } from 'zustand';
import type { LoginInput, RegisterInput, UserDTO } from '@hostelmate/shared';
import { authApi } from '@/api/auth';
import { queryClient } from '@/lib/query';
import { registerPushToken } from '@/lib/notifications';
import {
  clearSession,
  loadPersistedSession,
  saveSession,
  subscribeSession,
  updateSessionUser,
} from '@/lib/session';
import { useWorkspaceStore } from '@/store/workspace';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

interface AuthState {
  status: AuthStatus;
  hydrated: boolean;
  user: UserDTO | null;
  signIn: (input: LoginInput) => Promise<UserDTO>;
  signUp: (input: RegisterInput) => Promise<UserDTO>;
  signOut: () => Promise<void>;
  hydrate: () => Promise<void>;
  updateProfile: (input: {
    name?: string;
    phone?: string;
    avatarUrl?: string;
  }) => Promise<UserDTO>;
  refreshUser: () => Promise<UserDTO | null>;
  deleteAccount: () => Promise<void>;
  clearLocal: () => Promise<void>;
}

let initialized = false;

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'loading',
  hydrated: false,
  user: null,

  async signIn(input) {
    const session = await authApi.login(input);
    await saveSession(session);
    set({ status: 'signedIn', hydrated: true, user: session.user });
    await useWorkspaceStore.getState().load().catch(() => undefined);
    void registerPushToken();
    return session.user;
  },

  async signUp(input) {
    const session = await authApi.register(input);
    await saveSession(session);
    set({ status: 'signedIn', hydrated: true, user: session.user });
    await useWorkspaceStore.getState().load().catch(() => undefined);
    void registerPushToken();
    return session.user;
  },

  async signOut() {
    const session = await loadPersistedSession();
    if (session?.refreshToken) {
      await authApi.logout(session.refreshToken).catch(() => undefined);
    }
    await get().clearLocal();
  },

  async hydrate() {
    set({ status: 'loading' });
    const session = await loadPersistedSession();
    if (!session) {
      set({ status: 'signedOut', hydrated: true, user: null });
      return;
    }

    set({ status: 'signedIn', hydrated: true, user: session.user });
    try {
      const user = await authApi.me();
      updateSessionUser(user);
      set({ user });
    } catch {
      // A network failure keeps the cached identity. The workspace screen offers
      // a retry; a rejected refresh token clears the session through the client.
    }
    await useWorkspaceStore.getState().load().catch(() => undefined);
  },

  async updateProfile(input) {
    const user = await authApi.updateProfile(input);
    updateSessionUser(user);
    set({ user });
    return user;
  },

  async refreshUser() {
    try {
      const user = await authApi.me();
      updateSessionUser(user);
      set({ user });
      return user;
    } catch {
      return null;
    }
  },

  async deleteAccount() {
    await authApi.deleteAccount();
    await get().clearLocal();
  },

  async clearLocal() {
    await clearSession();
    useWorkspaceStore.getState().clear();
    queryClient.clear();
    set({ status: 'signedOut', hydrated: true, user: null });
  },
}));

export function initializeAuthStore(): Promise<void> {
  if (initialized) return useAuthStore.getState().hydrate();
  initialized = true;

  subscribeSession((session) => {
    if (!session) {
      if (useAuthStore.getState().status !== 'signedOut') {
        useWorkspaceStore.getState().clear();
        queryClient.clear();
        useAuthStore.setState({ status: 'signedOut', hydrated: true, user: null });
      }
      return;
    }
    useAuthStore.setState({ status: 'signedIn', hydrated: true, user: session.user });
  });

  return useAuthStore.getState().hydrate();
}
