import { useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LaunchScreen } from '@/components/launch-screen';

/** Handles web invite links in the /join?code=... format. */
export default function JoinQueryLinkScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string }>();
  const code = typeof params.code === 'string' ? params.code.trim().toUpperCase() : '';

  useEffect(() => {
    if (!code) {
      router.replace('/(setup)/workspace');
      return;
    }
    router.replace({ pathname: '/join/[code]', params: { code } });
  }, [code, router]);

  return <LaunchScreen message="Opening your hostel invitation…" />;
}
