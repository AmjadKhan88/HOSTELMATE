import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { postData } from '@/lib/api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'HostelMate',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
    lightColor: '#6C4EF6',
  });
}

export async function registerPushToken(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null;

  try {
    await ensureNotificationChannel();
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    if (status !== 'granted') return null;

    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas
        ?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      // Expo Go and unlinked development builds do not have a push project id.
      return null;
    }

    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    await postData('/users/push-token', {
      token: token.data,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      deviceId: Device.osBuildId ?? Device.modelId ?? undefined,
    }).catch(() => undefined);
    return token.data;
  } catch {
    return null;
  }
}

export function addNotificationResponseListener(
  handler: (data: Record<string, unknown> | null) => void,
): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as Record<string, unknown>;
    handler(data ?? null);
  });
  return () => subscription.remove();
}
