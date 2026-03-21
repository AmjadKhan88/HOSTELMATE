import { useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LaunchScreen } from '@/components/launch-screen';
import { useAuthStore } from '@/store/auth';
import { usePreferencesStore } from '@/store/preferences';

export default function JoinLinkScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string }>();
  const status = useAuthStore((state) => state.status);
  const setPendingInvite = usePreferencesStore((state) => state.setPendingInvite);

  useEffect(() => {
    if (status === 'loading') return;
    const code = typeof params.code === 'string' ? params.code.trim().toUpperCase() : '';
    if (!code) {
      router.replace(status === 'signedIn' ? '/(tabs)' : '/(auth)/login');
      return;
    }
    void setPendingInvite(code);
    if (status === 'signedIn') {
      router.replace({ pathname: '/join-hostel', params: { code } });
    } else {
      router.replace('/(auth)/login');
    }
  }, [params.code, router, setPendingInvite, status]);

  return <LaunchScreen message="Opening your hostel invitation…" />;
}
