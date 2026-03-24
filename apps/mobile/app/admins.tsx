import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import {
  formatDateShort,
  formatRelativeTime,
  type AdminAppointmentType,
  type AdminTransferDTO,
  type MemberDTO,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateField } from '@/components/ui/pickers';
import {
  Avatar,
  Badge,
  Card,
  InfoBanner,
  Sheet,
  toast,
} from '@/components/ui/misc';
import {
  AppHeader,
  EmptyState,
  ErrorState,
  Screen,
  ScreenSkeleton,
  refreshControlProps,
} from '@/components/ui/layout';
import { adminApi } from '@/api/admin';
import { getErrorMessage } from '@/lib/api';
import { invalidateGroupData } from '@/lib/query';
import { useAdmins, useMembers } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { useWorkspaceStore } from '@/store/workspace';
import { palette } from '@/theme/palette';

function defaultExpiryIso() {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return date.toISOString();
}

function transferVisual(type: AdminTransferDTO['type']): {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  tone: 'success' | 'danger' | 'primary';
} {
  if (type === 'APPOINTMENT') return { icon: 'shield-checkmark-outline', label: 'Admin appointed', tone: 'success' };
  if (type === 'REVOCATION') return { icon: 'shield-outline', label: 'Admin revoked', tone: 'danger' };
  return { icon: 'swap-horizontal-outline', label: 'Ownership transferred', tone: 'primary' };
}

export default function AdminsScreen() {
  const router = useRouter();
  const { groupId, isOwner, can, role } = useActiveGroup();
  const overview = useAdmins();
  const membersQuery = useMembers();
  const [appointOpen, setAppointOpen] = useState(false);
  const [appointMember, setAppointMember] = useState<MemberDTO | null>(null);
  const [appointmentType, setAppointmentType] = useState<AdminAppointmentType>('TEMPORARY');
  const [expiry, setExpiry] = useState<string | null>(defaultExpiryIso());
  const [appointReason, setAppointReason] = useState('');
  const [appointError, setAppointError] = useState<string | null>(null);

  const [revokeTarget, setRevokeTarget] = useState<MemberDTO | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const [transferTarget, setTransferTarget] = useState<MemberDTO | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferConfirm, setTransferConfirm] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);

  const canView = can('appointTemporaryAdmin');
  const members = membersQuery.data ?? [];
  const owner = overview.data?.owner;
  const admins = overview.data?.admins ?? [];
  const history = overview.data?.history ?? [];

  const candidates = useMemo(
    () =>
      members.filter(
        (member) => member.status === 'ACTIVE' && member.effectiveRole === 'MEMBER',
      ),
    [members],
  );
  const transferCandidates = useMemo(
    () => members.filter((member) => member.status === 'ACTIVE' && member.effectiveRole !== 'OWNER'),
    [members],
  );

  const appointMutation = useMutation({
    mutationFn: async () => {
      if (!appointMember) throw new Error('Choose a member to promote.');
      return adminApi.appoint(groupId, {
        memberId: appointMember.userId,
        appointmentType,
        ...(appointmentType === 'TEMPORARY'
          ? { expiresAt: expiry ?? defaultExpiryIso() }
          : {}),
        reason: appointReason.trim(),
      });
    },
    onSuccess: async () => {
      setAppointOpen(false);
      setAppointMember(null);
      setAppointReason('');
      setAppointError(null);
      await invalidateGroupData(groupId);
      await overview.refetch();
      toast.success('Admin access granted.');
    },
    onError: (error) => setAppointError(getErrorMessage(error)),
  });

  const revokeMutation = useMutation({
    mutationFn: async () => {
      if (!revokeTarget) throw new Error('Choose an admin to revoke.');
      return adminApi.revoke(groupId, {
        memberId: revokeTarget.userId,
        reason: revokeReason.trim(),
      });
    },
    onSuccess: async () => {
      setRevokeTarget(null);
      setRevokeReason('');
      setRevokeError(null);
      await invalidateGroupData(groupId);
      await overview.refetch();
      toast.success('Admin access revoked.');
    },
    onError: (error) => setRevokeError(getErrorMessage(error)),
  });

  const transferMutation = useMutation({
    mutationFn: async () => {
      if (!transferTarget) throw new Error('Choose the next hostel owner.');
      return adminApi.transferOwnership(groupId, {
        memberId: transferTarget.userId,
        confirmText: transferConfirm.trim(),
        reason: transferReason.trim(),
      });
    },
    onSuccess: async () => {
      setTransferOpen(false);
      setTransferTarget(null);
      setTransferConfirm('');
      setTransferReason('');
      setTransferError(null);
      await invalidateGroupData(groupId);
      await useWorkspaceStore.getState().load();
      toast.success('Ownership transferred. You are now an admin.');
      router.replace('/(tabs)/settings');
    },
    onError: (error) => setTransferError(getErrorMessage(error)),
  });

  const openAppoint = () => {
    setAppointMember(null);
    setAppointmentType(isOwner ? 'TEMPORARY' : 'TEMPORARY');
    setExpiry(defaultExpiryIso());
    setAppointReason('');
    setAppointError(null);
    setAppointOpen(true);
  };

  const openRevoke = (member: MemberDTO) => {
    setRevokeTarget(member);
    setRevokeReason('');
    setRevokeError(null);
  };

  const openTransfer = () => {
    setTransferTarget(null);
    setTransferConfirm('');
    setTransferReason('');
    setTransferError(null);
    setTransferOpen(true);
  };

  if (!canView) {
    return (
      <Screen edges={['top']} contentContainerClassName="px-5">
        <AppHeader title="Admin access" subtitle="Manage hostel leadership" />
        <EmptyState
          className="mt-16"
          icon="shield-outline"
          title="Admins only"
          message="Only hostel owners and admins can manage admin access."
        />
      </Screen>
    );
  }

  if (overview.isLoading) {
    return (
      <Screen edges={['top']} contentContainerClassName="px-5">
        <AppHeader title="Admin access" subtitle="Manage hostel leadership" />
        <ScreenSkeleton rows={6} />
      </Screen>
    );
  }

  if (overview.isError || !owner) {
    return (
      <Screen edges={['top']} contentContainerClassName="px-5">
        <AppHeader title="Admin access" subtitle="Manage hostel leadership" />
        <ErrorState
          title="Could not load admin access"
          message={overview.error ? getErrorMessage(overview.error) : 'The owner could not be loaded.'}
          onRetry={() => void overview.refetch()}
        />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      edges={['top']}
      contentContainerClassName="px-5 pb-12"
      refreshControl={refreshControlProps(
        overview.isRefetching || membersQuery.isRefetching,
        () => void Promise.all([overview.refetch(), membersQuery.refetch()]),
      )}
    >
      <AppHeader
        title="Admin access"
        subtitle="Manage hostel leadership"
        right={
          can('appointTemporaryAdmin') ? (
            <Pressable
              onPress={openAppoint}
              className="rounded-full bg-primary-pale px-3 py-2 active:opacity-60"
            >
              <AppText variant="captionStrong" tone="primary" className="text-[10px]">
                + Appoint
              </AppText>
            </Pressable>
          ) : undefined
        }
      />

      <LinearGradient
        colors={['#241B4D', '#3B2C78']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 26, padding: 20, marginTop: 16 }}
      >
        <View className="flex-row items-center gap-3">
          <Avatar name={owner.name} uri={owner.avatarUrl} size={56} ring />
          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <AppText variant="caption" tone="inherit" className="text-[10px] uppercase tracking-[0.7px] text-white/50">
                Hostel owner
              </AppText>
              <Badge label="Full control" tone="dark" />
            </View>
            <AppText variant="title" tone="inherit" className="mt-1 text-white">
              {owner.name}
            </AppText>
            <AppText variant="caption" tone="inherit" className="mt-0.5 text-white/60">
              @{owner.username} · permanent authority
            </AppText>
          </View>
        </View>
        <View className="mt-4 h-px bg-white/10" />
        <View className="mt-4 flex-row items-center justify-between">
          <View>
            <AppText variant="display" tone="inherit" className="text-[28px] text-white">
              {admins.length}
            </AppText>
            <AppText variant="caption" tone="inherit" className="text-[10px] text-white/55">
              {admins.length === 1 ? 'Admin' : 'Admins'} supporting the owner
            </AppText>
          </View>
          <Ionicons name="shield-checkmark" size={34} color="rgba(255,255,255,0.18)" />
        </View>
      </LinearGradient>

      <View className="mt-6 flex-row items-center justify-between">
        <AppText variant="heading">Hostel admins</AppText>
        <AppText variant="caption" tone="faint" className="text-[10px]">
          {role === 'OWNER' ? 'You can manage every admin' : 'Temporary admins only'}
        </AppText>
      </View>

      {admins.length === 0 ? (
        <View className="mt-3">
          <EmptyState
            icon="shield-outline"
            title="No admins appointed"
            message="Appoint a trusted flatmate to help record contributions and expenses."
            actionLabel={can('appointTemporaryAdmin') ? 'Appoint admin' : undefined}
            onAction={can('appointTemporaryAdmin') ? openAppoint : undefined}
          />
        </View>
      ) : (
        <View className="mt-3 gap-3">
          {admins.map((member) => {
            const temporary = Boolean(member.tempAdminUntil);
            const canRevoke = isOwner || (can('revokeAdmin') && temporary);
            return (
              <Card key={member.id} className="px-4 py-4">
                <View className="flex-row items-start gap-3">
                  <Avatar name={member.name} uri={member.avatarUrl} size={44} />
                  <View className="flex-1">
                    <View className="flex-row flex-wrap items-center gap-1.5">
                      <AppText variant="bodyStrong" numberOfLines={1}>
                        {member.name}
                      </AppText>
                      <Badge
                        label={temporary ? 'Temporary' : 'Permanent'}
                        tone={temporary ? 'warning' : 'primary'}
                      />
                    </View>
                    <AppText variant="caption" tone="muted" className="mt-0.5">
                      @{member.username} · Admin since {formatDateShort(member.joinedAt)}
                    </AppText>
                    {temporary && member.tempAdminUntil ? (
                      <View className="mt-2 flex-row items-center gap-1.5 rounded-[12px] bg-warning-soft/60 px-2.5 py-1.5">
                        <Ionicons name="time-outline" size={12} color={palette.warningDark} />
                        <AppText variant="caption" tone="warning" className="text-[10px]">
                          Access ends {formatDateShort(member.tempAdminUntil)} (
                          {formatRelativeTime(member.tempAdminUntil)})
                        </AppText>
                      </View>
                    ) : (
                      <AppText variant="caption" tone="faint" className="mt-1.5 text-[10px]">
                        Full admin permissions until the owner changes this role
                      </AppText>
                    )}
                  </View>
                  {canRevoke ? (
                    <Pressable
                      onPress={() => openRevoke(member)}
                      className="rounded-full border border-danger/20 bg-danger-soft/40 px-3 py-1.5 active:opacity-60"
                    >
                      <AppText variant="captionStrong" tone="danger" className="text-[10px]">
                        Revoke
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              </Card>
            );
          })}
        </View>
      )}

      {isOwner ? (
        <View className="mt-6">
          <AppText variant="heading">Ownership</AppText>
          <View className="mt-2">
            <Button
              title="Transfer hostel ownership"
              variant="secondary"
              leftIcon={<Ionicons name="swap-horizontal-outline" size={18} color={palette.primary} />}
              onPress={openTransfer}
            />
          </View>
          <AppText variant="caption" tone="faint" className="mt-2 text-center text-[10px]">
            Ownership transfer is permanent and recorded in the audit trail.
          </AppText>
        </View>
      ) : null}

      <View className="mt-6">
        <View className="flex-row items-center justify-between">
          <AppText variant="heading">Admin history</AppText>
          <Badge label={`${history.length} events`} tone="neutral" />
        </View>
        {history.length === 0 ? (
          <AppText variant="caption" tone="faint" className="mt-3 text-center text-[11px]">
            Appointments and revocations will appear here.
          </AppText>
        ) : (
          <Card className="mt-3 p-0">
            {history.slice(0, 10).map((transfer, index) => {
              const visual = transferVisual(transfer.type);
              return (
                <View key={transfer.id}>
                  <View className="flex-row items-start gap-3 px-4 py-3.5">
                    <View
                      className={
                        visual.tone === 'success'
                          ? 'h-9 w-9 items-center justify-center rounded-[12px] bg-success-soft'
                          : visual.tone === 'danger'
                            ? 'h-9 w-9 items-center justify-center rounded-[12px] bg-danger-soft'
                            : 'h-9 w-9 items-center justify-center rounded-[12px] bg-primary-pale'
                      }
                    >
                      <Ionicons
                        name={visual.icon}
                        size={17}
                        color={
                          visual.tone === 'success'
                            ? palette.success
                            : visual.tone === 'danger'
                              ? palette.danger
                              : palette.primary
                        }
                      />
                    </View>
                    <View className="flex-1">
                      <AppText variant="bodyStrong" className="text-[13px]">
                        {visual.label}
                      </AppText>
                      <AppText variant="caption" tone="muted" className="mt-0.5">
                        {transfer.fromUser ? `${transfer.fromUser.name} → ` : ''}
                        {transfer.toUser.name}
                        {transfer.type === 'APPOINTMENT'
                          ? ` · ${transfer.appointmentType.toLowerCase()}`
                          : ''}
                      </AppText>
                      {transfer.reason ? (
                        <AppText variant="caption" tone="faint" className="mt-1 text-[10px]">
                          “{transfer.reason}”
                        </AppText>
                      ) : null}
                      <AppText variant="caption" tone="faint" className="mt-1 text-[9px]">
                        {formatRelativeTime(transfer.createdAt)}
                        {transfer.performedBy ? ` · by ${transfer.performedBy.name}` : ''}
                      </AppText>
                    </View>
                  </View>
                  {index < Math.min(history.length, 10) - 1 ? (
                    <View className="ml-[52px] h-px bg-line/70" />
                  ) : null}
                </View>
              );
            })}
          </Card>
        )}
      </View>

      <View className="mt-5">
        <InfoBanner
          tone="primary"
          icon="shield-checkmark-outline"
          title="Separation of duties"
          message="Admins can manage daily bookkeeping, but only the owner can transfer ownership, adjust balances or view the full audit trail."
        />
      </View>

      <Sheet
        visible={appointOpen}
        onClose={() => {
          if (!appointMutation.isPending) setAppointOpen(false);
        }}
        title="Appoint an admin"
        subtitle="Give a trusted member extra bookkeeping access"
        scroll
      >
        <View>
          {appointError ? (
            <InfoBanner
              tone="danger"
              icon="alert-circle-outline"
              title="Could not appoint admin"
              message={appointError}
              className="mb-4"
            />
          ) : null}

          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Choose a member
          </AppText>
          {candidates.length === 0 ? (
            <View className="rounded-[18px] bg-lilac px-4 py-4">
              <AppText variant="caption" tone="muted">
                Every active member already has admin access, or there are no active members to
                promote yet.
              </AppText>
            </View>
          ) : (
            <View className="gap-2">
              {candidates.map((member) => {
                const selected = appointMember?.id === member.id;
                return (
                  <Pressable
                    key={member.id}
                    onPress={() => setAppointMember(member)}
                    className={
                      selected
                        ? 'flex-row items-center gap-3 rounded-[18px] border-2 border-primary bg-primary-wash px-3 py-3'
                        : 'flex-row items-center gap-3 rounded-[18px] border border-line bg-white px-3 py-3 active:opacity-70'
                    }
                  >
                    <Avatar name={member.name} uri={member.avatarUrl} size={36} />
                    <View className="flex-1">
                      <AppText variant="bodyStrong" className="text-[13px]">
                        {member.name}
                      </AppText>
                      <AppText variant="caption" tone="muted" className="text-[10px]">
                        @{member.username}
                      </AppText>
                    </View>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={20}
                      color={selected ? palette.primary : palette.inkFaint}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}

          <AppText variant="captionStrong" tone="muted" className="mb-2 mt-5">
            Appointment type
          </AppText>
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => setAppointmentType('TEMPORARY')}
              className={
                appointmentType === 'TEMPORARY'
                  ? 'flex-1 rounded-[16px] border-2 border-primary bg-primary-wash px-3 py-3'
                  : 'flex-1 rounded-[16px] border border-line bg-white px-3 py-3'
              }
            >
              <AppText variant="bodyStrong" className="text-[12px]">
                Temporary
              </AppText>
              <AppText variant="caption" tone="muted" className="mt-0.5 text-[10px]">
                Auto-expires
              </AppText>
            </Pressable>
            <Pressable
              onPress={() => {
                if (!isOwner) return;
                setAppointmentType('PERMANENT');
              }}
              disabled={!isOwner}
              className={
                appointmentType === 'PERMANENT'
                  ? 'flex-1 rounded-[16px] border-2 border-primary bg-primary-wash px-3 py-3'
                  : !isOwner
                    ? 'flex-1 rounded-[16px] border border-line bg-lilac/60 px-3 py-3 opacity-55'
                    : 'flex-1 rounded-[16px] border border-line bg-white px-3 py-3'
              }
            >
              <AppText variant="bodyStrong" className="text-[12px]">
                Permanent
              </AppText>
              <AppText variant="caption" tone="muted" className="mt-0.5 text-[10px]">
                {isOwner ? 'Until revoked' : 'Owner only'}
              </AppText>
            </Pressable>
          </View>

          {appointmentType === 'TEMPORARY' ? (
            <View className="mt-4">
              <DateField
                label="Admin access expires on"
                value={expiry}
                onChange={setExpiry}
                minimumDate={new Date()}
                hint="Temporary access is removed automatically at midnight on this date."
              />
            </View>
          ) : null}

          <View className="mt-4">
            <Input
              label="Reason (optional)"
              placeholder="e.g. Managing collections while the owner is away"
              value={appointReason}
              onChangeText={setAppointReason}
              maxLength={300}
              multiline
            />
          </View>

          <Button
            title="Grant admin access"
            className="mt-5"
            loading={appointMutation.isPending}
            disabled={!appointMember}
            onPress={() => {
              setAppointError(null);
              appointMutation.mutate();
            }}
          />
        </View>
      </Sheet>

      <Sheet
        visible={Boolean(revokeTarget)}
        onClose={() => {
          if (!revokeMutation.isPending) setRevokeTarget(null);
        }}
        title="Revoke admin access?"
        subtitle={revokeTarget ? `${revokeTarget.name} will return to member access.` : undefined}
        scroll
      >
        <View>
          {revokeError ? (
            <InfoBanner
              tone="danger"
              icon="alert-circle-outline"
              title="Could not revoke access"
              message={revokeError}
              className="mb-4"
            />
          ) : null}
          <View className="rounded-[18px] bg-warning-soft/50 p-4">
            <AppText variant="caption" tone="warning" className="leading-[18px]">
              They will immediately lose the ability to record transactions, approve payments and
              manage member settings. Their historical entries remain intact in the ledger.
            </AppText>
          </View>
          <View className="mt-4">
            <Input
              label="Reason for revoking"
              placeholder="Explain why admin access is being removed"
              value={revokeReason}
              onChangeText={setRevokeReason}
              maxLength={300}
              multiline
              hint="This reason is stored in the audit trail."
            />
          </View>
          <Button
            title="Revoke admin access"
            variant="danger"
            className="mt-5"
            loading={revokeMutation.isPending}
            disabled={revokeReason.trim().length < 5}
            onPress={() => {
              setRevokeError(null);
              revokeMutation.mutate();
            }}
          />
        </View>
      </Sheet>

      <Sheet
        visible={transferOpen}
        onClose={() => {
          if (!transferMutation.isPending) setTransferOpen(false);
        }}
        title="Transfer hostel ownership"
        subtitle="This changes who permanently controls the hostel"
        scroll
      >
        <View>
          {transferError ? (
            <InfoBanner
              tone="danger"
              icon="alert-circle-outline"
              title="Ownership not transferred"
              message={transferError}
              className="mb-4"
            />
          ) : null}
          <InfoBanner
            tone="danger"
            icon="warning-outline"
            title="This cannot be undone"
            message="You will become a permanent admin. The new owner gains full control of the hostel, including financial adjustments and ownership transfer."
            className="mb-4"
          />

          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Choose the next owner
          </AppText>
          {transferCandidates.length === 0 ? (
            <View className="rounded-[18px] bg-lilac px-4 py-4">
              <AppText variant="caption" tone="muted">
                There are no other active members to transfer ownership to.
              </AppText>
            </View>
          ) : (
            <View className="gap-2">
              {transferCandidates.map((member) => {
                const selected = transferTarget?.id === member.id;
                return (
                  <Pressable
                    key={member.id}
                    onPress={() => setTransferTarget(member)}
                    className={
                      selected
                        ? 'flex-row items-center gap-3 rounded-[18px] border-2 border-primary bg-primary-wash px-3 py-3'
                        : 'flex-row items-center gap-3 rounded-[18px] border border-line bg-white px-3 py-3 active:opacity-70'
                    }
                  >
                    <Avatar name={member.name} uri={member.avatarUrl} size={36} />
                    <View className="flex-1">
                      <AppText variant="bodyStrong" className="text-[13px]">
                        {member.name}
                      </AppText>
                      <AppText variant="caption" tone="muted" className="text-[10px]">
                        @{member.username} · {member.effectiveRole.toLowerCase()}
                      </AppText>
                    </View>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={20}
                      color={selected ? palette.primary : palette.inkFaint}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}

          <View className="mt-4">
            <Input
              label="Reason (optional)"
              placeholder="Why is ownership being transferred?"
              value={transferReason}
              onChangeText={setTransferReason}
              maxLength={300}
              multiline
            />
          </View>
          <View className="mt-4">
            <Input
              label="Type TRANSFER OWNERSHIP to confirm"
              autoCapitalize="characters"
              value={transferConfirm}
              onChangeText={setTransferConfirm}
              placeholder="TRANSFER OWNERSHIP"
            />
          </View>
          <Button
            title="Transfer ownership"
            variant="danger"
            className="mt-5"
            loading={transferMutation.isPending}
            disabled={!transferTarget || transferConfirm.trim() !== 'TRANSFER OWNERSHIP'}
            onPress={() => {
              setTransferError(null);
              transferMutation.mutate();
            }}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
