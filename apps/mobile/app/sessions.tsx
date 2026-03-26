import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { formatDateTime, formatRelativeTime, type SessionDTO } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Badge, Card, ConfirmSheet, InfoBanner, toast } from '@/components/ui/misc';
import {
  AppHeader,
  EmptyState,
  ErrorState,
  Screen,
  ScreenSkeleton,
  refreshControlProps,
} from '@/components/ui/layout';
import { authApi } from '@/api/auth';
import { getErrorMessage } from '@/lib/api';
import { invalidateMe } from '@/lib/query';
import { useSessions } from '@/hooks/queries';
import { useAuthStore } from '@/store/auth';
import { palette } from '@/theme/palette';

function deviceIcon(platform?: string): React.ComponentProps<typeof Ionicons>['name'] {
  const normalized = (platform ?? '').toLowerCase();
  if (normalized.includes('ios')) return 'phone-portrait-outline';
  if (normalized.includes('android')) return 'phone-portrait-outline';
  if (normalized.includes('web')) return 'globe-outline';
  return 'hardware-chip-outline';
}

export default function SessionsScreen() {
  const router = useRouter();
  const sessions = useSessions();
  const clearLocal = useAuthStore((state) => state.clearLocal);
  const [selected, setSelected] = useState<SessionDTO | null>(null);
  const [allOpen, setAllOpen] = useState(false);

  const revokeMutation = useMutation({
    mutationFn: (session: SessionDTO) => authApi.revokeSession(session.id),
    onSuccess: async () => {
      setSelected(null);
      await invalidateMe();
      await sessions.refetch();
      toast.success('Device signed out.');
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const revokeAllMutation = useMutation({
    mutationFn: authApi.revokeAllSessions,
    onSuccess: async () => {
      setAllOpen(false);
      await clearLocal();
      toast.success('Every device was signed out.');
      router.replace('/(auth)/login');
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  if (sessions.isLoading) {
    return (
      <Screen edges={['top']} contentContainerClassName="px-5">
        <AppHeader title="Active devices" subtitle="Where your account is signed in" />
        <ScreenSkeleton rows={5} />
      </Screen>
    );
  }

  if (sessions.isError) {
    return (
      <Screen edges={['top']} contentContainerClassName="px-5">
        <AppHeader title="Active devices" subtitle="Where your account is signed in" />
        <ErrorState
          title="Could not load devices"
          message={getErrorMessage(sessions.error)}
          onRetry={() => void sessions.refetch()}
        />
      </Screen>
    );
  }

  const items = sessions.data ?? [];
  const otherSessions = items.filter((session) => !session.current);

  return (
    <Screen
      scroll
      edges={['top']}
      contentContainerClassName="px-5 pb-10"
      refreshControl={refreshControlProps(sessions.isRefetching, () => void sessions.refetch())}
    >
      <AppHeader title="Active devices" subtitle="Where your account is signed in" />

      <View className="mt-4 rounded-[24px] bg-ink p-5">
        <View className="flex-row items-center justify-between">
          <View className="flex-1">
            <AppText variant="caption" tone="inherit" className="text-[10px] uppercase tracking-[0.8px] text-white/55">
              Signed-in devices
            </AppText>
            <AppText variant="display" tone="inherit" className="mt-1 text-[32px] text-white">
              {items.length}
            </AppText>
            <AppText variant="caption" tone="inherit" className="mt-0.5 text-white/65">
              {items.length === 1
                ? 'Only this device has access'
                : `${items.length - 1} other ${items.length === 2 ? 'device has' : 'devices have'} access`}
            </AppText>
          </View>
          <View className="h-14 w-14 items-center justify-center rounded-[20px] bg-white/10">
            <Ionicons name="shield-checkmark-outline" size={26} color="#FFFFFF" />
          </View>
        </View>
      </View>

      <View className="mt-6 flex-row items-center justify-between">
        <AppText variant="heading">Your sessions</AppText>
        {otherSessions.length > 0 ? (
          <Pressable
            onPress={() => setAllOpen(true)}
            className="rounded-full bg-danger-soft/60 px-3 py-1.5 active:opacity-70"
          >
            <AppText variant="captionStrong" tone="danger" className="text-[10px]">
              Sign out all
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {items.length === 0 ? (
        <EmptyState
          className="mt-8"
          icon="phone-portrait-outline"
          title="No active sessions"
          message="Any devices signed into your account will appear here."
        />
      ) : (
        <View className="mt-3 gap-3">
          {items.map((session) => (
            <Card key={session.id} className="px-4 py-4">
              <View className="flex-row items-start gap-3">
                <View
                  className={
                    session.current
                      ? 'h-11 w-11 items-center justify-center rounded-[15px] bg-primary-pale'
                      : 'h-11 w-11 items-center justify-center rounded-[15px] bg-lilac'
                  }
                >
                  <Ionicons
                    name={deviceIcon(session.platform)}
                    size={21}
                    color={session.current ? palette.primary : palette.inkMuted}
                  />
                </View>
                <View className="flex-1">
                  <View className="flex-row items-center gap-2">
                    <AppText variant="bodyStrong" numberOfLines={1} className="flex-shrink">
                      {session.deviceName || 'Unknown device'}
                    </AppText>
                    {session.current ? <Badge label="This device" tone="success" /> : null}
                  </View>
                  <AppText variant="caption" tone="muted" className="mt-0.5">
                    {session.platform || 'Unknown platform'}
                    {session.ip ? ` · ${session.ip}` : ''}
                  </AppText>
                  <AppText variant="caption" tone="faint" className="mt-1.5 text-[10px]">
                    Active {formatRelativeTime(session.lastUsedAt ?? session.createdAt)}
                  </AppText>
                  <AppText variant="caption" tone="faint" className="mt-0.5 text-[10px]">
                    Signed in {formatDateTime(session.createdAt)}
                  </AppText>
                </View>
                {!session.current ? (
                  <Pressable
                    onPress={() => setSelected(session)}
                    hitSlop={8}
                    className="rounded-full border border-danger/20 bg-danger-soft/40 px-3 py-1.5 active:opacity-60"
                  >
                    <AppText variant="captionStrong" tone="danger" className="text-[10px]">
                      Sign out
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            </Card>
          ))}
        </View>
      )}

      <View className="mt-5">
        <InfoBanner
          tone="primary"
          icon="lock-closed-outline"
          title="Keep your account safe"
          message="Sign out any device you no longer use. Changing your password also revokes every other session."
        />
      </View>

      <View className="mt-5">
        <Button
          title="Change password"
          variant="secondary"
          leftIcon={<Ionicons name="key-outline" size={17} color={palette.primary} />}
          onPress={() => router.push('/change-password')}
        />
      </View>

      <ConfirmSheet
        visible={Boolean(selected)}
        onClose={() => {
          if (!revokeMutation.isPending) setSelected(null);
        }}
        onConfirm={() => {
          if (selected) revokeMutation.mutate(selected);
        }}
        title="Sign out this device?"
        message={`${selected?.deviceName ?? 'This device'} will need to sign in again with your password.`}
        confirmLabel="Sign out device"
        loading={revokeMutation.isPending}
      />

      <ConfirmSheet
        visible={allOpen}
        onClose={() => {
          if (!revokeAllMutation.isPending) setAllOpen(false);
        }}
        onConfirm={() => revokeAllMutation.mutate()}
        title="Sign out everywhere?"
        message="Every device, including this one, will be signed out. You will need your password to sign back in."
        confirmLabel="Sign out everything"
        loading={revokeAllMutation.isPending}
      />
    </Screen>
  );
}
