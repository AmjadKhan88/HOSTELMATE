import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { AuthSessionDTO, UserDTO } from '@hostelmate/shared';

const STORAGE_KEY = 'hostelmate.session.v1';

type SessionListener = (session: AuthSessionDTO | null) => void;

let currentSession: AuthSessionDTO | null = null;
let loaded = false;
const listeners = new Set<SessionListener>();

function notify(): void {
  for (const listener of listeners) listener(currentSession);
}

async function readRaw(): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(STORAGE_KEY);
  }
  return SecureStore.getItemAsync(STORAGE_KEY);
}

async function writeRaw(value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(STORAGE_KEY, value, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
}

async function removeRaw(): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(STORAGE_KEY);
}

export function getSession(): AuthSessionDTO | null {
  return currentSession;
}

export function getAccessToken(): string | null {
  return currentSession?.accessToken ?? null;
}

export function getRefreshToken(): string | null {
  return currentSession?.refreshToken ?? null;
}

export async function loadPersistedSession(): Promise<AuthSessionDTO | null> {
  if (loaded) return currentSession;
  loaded = true;
  try {
    const raw = await readRaw();
    if (!raw) {
      notify();
      return null;
    }
    const parsed = JSON.parse(raw) as AuthSessionDTO;
    if (!parsed.accessToken || !parsed.refreshToken || !parsed.user) {
      await removeRaw();
      notify();
      return null;
    }
    currentSession = parsed;
    notify();
    return parsed;
  } catch {
    await removeRaw().catch(() => undefined);
    currentSession = null;
    notify();
    return null;
  }
}

export async function saveSession(session: AuthSessionDTO): Promise<void> {
  currentSession = session;
  loaded = true;
  await writeRaw(JSON.stringify(session)).catch(() => undefined);
  notify();
}

export function updateSessionUser(user: UserDTO): void {
  if (!currentSession) return;
  currentSession = { ...currentSession, user };
  void writeRaw(JSON.stringify(currentSession)).catch(() => undefined);
  notify();
}

export async function clearSession(): Promise<void> {
  currentSession = null;
  loaded = true;
  await removeRaw().catch(() => undefined);
  notify();
}

export function subscribeSession(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
