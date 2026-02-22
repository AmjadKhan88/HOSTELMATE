import Constants from 'expo-constants';
import { Platform } from 'react-native';

function inferOrigin(): string {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as unknown as { expoGoConfig?: { debuggerHost?: string } }).expoGoConfig
      ?.debuggerHost;
  const host = hostUri?.split(':')[0];
  if (host && host !== 'localhost' && host !== '127.0.0.1') {
    return `http://${host}:4000`;
  }
  if (Platform.OS === 'android') return 'http://10.0.2.2:4000';
  return 'http://localhost:4000';
}

const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

export const API_ORIGIN = configured || inferOrigin();
export const API_URL = `${API_ORIGIN}/api`;

export const APP_LINK_SCHEME = 'hostelmate';
