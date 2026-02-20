import 'react-native-gesture-handler';
import '../global.css';

import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { ToastHost } from '@/components/ui/misc';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { LaunchScreen } from '@/components/launch-screen';
import { queryClient } from '@/lib/query';
import { initializeAuthStore, useAuthStore } from '@/store/auth';
import { usePreferencesStore } from '@/store/preferences';
import { useWorkspaceStore } from '@/store/workspace';
import { addNotificationResponseListener, registerPushToken } from '@/lib/notifications';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

function RouteGuard({ ready }: { ready: boolean }) {
  const router = useRouter();
  const segments = useSegments();
  const status = useAuthStore((state) => state.status);
  const hydrated = useAuthStore((state) => state.hydrated);
  const groups = useWorkspaceStore((state) => state.groups);
  const workspaceLoaded = useWorkspaceStore((state) => state.loaded);
  const workspaceError = useWorkspaceStore((state) => state.error);
  const preferencesHydrated = usePreferencesStore((state) => state.hydrated);
  const onboarded = usePreferencesStore((state) => state.onboarded);

  useEffect(() => {
    if (!ready || !hydrated || !preferencesHydrated) return;
    const root = segments[0] ?? '';
    const inAuth = root === '(auth)';
    const inSetup = root === '(setup)';
    const inJoinLink = root === 'join' || root === 'join-hostel';

    if (status === 'signedOut') {
      if (!inAuth && !inJoinLink) {
        router.replace(onboarded ? '/(auth)/login' : '/(auth)/onboarding');
      }
      return;
    }

    if (status === 'signedIn') {
      if (!workspaceLoaded) {
        if (workspaceError) return;
        return;
      }
      if (groups.length === 0) {
        if (!inSetup && !inJoinLink) router.replace('/(setup)/workspace');
      } else if (inSetup || inAuth) {
        router.replace('/(tabs)');
      }
    }
  }, [
    ready,
    hydrated,
    preferencesHydrated,
    segments,
    status,
    groups.length,
    workspaceLoaded,
    workspaceError,
    onboarded,
    router,
  ]);

  return null;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const [minimumSplashElapsed, setMinimumSplashElapsed] = useState(false);
  const status = useAuthStore((state) => state.status);
  const authHydrated = useAuthStore((state) => state.hydrated);
  const preferencesHydrated = usePreferencesStore((state) => state.hydrated);
  const groupId = useWorkspaceStore((state) => state.currentGroupId);

  useEffect(() => {
    void initializeAuthStore();
    void usePreferencesStore.getState().initialize();
    const timer = setTimeout(() => setMinimumSplashElapsed(true), 450);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (status !== 'signedIn') return;
    void registerPushToken();
    const unsubscribe = addNotificationResponseListener((data) => {
      const notificationGroupId = data?.groupId;
      if (typeof notificationGroupId === 'string') {
        void useWorkspaceStore.getState().selectGroup(notificationGroupId);
      }
    });
    return unsubscribe;
  }, [status, groupId]);

  const ready =
    fontsLoaded && authHydrated && preferencesHydrated && minimumSplashElapsed;

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [ready]);

  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center bg-canvas">
        <LaunchScreen />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
          <RouteGuard ready={ready} />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: '#F7F5FF' },
              animation: Platform.OS === 'android' ? 'fade_from_bottom' : 'default',
            }}
          >
            <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
            <Stack.Screen name="add" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen
              name="add-contribution"
              options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="add-expense"
              options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="payment-request"
              options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="periods/new"
              options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="group-switcher"
              options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="scan"
              options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}
            />
          </Stack>
          <ToastHost />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <View className="flex-1 items-center justify-center bg-canvas px-6">
      <View className="w-full max-w-[420px] rounded-[28px] border border-line bg-white p-6">
        <View className="mb-4 h-14 w-14 items-center justify-center rounded-full bg-danger-soft">
          <AppText variant="heading" tone="danger">
            !
          </AppText>
        </View>
        <AppText variant="title">The app hit a snag</AppText>
        <AppText variant="body" tone="muted" className="mt-2">
          {error?.message || 'An unexpected error occurred while rendering HostelMate.'}
        </AppText>
        <Button title="Reload app" className="mt-6" onPress={retry} />
      </View>
    </View>
  );
}
