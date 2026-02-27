import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const ONBOARDED_KEY = 'hostelmate.onboarded.v1';
const PENDING_INVITE_KEY = 'hostelmate.pendingInvite.v1';

interface PreferencesState {
  hydrated: boolean;
  onboarded: boolean;
  pendingInviteCode: string | null;
  initialize: () => Promise<void>;
  markOnboarded: () => Promise<void>;
  setPendingInvite: (code: string) => Promise<void>;
  clearPendingInvite: () => Promise<void>;
}

export const usePreferencesStore = create<PreferencesState>((set) => ({
  hydrated: false,
  onboarded: false,
  pendingInviteCode: null,

  async initialize() {
    const [onboarded, pendingInviteCode] = await Promise.all([
      AsyncStorage.getItem(ONBOARDED_KEY).catch(() => null),
      AsyncStorage.getItem(PENDING_INVITE_KEY).catch(() => null),
    ]);
    set({
      hydrated: true,
      onboarded: onboarded === 'true',
      pendingInviteCode,
    });
  },

  async markOnboarded() {
    set({ onboarded: true });
    await AsyncStorage.setItem(ONBOARDED_KEY, 'true').catch(() => undefined);
  },

  async setPendingInvite(code) {
    const normalized = code.trim().toUpperCase();
    set({ pendingInviteCode: normalized });
    await AsyncStorage.setItem(PENDING_INVITE_KEY, normalized).catch(() => undefined);
  },

  async clearPendingInvite() {
    set({ pendingInviteCode: null });
    await AsyncStorage.removeItem(PENDING_INVITE_KEY).catch(() => undefined);
  },
}));
