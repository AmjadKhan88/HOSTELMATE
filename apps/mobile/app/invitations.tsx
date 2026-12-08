import { useMemo, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import QRCode from 'react-native-qrcode-svg';
import {
  formatDateShort,
  type CreateInvitationInput,
  type InvitationDTO,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button, IconButton } from '@/components/ui/button';
import { Badge, Card, ConfirmSheet, InfoBanner, Sheet, toast } from '@/components/ui/misc';
import {
  AppHeader,
  EmptyState,
  refreshControlProps,
  Screen,
  ScreenSkeleton,
} from '@/components/ui/layout';
import { invitationApi } from '@/api/groups';
import { getErrorMessage } from '@/lib/api';
import { invalidateGroupData } from '@/lib/query';
import { useInvitations } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

function invitationStatus(status: InvitationDTO['status']) {
  if (status === 'ACTIVE') return { label: 'Active', tone: 'success' as const };
  if (status === 'EXHAUSTED') return { label: 'Fully used', tone: 'warning' as const };
  if (status === 'EXPIRED') return { label: 'Expired', tone: 'neutral' as const };
  return { label: 'Revoked', tone: 'danger' as const };
}

function inviteDeepLink(code: string): string {
  return `https://hostelmate-chi.vercel.app/join?code=${encodeURIComponent(code)}`;
}

export default function InvitationsScreen() {
  const router = useRouter();
  const { groupId, group, can, isOwner } = useActiveGroup();
  const query = useInvitations();
  const invitations = query.data ?? [];

  const [createOpen, setCreateOpen] = useState(false);
  const [created, setCreated] = useState<InvitationDTO | null>(null);
  const [qrInvite, setQrInvite] = useState<InvitationDTO | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<InvitationDTO | null>(null);
  const [role, setRole] = useState<'MEMBER' | 'ADMIN'>('MEMBER');
  const [expiresInDays, setExpiresInDays] = useState(14);
  const [maxUses, setMaxUses] = useState(6);
  const [formError, setFormError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const sorted = useMemo(
    () =>
      [...invitations].sort((a, b) => {
        if (a.status === 'ACTIVE' && b.status !== 'ACTIVE') return -1;
        if (b.status === 'ACTIVE' && a.status !== 'ACTIVE') return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }),
    [invitations],
  );

  const activeCount = invitations.filter((invite) => invite.status === 'ACTIVE').length;

  const createMutation = useMutation({
    mutationFn: (input: CreateInvitationInput) => invitationApi.create(groupId, input),
    onSuccess: async (invite) => {
      await invalidateGroupData(groupId);
      setCreateOpen(false);
      setCreated(invite);
      setQrInvite(invite);
      toast.success('Invite created. Share the code or QR.');
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  });

  const revokeMutation = useMutation({
    mutationFn: (invite: InvitationDTO) => invitationApi.revoke(groupId, invite.id),
    onSuccess: async () => {
      await invalidateGroupData(groupId);
      setRevokeTarget(null);
      setQrInvite(null);
      toast.success('Invitation revoked.');
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const refresh = async () => {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const copy = async (value: string, label: string) => {
    await Clipboard.setStringAsync(value);
    toast.success(`${label} copied.`);
  };

  const shareInvite = async (invite: InvitationDTO) => {
    try {
      await Share.share({
        message: `Join ${group?.name ?? 'our hostel'} on HostelMate.\n\nInvite code: ${invite.code}\nOpen: ${invite.shareUrl}\n\nThis invite expires ${formatDateShort(invite.expiresAt)}.`,
      });
    } catch {
      toast.error('Sharing is not available on this device.');
    }
  };

  const submitCreate = () => {
    setFormError(null);
    createMutation.mutate({ role, expiresInDays, maxUses });
  };

  const openCreate = () => {
    setRole('MEMBER');
    setExpiresInDays(14);
    setMaxUses(6);
    setFormError(null);
    setCreateOpen(true);
  };

  return (
    <Screen
      scroll
      edges={['top']}
      contentContainerClassName="px-5 pb-10"
      refreshControl={refreshControlProps(refreshing, () => void refresh())}
    >
      <AppHeader
        title="Invites & QR"
        subtitle={`${activeCount} active invite${activeCount === 1 ? '' : 's'}`}
        right={
          <View className="flex-row gap-2">
            <IconButton
              name="scan-outline"
              variant="white"
              className="border border-line"
              onPress={() => router.push('/scan')}
            />
            <IconButton name="add" variant="primary" onPress={openCreate} />
          </View>
        }
      />

      <View className="mt-2 rounded-[24px] border border-line/70 bg-white p-4">
        <View className="flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-[15px] bg-primary-pale">
            <Ionicons name="people-outline" size={21} color={palette.primary} />
          </View>
          <View className="flex-1">
            <AppText variant="bodyStrong">Bring flatmates in</AppText>
            <AppText variant="caption" tone="muted" className="mt-0.5">
              Each invite is private to {group?.name ?? 'this hostel'} and expires automatically.
            </AppText>
          </View>
        </View>
        <View className="mt-3 flex-row items-center gap-2 border-t border-line/80 pt-3">
          <Ionicons name="shield-checkmark-outline" size={13} color={palette.success} />
          <AppText variant="caption" tone="muted" className="flex-1 text-[10px]">
            Approved members can see the hostel wallet immediately. You can revoke any invite at any
            time.
          </AppText>
        </View>
      </View>

      {query.isLoading ? (
        <ScreenSkeleton rows={3} />
      ) : (
        <View className="mt-4 gap-2.5">
          {sorted.map((invite) => {
            const meta = invitationStatus(invite.status);
            const active = invite.status === 'ACTIVE';
            return (
              <View key={invite.id} className="rounded-[22px] border border-line/70 bg-white p-4">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <Badge label={meta.label} tone={meta.tone} className="px-2 py-0.5" />
                    <Badge
                      label={invite.role === 'ADMIN' ? 'Admin invite' : 'Member invite'}
                      tone={invite.role === 'ADMIN' ? 'primary' : 'neutral'}
                      className="px-2 py-0.5"
                    />
                  </View>
                  <AppText variant="caption" tone="faint" className="text-[10px]">
                    Expires {formatDateShort(invite.expiresAt)}
                  </AppText>
                </View>

                <Pressable
                  onPress={() => setQrInvite(invite)}
                  className="mt-3 flex-row items-center justify-between rounded-[16px] border border-dashed border-primary/25 bg-primary-wash px-4 py-3 active:opacity-70"
                >
                  <View>
                    <AppText
                      variant="caption"
                      tone="muted"
                      className="text-[9px] uppercase tracking-[0.8px]"
                    >
                      Invite code
                    </AppText>
                    <AppText variant="heading" tone="primary" className="mt-0.5 tracking-[2px]">
                      {invite.code}
                    </AppText>
                  </View>
                  <View className="h-9 w-9 items-center justify-center rounded-full bg-white">
                    <Ionicons name="qr-code-outline" size={19} color={palette.primary} />
                  </View>
                </Pressable>

                <View className="mt-3 flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <Ionicons name="person-add-outline" size={12} color={palette.inkFaint} />
                    <AppText variant="caption" tone="faint" className="text-[10px]">
                      {invite.uses} of {invite.maxUses} used · by{' '}
                      {invite.createdBy?.name ?? 'admin'}
                    </AppText>
                  </View>
                  <View className="flex-row items-center gap-3">
                    <Pressable
                      onPress={() => void copy(invite.code, 'Invite code')}
                      className="active:opacity-60"
                    >
                      <Ionicons name="copy-outline" size={17} color={palette.primary} />
                    </Pressable>
                    <Pressable
                      onPress={() => void shareInvite(invite)}
                      className="active:opacity-60"
                    >
                      <Ionicons name="share-outline" size={17} color={palette.primary} />
                    </Pressable>
                    {active && can('inviteMembers') ? (
                      <Pressable
                        onPress={() => setRevokeTarget(invite)}
                        className="active:opacity-60"
                      >
                        <Ionicons name="trash-outline" size={16} color={palette.danger} />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}

          {!sorted.length ? (
            <EmptyState
              icon="link-outline"
              title="No invitations yet"
              message="Create an invite code, link or QR and share it with a flatmate."
              actionLabel={can('inviteMembers') ? 'Create an invite' : undefined}
              onAction={can('inviteMembers') ? openCreate : undefined}
            />
          ) : null}
        </View>
      )}

      <InfoBanner
        className="mt-4"
        tone="primary"
        icon="information-circle-outline"
        title="How joining works"
        message="New members scan the QR or open the invite link, sign in, and confirm the hostel. They join instantly if the code is active."
      />

      <Button
        title="Create invitation"
        className="mt-5"
        leftIcon={<Ionicons name="person-add-outline" size={18} color="#FFFFFF" />}
        onPress={openCreate}
      />

      <Sheet
        visible={createOpen}
        onClose={() => {
          if (!createMutation.isPending) setCreateOpen(false);
        }}
        title="Create an invite"
        subtitle="Choose who can join and how long the invitation lasts."
        scroll
      >
        <View>
          {formError ? (
            <InfoBanner
              tone="danger"
              icon="alert-circle-outline"
              title="Invite not created"
              message={formError}
              className="mb-4"
            />
          ) : null}

          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Invite role
          </AppText>
          <View className="flex-row gap-2">
            {(
              [
                {
                  value: 'MEMBER',
                  label: 'Member',
                  description: 'Can submit payments and view records',
                },
                ...(isOwner
                  ? [
                      {
                        value: 'ADMIN',
                        label: 'Admin',
                        description: 'Can manage the hostel wallet',
                      },
                    ]
                  : []),
              ] as Array<{ value: 'MEMBER' | 'ADMIN'; label: string; description: string }>
            ).map((option) => {
              const active = role === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setRole(option.value)}
                  className={cn(
                    'flex-1 rounded-[16px] border p-3 active:opacity-70',
                    active ? 'border-primary bg-primary-pale' : 'border-line bg-white',
                  )}
                >
                  <AppText variant="captionStrong" tone={active ? 'primary' : 'default'}>
                    {option.label}
                  </AppText>
                  <AppText
                    variant="caption"
                    tone={mutedTone(active)}
                    className="mt-1 text-[10px] leading-[14px]"
                  >
                    {option.description}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {!isOwner ? (
            <AppText variant="caption" tone="faint" className="mt-2 text-[10px]">
              Only the owner can create admin invitations.
            </AppText>
          ) : null}

          <AppText variant="captionStrong" tone="muted" className="mb-2 mt-5">
            Expires after
          </AppText>
          <View className="flex-row gap-2">
            {[1, 7, 14, 30].map((days) => {
              const active = expiresInDays === days;
              return (
                <Pressable
                  key={days}
                  onPress={() => setExpiresInDays(days)}
                  className={cn(
                    'flex-1 items-center rounded-full border py-2 active:opacity-70',
                    active ? 'border-primary bg-primary-pale' : 'border-line bg-white',
                  )}
                >
                  <AppText
                    variant="captionStrong"
                    tone={active ? 'primary' : 'muted'}
                    className="text-[11px]"
                  >
                    {days === 1 ? '1 day' : `${days} days`}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <AppText variant="captionStrong" tone="muted" className="mb-2 mt-5">
            Maximum uses
          </AppText>
          <View className="flex-row gap-2">
            {[1, 5, 10, 20].map((uses) => {
              const active = maxUses === uses;
              return (
                <Pressable
                  key={uses}
                  onPress={() => setMaxUses(uses)}
                  className={cn(
                    'flex-1 items-center rounded-full border py-2 active:opacity-70',
                    active ? 'border-primary bg-primary-pale' : 'border-line bg-white',
                  )}
                >
                  <AppText
                    variant="captionStrong"
                    tone={active ? 'primary' : 'muted'}
                    className="text-[11px]"
                  >
                    {uses}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View className="mt-5 rounded-[18px] bg-canvas p-4">
            <AppText variant="caption" tone="muted" className="leading-[18px]">
              You are inviting someone as {role === 'ADMIN' ? 'an admin' : 'a member'}. The invite
              expires in {expiresInDays} day{expiresInDays === 1 ? '' : 's'} and can be used{' '}
              {maxUses} time{maxUses === 1 ? '' : 's'}.
            </AppText>
          </View>

          <Button
            title="Create invite"
            className="mt-5"
            loading={createMutation.isPending}
            onPress={submitCreate}
          />
        </View>
      </Sheet>

      <Sheet
        visible={Boolean(qrInvite)}
        onClose={() => {
          setQrInvite(null);
          setCreated(null);
        }}
        title="Invite QR code"
        subtitle={
          qrInvite
            ? `${qrInvite.role === 'ADMIN' ? 'Admin' : 'Member'} invite · ${qrInvite.code}`
            : undefined
        }
      >
        {qrInvite ? (
          <View className="items-center">
            <View className="rounded-[24px] bg-white p-5" style={{ elevation: 3 }}>
              <QRCode
                value={inviteDeepLink(qrInvite.code)}
                size={190}
                color={palette.ink}
                backgroundColor="#FFFFFF"
              />
            </View>
            <AppText variant="caption" tone="faint" align="center" className="mt-3 max-w-[260px]">
              Scan with the HostelMate camera inside the app, or share the code below.
            </AppText>
            <Pressable
              onPress={() => void copy(qrInvite.code, 'Invite code')}
              className="mt-4 flex-row items-center gap-2 rounded-full bg-primary-pale px-5 py-2.5 active:opacity-70"
            >
              <AppText variant="title" tone="primary" className="text-[20px] tracking-[3px]">
                {qrInvite.code}
              </AppText>
              <Ionicons name="copy-outline" size={16} color={palette.primary} />
            </Pressable>
            <View className="mt-5 w-full flex-row gap-2.5">
              <Button
                title="Copy link"
                variant="secondary"
                size="sm"
                className="flex-1"
                onPress={() => void copy(qrInvite.shareUrl, 'Invite link')}
              />
              <Button
                title="Share invite"
                size="sm"
                className="flex-1"
                onPress={() => void shareInvite(qrInvite)}
              />
            </View>
            <AppText variant="caption" tone="faint" align="center" className="mt-3 text-[10px]">
              {qrInvite.uses} of {qrInvite.maxUses} uses · expires{' '}
              {formatDateShort(qrInvite.expiresAt)}
            </AppText>
            {created ? (
              <Button
                title="Done"
                variant="ghost"
                size="sm"
                className="mt-4 w-full"
                onPress={() => {
                  setQrInvite(null);
                  setCreated(null);
                }}
              />
            ) : null}
          </View>
        ) : null}
      </Sheet>

      <ConfirmSheet
        visible={Boolean(revokeTarget)}
        onClose={() => {
          if (!revokeMutation.isPending) setRevokeTarget(null);
        }}
        onConfirm={() => {
          if (revokeTarget) revokeMutation.mutate(revokeTarget);
        }}
        title="Revoke this invite?"
        message="Anyone with this code will no longer be able to join the hostel. Existing members are not affected."
        confirmLabel="Revoke invite"
        loading={revokeMutation.isPending}
        tone="danger"
      />

      <Card className="mt-4 flex-row items-center gap-2.5 bg-lilac/50">
        <Ionicons name="lock-closed-outline" size={15} color={palette.primary} />
        <AppText variant="caption" tone="muted" className="flex-1 text-[10px] leading-[15px]">
          Invite links only open this hostel. They never expose wallet balances or member data to
          people outside your group.
        </AppText>
      </Card>
    </Screen>
  );
}

function mutedTone(active: boolean): 'muted' | 'primary' {
  return active ? 'primary' : 'muted';
}
