import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import {
  PAYMENT_METHOD_LABELS,
  currencyInfo,
  formatDate,
  formatDateShort,
  formatMoney,
  formatRelativeTime,
  parseMoneyToMinor,
  fromMinor,
  type PaymentStatus,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button, IconButton } from '@/components/ui/button';
import { AmountInput, Input } from '@/components/ui/input';
import {
  Avatar,
  Badge,
  Card,
  ConfirmSheet,
  InfoBanner,
  ProgressBar,
  Sheet,
  toast,
} from '@/components/ui/misc';
import {
  AppHeader,
  ErrorState,
  refreshControlProps,
  Screen,
  ScreenSkeleton,
  SectionHeader,
} from '@/components/ui/layout';
import { groupApi } from '@/api/groups';
import { getErrorMessage } from '@/lib/api';
import { invalidateGroupData } from '@/lib/query';
import { useMember } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

function statusMeta(status: PaymentStatus) {
  if (status === 'PAID') return { label: 'Paid', tone: 'success' as const };
  if (status === 'PARTIAL') return { label: 'Partial', tone: 'warning' as const };
  if (status === 'OVERDUE') return { label: 'Overdue', tone: 'danger' as const };
  return { label: 'Unpaid', tone: 'neutral' as const };
}

export default function MemberDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ userId: string }>();
  const userId = params.userId ?? '';
  const { groupId, can, currency } = useActiveGroup();
  const query = useMember(userId);
  const member = query.data;
  const [refreshing, setRefreshing] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [nickname, setNickname] = useState('');
  const [override, setOverride] = useState('');
  const [suspended, setSuspended] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const symbol = currencyInfo(currency).symbol;

  const updateMutation = useMutation({
    mutationFn: () => {
      const overrideMinor = override.trim()
        ? parseMoneyToMinor(override, currency, { allowZero: true })
        : null;
      if (override.trim() && overrideMinor === null) {
        throw new Error('Enter a valid override amount, or leave it blank.');
      }
      return groupApi.updateMember(groupId, userId, {
        nickname: nickname.trim(),
        contributionOverrideMinor: overrideMinor,
        status: suspended ? 'SUSPENDED' : 'ACTIVE',
      });
    },
    onSuccess: async () => {
      await invalidateGroupData(groupId);
      await query.refetch();
      setEditOpen(false);
      toast.success('Member settings updated.');
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  });

  const removeMutation = useMutation({
    mutationFn: () => groupApi.removeMember(groupId, userId),
    onSuccess: async () => {
      await invalidateGroupData(groupId);
      setRemoveOpen(false);
      toast.success('Member removed from the hostel.');
      router.back();
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const openEdit = () => {
    if (!member) return;
    setNickname(member.nickname ?? '');
    setOverride(
      member.contributionOverrideMinor !== null &&
        member.contributionOverrideMinor !== undefined
        ? String(fromMinor(member.contributionOverrideMinor, currency))
        : '',
    );
    setSuspended(member.status === 'SUSPENDED');
    setEditError(null);
    setFormError(null);
    setEditOpen(true);
  };

  const submitEdit = () => {
    if (nickname.trim().length > 40) {
      setEditError('Nickname must be 40 characters or fewer.');
      return;
    }
    setEditError(null);
    updateMutation.mutate();
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  if (query.isLoading) {
    return (
      <Screen scroll edges={['top']}>
        <AppHeader title="Member profile" />
        <ScreenSkeleton rows={5} />
      </Screen>
    );
  }

  if (query.isError || !member) {
    return (
      <Screen scroll edges={['top']} contentContainerClassName="px-5 pb-8">
        <AppHeader title="Member profile" />
        <View className="mt-5">
          <ErrorState
            message={
              query.error instanceof Error
                ? query.error.message
                : 'This member could not be loaded.'
            }
            onRetry={() => void query.refetch()}
          />
        </View>
      </Screen>
    );
  }

  const isOwnerMember = member.effectiveRole === 'OWNER';
  const canManage = can('manageMemberSettings') && !isOwnerMember;
  const progress =
    member.stats.expectedMinor > 0
      ? member.stats.paidMinor / member.stats.expectedMinor
      : member.stats.paidMinor > 0
        ? 1
        : 0;
  const displayName = member.nickname || member.name;
  const roleLabel =
    member.effectiveRole === 'OWNER'
      ? 'Owner'
      : member.effectiveRole === 'ADMIN'
        ? member.tempAdminUntil
          ? 'Temporary admin'
          : 'Admin'
        : 'Member';

  return (
    <Screen
      scroll
      edges={['top']}
      contentContainerClassName="px-5 pb-10"
      refreshControl={refreshControlProps(refreshing, () => void refresh())}
    >
      <AppHeader
        title="Member profile"
        right={
          canManage ? (
            <IconButton
              name="create-outline"
              variant="white"
              className="border border-line"
              onPress={openEdit}
            />
          ) : undefined
        }
      />

      <View className="items-center rounded-[26px] border border-line/70 bg-white px-5 py-6">
        <View className="relative">
          <Avatar name={displayName} uri={member.avatarUrl} size={84} />
          <View
            className={cn(
              'absolute -bottom-1 -right-1 h-7 w-7 items-center justify-center rounded-full border-2 border-white',
              member.status === 'ACTIVE' ? 'bg-success' : 'bg-warning',
            )}
          >
            <Ionicons
              name={member.status === 'ACTIVE' ? 'checkmark' : 'pause'}
              size={13}
              color="#FFFFFF"
            />
          </View>
        </View>
        <AppText variant="title" className="mt-3 text-[22px]">
          {displayName}
        </AppText>
        {member.nickname && member.nickname !== member.name ? (
          <AppText variant="caption" tone="muted" className="mt-0.5">
            {member.name}
          </AppText>
        ) : null}
        <View className="mt-2 flex-row items-center gap-2">
          <Badge label={roleLabel} tone={isOwnerMember ? 'dark' : roleLabel === 'Admin' || roleLabel === 'Temporary admin' ? 'primary' : 'neutral'} />
          <Badge
            label={member.status === 'ACTIVE' ? 'Active' : member.status === 'SUSPENDED' ? 'Suspended' : 'Left'}
            tone={member.status === 'ACTIVE' ? 'success' : 'warning'}
          />
        </View>
        <AppText variant="caption" tone="faint" className="mt-2">
          @{member.username} · joined {formatDateShort(member.joinedAt)}
        </AppText>
        {member.tempAdminUntil ? (
          <AppText variant="caption" tone="warning" className="mt-1 text-[10px]">
            Admin access until {formatDate(member.tempAdminUntil)}
          </AppText>
        ) : null}

        <View className="mt-5 w-full rounded-[18px] bg-canvas p-3.5">
          <View className="flex-row items-end justify-between">
            <View>
              <AppText variant="caption" tone="muted">
                Current share paid
              </AppText>
              <AppText variant="subtitle" className="mt-0.5">
                {formatMoney(member.stats.paidMinor, currency)}{' '}
                <AppText variant="caption" tone="faint">
                  of {formatMoney(member.stats.expectedMinor, currency)}
                </AppText>
              </AppText>
            </View>
            <Badge
              label={statusMeta(member.stats.status).label}
              tone={statusMeta(member.stats.status).tone}
            />
          </View>
          <ProgressBar
            value={progress}
            height={6}
            className="mt-3"
            barClassName={
              member.stats.status === 'PAID'
                ? 'bg-success'
                : member.stats.status === 'OVERDUE'
                  ? 'bg-danger'
                  : 'bg-primary'
            }
          />
          <View className="mt-2 flex-row items-center justify-between">
            <AppText variant="caption" tone="faint" className="text-[10px]">
              Remaining {formatMoney(member.stats.remainingMinor, currency)}
            </AppText>
            <AppText variant="caption" tone="faint" className="text-[10px]">
              Lifetime {formatMoney(member.totalContributedMinor, currency)}
            </AppText>
          </View>
        </View>

        {can('recordContribution') && member.status === 'ACTIVE' ? (
          <Button
            title="Record a payment"
            size="sm"
            className="mt-3"
            leftIcon={<Ionicons name="add-circle-outline" size={16} color="#FFFFFF" />}
            onPress={() =>
              router.push({
                pathname: '/add-contribution',
                params: { memberId: member.userId },
              })
            }
          />
        ) : null}
      </View>

      <View className="mt-4">
        <SectionHeader title="Contact" />
        <Card className="mt-2 px-4 py-1">
          <Pressable
            onPress={() => void Linking.openURL(`mailto:${member.email}`)}
            className="flex-row items-center gap-3 py-3 active:opacity-60"
          >
            <View className="h-8 w-8 items-center justify-center rounded-full bg-primary-pale">
              <Ionicons name="mail-outline" size={15} color={palette.primary} />
            </View>
            <View className="flex-1">
              <AppText variant="caption" tone="muted">
                Email
              </AppText>
              <AppText variant="captionStrong">{member.email}</AppText>
            </View>
            <Ionicons name="open-outline" size={14} color={palette.inkFaint} />
          </Pressable>
          <View className="ml-11 h-px bg-line/80" />
          {member.phone ? (
            <Pressable
              onPress={() => void Linking.openURL(`tel:${member.phone}`)}
              className="flex-row items-center gap-3 py-3 active:opacity-60"
            >
              <View className="h-8 w-8 items-center justify-center rounded-full bg-success-soft">
                <Ionicons name="call-outline" size={15} color={palette.success} />
              </View>
              <View className="flex-1">
                <AppText variant="caption" tone="muted">
                  Phone
                </AppText>
                <AppText variant="captionStrong">{member.phone}</AppText>
              </View>
              <Ionicons name="open-outline" size={14} color={palette.inkFaint} />
            </Pressable>
          ) : (
            <View className="flex-row items-center gap-3 py-3">
              <View className="h-8 w-8 items-center justify-center rounded-full bg-canvas">
                <Ionicons name="call-outline" size={15} color={palette.inkFaint} />
              </View>
              <View className="flex-1">
                <AppText variant="caption" tone="muted">
                  Phone
                </AppText>
                <AppText variant="caption" tone="faint">
                  Not provided
                </AppText>
              </View>
            </View>
          )}
        </Card>
      </View>

      {member.status === 'SUSPENDED' ? (
        <InfoBanner
          className="mt-4"
          tone="warning"
          icon="pause-circle-outline"
          title="Member is suspended"
          message="Suspended members cannot submit payment claims. Their existing ledger history is preserved."
        />
      ) : null}

      <View className="mt-5">
        <SectionHeader title="Contribution history" />
        {member.recentContributions.length ? (
          <Card className="mt-2 px-4 py-1">
            {member.recentContributions.map((contribution, index) => (
              <View key={contribution.id}>
                <Pressable
                  disabled={!contribution.transactionId}
                  onPress={() => {
                    if (contribution.transactionId) {
                      router.push(`/transaction/${contribution.transactionId}`);
                    }
                  }}
                  className="flex-row items-center gap-3 py-3 active:opacity-60"
                >
                  <View className="h-9 w-9 items-center justify-center rounded-[12px] bg-success-soft">
                    <Ionicons name="arrow-down" size={16} color={palette.success} />
                  </View>
                  <View className="flex-1">
                    <AppText variant="captionStrong" numberOfLines={1}>
                      {contribution.description || contribution.periodTitle || 'Contribution'}
                    </AppText>
                    <AppText variant="caption" tone="faint" className="mt-0.5">
                      {formatDateShort(contribution.occurredAt)} ·{' '}
                      {PAYMENT_METHOD_LABELS[contribution.paymentMethod]}
                    </AppText>
                  </View>
                  <View className="items-end">
                    <AppText variant="captionStrong" tone="success">
                      {formatMoney(contribution.amountMinor, contribution.currency)}
                    </AppText>
                    {contribution.status === 'REVERSED' ? (
                      <AppText variant="caption" tone="danger" className="text-[9px]">
                        Reversed
                      </AppText>
                    ) : null}
                  </View>
                </Pressable>
                {index < member.recentContributions.length - 1 ? (
                  <View className="ml-12 h-px bg-line/80" />
                ) : null}
              </View>
            ))}
          </Card>
        ) : (
          <Card className="mt-2 items-center py-7">
            <View className="mb-2 h-11 w-11 items-center justify-center rounded-full bg-primary-pale">
              <Ionicons name="receipt-outline" size={20} color={palette.primary} />
            </View>
            <AppText variant="bodyStrong">No contributions yet</AppText>
            <AppText variant="caption" tone="muted" className="mt-1" align="center">
              Recorded payments will appear in this member's history.
            </AppText>
          </Card>
        )}
      </View>

      {member.periods.length ? (
        <View className="mt-5">
          <SectionHeader title="Period shares" />
          <Card className="mt-2 px-4 py-1">
            {member.periods.slice(0, 8).map((period, index) => {
              const meta = statusMeta(period.status);
              return (
                <View key={period.periodId ?? `${period.memberId}-${index}`}>
                  <Pressable
                    disabled={!period.periodId}
                    onPress={() => {
                      if (period.periodId) router.push(`/periods/${period.periodId}`);
                    }}
                    className="flex-row items-center gap-3 py-3 active:opacity-60"
                  >
                    <View className="h-9 w-9 items-center justify-center rounded-[12px] bg-primary-pale">
                      <Ionicons name="calendar-outline" size={16} color={palette.primary} />
                    </View>
                    <View className="flex-1">
                      <AppText variant="captionStrong" numberOfLines={1}>
                        {period.periodTitle ?? 'Contribution period'}
                      </AppText>
                      <AppText variant="caption" tone="faint" className="mt-0.5">
                        {formatMoney(period.paidMinor, currency)} of{' '}
                        {formatMoney(period.expectedMinor, currency)} paid
                        {period.deadline ? ` · due ${formatDateShort(period.deadline)}` : ''}
                      </AppText>
                    </View>
                    <Badge label={meta.label} tone={meta.tone} className="px-2 py-0.5" />
                  </Pressable>
                  {index < Math.min(7, member.periods.length - 1) ? (
                    <View className="ml-12 h-px bg-line/80" />
                  ) : null}
                </View>
              );
            })}
          </Card>
        </View>
      ) : null}

      {can('removeMembers') && !isOwnerMember ? (
        <View className="mt-6">
          <Button
            title="Remove from hostel"
            variant="ghost"
            textClassName="text-danger"
            leftIcon={<Ionicons name="person-remove-outline" size={17} color={palette.danger} />}
            onPress={() => setRemoveOpen(true)}
          />
          <AppText variant="caption" tone="faint" align="center" className="mt-2 text-[10px]">
            Their ledger history stays intact. This cannot be undone.
          </AppText>
        </View>
      ) : null}

      <Sheet
        visible={editOpen}
        onClose={() => {
          if (!updateMutation.isPending) setEditOpen(false);
        }}
        title="Edit member settings"
        subtitle="Only this hostel's contribution expectations are affected."
      >
        <View>
          {formError ? (
            <InfoBanner
              tone="danger"
              icon="alert-circle-outline"
              title="Could not save"
              message={formError}
              className="mb-4"
            />
          ) : null}
          <Input
            label="Nickname (optional)"
            placeholder={`e.g. ${member.name.split(' ')[0]}`}
            value={nickname}
            maxLength={40}
            onChangeText={(value) => {
              setNickname(value);
              setEditError(null);
            }}
            error={editError ?? undefined}
          />
          <View className="mt-4">
            <AmountInput
              value={override}
              onChangeText={(value) => {
                setOverride(value);
                setEditError(null);
              }}
              currency={currency}
              symbol={symbol}
              label="Contribution override (optional)"
              hint="Leave blank to use the hostel's default share."
            />
          </View>
          <Pressable
            onPress={() => setSuspended((value) => !value)}
            className="mt-4 flex-row items-center gap-3 rounded-[18px] border border-line bg-white p-3.5 active:opacity-70"
          >
            <View
              className={cn(
                'h-10 w-10 items-center justify-center rounded-[13px]',
                suspended ? 'bg-warning-soft' : 'bg-success-soft',
              )}
            >
              <Ionicons
                name={suspended ? 'pause' : 'checkmark'}
                size={19}
                color={suspended ? palette.warning : palette.success}
              />
            </View>
            <View className="flex-1">
              <AppText variant="bodyStrong">
                {suspended ? 'Suspended' : 'Active member'}
              </AppText>
              <AppText variant="caption" tone="muted" className="mt-0.5">
                {suspended
                  ? 'Cannot submit new payment claims'
                  : 'Can access the hostel and submit payments'}
              </AppText>
            </View>
            <View
              className={cn(
                'h-7 w-12 justify-center rounded-full px-1',
                suspended ? 'bg-warning' : 'bg-success',
              )}
            >
              <View
                className={cn('h-5 w-5 rounded-full bg-white', suspended ? 'self-end' : 'self-start')}
              />
            </View>
          </Pressable>
          <Button
            title="Save member settings"
            className="mt-5"
            loading={updateMutation.isPending}
            onPress={submitEdit}
          />
        </View>
      </Sheet>

      <ConfirmSheet
        visible={removeOpen}
        onClose={() => {
          if (!removeMutation.isPending) setRemoveOpen(false);
        }}
        onConfirm={() => removeMutation.mutate()}
        title={`Remove ${displayName}?`}
        message="They will lose access to this hostel immediately. Their past contributions and expenses remain in the permanent ledger for audit purposes."
        confirmLabel="Remove member"
        loading={removeMutation.isPending}
        tone="danger"
      />
    </Screen>
  );
}
