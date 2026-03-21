import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { InvitationPreviewDTO } from '@hostelmate/shared';
import { formatDate } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, Badge, InfoBanner, toast } from '@/components/ui/misc';
import { AppHeader, Screen } from '@/components/ui/layout';
import { invitationApi } from '@/api/groups';
import { getErrorMessage } from '@/lib/api';
import { queryClient, queryKeys } from '@/lib/query';
import { usePreferencesStore } from '@/store/preferences';
import { useWorkspaceStore } from '@/store/workspace';
import { palette } from '@/theme/palette';

const schema = z.object({
  code: z
    .string()
    .trim()
    .min(4, 'Enter the invite code')
    .max(32, 'That code is too long')
    .transform((value) => value.replace(/\s+/g, '').toUpperCase()),
});
type FormValues = z.infer<typeof schema>;

export default function JoinHostelScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string }>();
  const initialCode = typeof params.code === 'string' ? params.code : '';

  const [preview, setPreview] = useState<InvitationPreviewDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [joining, setJoining] = useState(false);
  const autoPreviewed = useRef(false);

  const clearPendingInvite = usePreferencesStore((state) => state.clearPendingInvite);
  const selectFromNewGroup = useWorkspaceStore((state) => state.selectFromNewGroup);
  const loadWorkspace = useWorkspaceStore((state) => state.load);
  const selectGroup = useWorkspaceStore((state) => state.selectGroup);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { code: initialCode.toUpperCase() },
  });

  const lookup = async (rawCode: string) => {
    const code = rawCode.replace(/\s+/g, '').toUpperCase();
    if (code.length < 4) return;
    setLoading(true);
    setError(null);
    setPreview(null);
    try {
      const result = await invitationApi.preview(code);
      setPreview(result);
      setValue('code', result.code);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!initialCode || autoPreviewed.current) return;
    autoPreviewed.current = true;
    setValue('code', initialCode.toUpperCase());
    void lookup(initialCode);
  }, [initialCode]);

  const search = handleSubmit(async (values) => {
    await lookup(values.code);
  });

  const join = async () => {
    if (!preview) return;
    setJoining(true);
    setError(null);
    try {
      if (preview.alreadyMember) {
        await loadWorkspace();
        await selectGroup(preview.group.id);
        await clearPendingInvite();
        router.replace('/(tabs)');
        return;
      }
      const result = await invitationApi.join(preview.code);
      await clearPendingInvite();
      await selectFromNewGroup(result.group.id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.groups });
      toast.success(`You joined ${result.group.name}.`);
      router.replace('/(tabs)');
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setJoining(false);
    }
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(setup)/workspace');
  };

  return (
    <Screen scroll keyboard contentContainerClassName="pb-10">
      <AppHeader
        title="Join a hostel"
        subtitle="Use your invite code or QR link"
        onBack={goBack}
        right={
          <Pressable
            onPress={() => router.push('/scan?context=join')}
            className="h-10 w-10 items-center justify-center rounded-full bg-primary-pale active:opacity-70"
          >
            <Ionicons name="qr-code-outline" size={20} color={palette.primary} />
          </Pressable>
        }
      />

      <View className="mt-3 px-5">
        <View className="rounded-[24px] bg-primary-pale/60 p-4">
          <View className="flex-row items-center gap-2">
            <Ionicons name="information-circle-outline" size={17} color={palette.primary} />
            <AppText variant="captionStrong" tone="primary">
              Invite-only membership
            </AppText>
          </View>
          <AppText variant="caption" tone="muted" className="mt-1.5 leading-[18px]">
            Ask your hostel owner or admin for an invite code. Codes expire and can be revoked at
            any time.
          </AppText>
        </View>

        <View className="mt-5 gap-4">
          {error ? (
            <InfoBanner tone="danger" icon="alert-circle-outline" title="Invite not found" message={error} />
          ) : null}

          <Controller
            control={control}
            name="code"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Invite code"
                placeholder="SUNRISE8"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={32}
                value={value}
                onChangeText={(text) => onChange(text.toUpperCase())}
                onBlur={onBlur}
                error={errors.code?.message}
                leftIcon={<Ionicons name="key-outline" size={18} color={palette.inkFaint} />}
                inputClassName="tracking-[2px] font-sans-bold"
              />
            )}
          />

          <Button
            title={loading ? 'Looking up…' : 'Find hostel'}
            variant="secondary"
            size="lg"
            loading={loading}
            onPress={() => void search()}
            leftIcon={loading ? undefined : <Ionicons name="search" size={18} color={palette.primaryDark} />}
          />

          <View className="flex-row items-center gap-3">
            <View className="h-px flex-1 bg-line" />
            <AppText variant="caption" tone="faint">
              or scan the QR code
            </AppText>
            <View className="h-px flex-1 bg-line" />
          </View>

          <Pressable
            onPress={() => router.push('/scan?context=join')}
            className="flex-row items-center gap-3 rounded-[20px] border border-line bg-white p-4 active:opacity-70"
          >
            <View className="h-11 w-11 items-center justify-center rounded-[15px] bg-ink">
              <Ionicons name="scan" size={21} color="#FFFFFF" />
            </View>
            <View className="flex-1">
              <AppText variant="bodyStrong">Scan an invite QR</AppText>
              <AppText variant="caption" tone="muted" className="mt-0.5">
                Point your camera at a HostelMate invite.
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={17} color={palette.inkFaint} />
          </Pressable>
        </View>

        {preview ? (
          <View className="mt-7 rounded-[28px] border border-line bg-white p-5">
            <View className="flex-row items-center gap-3">
              <Avatar name={preview.group.name} uri={preview.group.avatarUrl} size={54} rounded />
              <View className="flex-1">
                <AppText variant="heading" numberOfLines={1}>
                  {preview.group.name}
                </AppText>
                <View className="mt-1 flex-row items-center gap-2">
                  <AppText variant="caption" tone="muted">
                    {preview.group.memberCount} member{preview.group.memberCount === 1 ? '' : 's'}
                  </AppText>
                  <View className="h-1 w-1 rounded-full bg-ink-faint" />
                  <AppText variant="caption" tone="muted">
                    {preview.group.currency}
                  </AppText>
                </View>
              </View>
              <Badge label={preview.role === 'ADMIN' ? 'Admin invite' : 'Member'} tone="primary" />
            </View>

            <View className="mt-4 rounded-[18px] bg-canvas p-3.5">
              <View className="flex-row justify-between">
                <AppText variant="caption" tone="muted">
                  Invite code
                </AppText>
                <AppText variant="captionStrong" className="tracking-[1.5px]">
                  {preview.code}
                </AppText>
              </View>
              <View className="mt-2 flex-row justify-between">
                <AppText variant="caption" tone="muted">
                  Expires
                </AppText>
                <AppText variant="captionStrong">{formatDate(preview.expiresAt)}</AppText>
              </View>
            </View>

            {preview.alreadyMember ? (
              <InfoBanner
                className="mt-4"
                tone="success"
                icon="checkmark-circle-outline"
                message="You are already a member of this hostel."
              />
            ) : null}

            <Button
              title={preview.alreadyMember ? 'Open hostel' : 'Join hostel'}
              size="lg"
              className="mt-5"
              loading={joining}
              onPress={() => void join()}
              rightIcon={joining ? undefined : <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />}
            />
            <Pressable
              onPress={() => {
                setPreview(null);
                setError(null);
              }}
              className="mt-2 items-center py-2 active:opacity-60"
            >
              <AppText variant="captionStrong" tone="muted">
                Try another code
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
