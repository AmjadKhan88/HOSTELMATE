import { Redirect } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/layout';
import { LaunchScreen } from '@/components/launch-screen';
import { useAuthStore } from '@/store/auth';
import { usePreferencesStore } from '@/store/preferences';
import { useWorkspaceStore } from '@/store/workspace';
import { palette } from '@/theme/palette';

export default function IndexScreen() {
  const status = useAuthStore((state) => state.status);
  const authHydrated = useAuthStore((state) => state.hydrated);
  const preferencesHydrated = usePreferencesStore((state) => state.hydrated);
  const onboarded = usePreferencesStore((state) => state.onboarded);
  const groups = useWorkspaceStore((state) => state.groups);
  const loaded = useWorkspaceStore((state) => state.loaded);
  const error = useWorkspaceStore((state) => state.error);
  const load = useWorkspaceStore((state) => state.load);
  const signOut = useAuthStore((state) => state.signOut);

  if (!authHydrated || !preferencesHydrated || status === 'loading') {
    return <LaunchScreen />;
  }

  if (status === 'signedOut') {
    return <Redirect href={onboarded ? '/(auth)/login' : '/(auth)/onboarding'} />;
  }

  if (!loaded && !error) {
    return <LaunchScreen message="Syncing your hostel room…" />;
  }

  if (error) {
    return (
      <View className="flex-1 justify-center bg-canvas px-5">
        <View className="mb-7 items-center">
          <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-primary-pale">
            <Ionicons name="cloud-offline-outline" size={28} color={palette.primary} />
          </View>
          <AppText variant="title" align="center">
            We could not sync your hostels
          </AppText>
          <AppText variant="body" tone="muted" align="center" className="mt-2 max-w-[300px]">
            {error}
          </AppText>
        </View>
        <ErrorState message="Check your connection. Your session is still safe." onRetry={() => void load()} />
        <Pressable
          onPress={() => void signOut()}
          className="mt-5 items-center py-3 active:opacity-60"
        >
          <AppText variant="captionStrong" tone="muted">
            Sign out instead
          </AppText>
        </Pressable>
      </View>
    );
  }

  if (groups.length === 0) {
    return <Redirect href="/(setup)/workspace" />;
  }

  return <Redirect href="/(tabs)" />;
}
