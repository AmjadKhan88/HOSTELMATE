import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import {
  formatDate,
  formatMoney,
  type ContributionPeriodType,
  type PaymentStatus,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button, IconButton } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateField } from '@/components/ui/pickers';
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
  EmptyState,
  ErrorState,
  refreshControlProps,
  Screen,
  ScreenSkeleton,
  SectionHeader,
} from '@/components/ui/layout';
import { periodApi } from '@/api/finance';
import { getErrorMessage } from '@/lib/api';
import { invalidateGroupData } from '@/lib/query';
import { usePeriod } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

type MemberFilter = 'ALL' | 'OUTSTANDING' | 'PAID';

const periodTypeLabels: Record<ContributionPeriodType, string> = {
  MONTHLY: 'Monthly',
  WEEKLY: 'Weekly',
  CUSTOM: 'Custom',
  ONE_TIME: 'One-time',
};

const statusWeight: Record<PaymentStatus, number> = {
  OVERDUE: 0,
  UNPAID: 1,
  PARTIAL: 2,
  PAID: 3,
};

function memberStatus(status: PaymentStatus): {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
} {
  if (status === 'PAID') return { label: 'Paid', tone: 'success' };
  if (status === 'PARTIAL') return { label: 'Partial', tone: 'warning' };
  if (status === 'OVERDUE') return { label: 'Overdue', tone: 'danger' };
  return { label: 'Unpaid', tone: 'neutral' };
}

export default function PeriodDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const periodId = params.id ?? '';
  const { groupId, membership, can, isAdmin, currency } = useActiveGroup();
  const query = usePeriod(periodId);
  const period = query.data;
  const [filter, setFilter] = useState<MemberFilter>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const updateMutation = useMutation({
    mutationFn: () =>
      periodApi.update(groupId, periodId, {
        title: editTitle.trim(),
        deadline: editDeadline,
      }),
    onSuccess: async () => {
      await invalidateGroupData(groupId);
      await query.refetch();
      setEditOpen(false);
      toast.success('Contribution period updated.');
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  });

  const closeMutation = useMutation({
    mutationFn: () => periodApi.close(groupId, periodId),
    onSuccess: async () => {
      await invalidateGroupData(groupId);
      await query.refetch();
      setCloseOpen(false);
      toast.success('Collection period closed.');
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const members = useMemo(() => {
    const rows = [...(period?.members ?? [])].sort((a, b) => {
      const difference = statusWeight[a.status] - statusWeight[b.status];
      if (difference !== 0) return difference;
      return a.name.localeCompare(b.name);
    });
    if (filter === 'PAID') return rows.filter((member) => member.status === 'PAID');
    if (filter === 'OUTSTANDING') return rows.filter((member) => member.status !== 'PAID');
    return rows;
  }, [filter, period?.members]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const openEdit = () => {
    if (!period) return;
    setEditTitle(period.title);
    setEditDeadline(period.deadline);
    setEditError(null);
    setFormError(null);
    setEditOpen(true);
  };

  const submitEdit = () => {
    setFormError(null);
    if (editTitle.trim().length < 2) {
      setEditError('Give this collection a clear title.');
      return;
    }
    if (new Date(editDeadline).getTime() < new Date(period?.startsAt ?? '').getTime()) {
      setEditError('The deadline cannot be before the start date.');
      return;
    }
    setEditError(null);
    updateMutation.mutate();
  };

  if (query.isLoading) {
    return (
      <Screen scroll edges={['top']}>
        <AppHeader title="Collection period" />
        <ScreenSkeleton rows={5} />
      </Screen>
    );
  }

  if (query.isError || !period) {
    return (
      <Screen scroll edges={['top']} contentContainerClassName="px-5 pb-8">
        <AppHeader title="Collection period" />
        <View className="mt-5">
          <ErrorState
            message={
              query.error instanceof Error
                ? query.error.message
                : 'This collection period could not be loaded.'
            }
            onRetry={() => void query.refetch()}
          />
        </View>
      </Screen>
    );
  }

  const stats = period.stats;
  const rows = period.members ?? [];
  const collected = stats?.collectedTotalMinor ?? 0;
  const expected = stats?.expectedTotalMinor ?? 0;
  const progress = expected > 0 ? collected / expected : 0;
  const open = period.status === 'OPEN';
  const overdue = open && new Date(period.deadline).getTime() < Date.now();
  const paid = stats?.paidCount ?? rows.filter((member) => member.status === 'PAID').length;
  const partial = stats?.partialCount ?? rows.filter((member) => member.status === 'PARTIAL').length;
  const unpaid =
    stats?.unpaidCount ?? rows.filter((member) => member.status === 'UNPAID').length;
  const overdueCount =
    stats?.overdueCount ?? rows.filter((member) => member.status === 'OVERDUE').length;
  const myRow = rows.find((member) => member.userId === membership?.userId) ?? null;

  return (
    <Screen
      scroll
      edges={['top']}
      contentContainerClassName="px-5 pb-10"
      refreshControl={refreshControlProps(refreshing, () => void refresh())}
    >
      <AppHeader
        title="Collection period"
        subtitle={period.title}
        right={
          can('manageContributionPeriods') && open ? (
            <IconButton
              name="create-outline"
              variant="white"
              className="border border-line"
              onPress={openEdit}
            />
          ) : undefined
        }
      />

      <View className="mt-2 rounded-[26px] border border-line/70 bg-white p-5">
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <Badge
                label={open ? (overdue ? 'Overdue' : 'Open') : 'Closed'}
                tone={open ? (overdue ? 'danger' : 'primary') : 'neutral'}
              />
              <Badge label={periodTypeLabels[period.periodType]} tone="neutral" className="px-2 py-0.5" />
            </View>
            <AppText variant="title" className="mt-3 text-[23px] leading-[29px]">
              {period.title}
            </AppText>
            <View className="mt-2 flex-row items-center gap-1.5">
              <Ionicons name="calendar-outline" size={13} color={palette.inkFaint} />
              <AppText variant="caption" tone="muted">
                {formatDate(period.startsAt)} → {formatDate(period.deadline)}
              </AppText>
            </View>
          </View>
          <View className="h-14 w-14 items-center justify-center rounded-full bg-primary-pale">
            <AppText variant="captionStrong" tone="primary" className="text-[13px]">
              {Math.min(100, Math.round(progress * 100))}%
            </AppText>
          </View>
        </View>

        <View className="mt-5">
          <View className="flex-row items-end justify-between">
            <View>
              <AppText variant="caption" tone="muted">
                Collected
              </AppText>
              <AppText variant="display" className="mt-0.5 text-[27px] leading-[33px]">
                {formatMoney(collected, period.currency)}
              </AppText>
            </View>
            <AppText variant="caption" tone="faint" className="mb-1">
              of {formatMoney(expected, period.currency)}
            </AppText>
          </View>
          <ProgressBar
            value={progress}
            height={8}
            className="mt-3"
            barClassName={open ? (overdue ? 'bg-danger' : 'bg-primary') : 'bg-ink-faint'}
          />
        </View>

        <View className="mt-4 flex-row items-center justify-between rounded-[16px] bg-canvas px-3.5 py-3">
          <View>
            <AppText variant="caption" tone="faint" className="text-[9px] uppercase tracking-[0.5px]">
              Default share
            </AppText>
            <AppText variant="captionStrong" className="mt-0.5">
              {formatMoney(period.defaultAmountMinor, period.currency)}
            </AppText>
          </View>
          <View className="h-7 w-px bg-line" />
          <View>
            <AppText variant="caption" tone="faint" className="text-[9px] uppercase tracking-[0.5px]">
              Members
            </AppText>
            <AppText variant="captionStrong" className="mt-0.5">
              {rows.length}
            </AppText>
          </View>
          <View className="h-7 w-px bg-line" />
          <View>
            <AppText variant="caption" tone="faint" className="text-[9px] uppercase tracking-[0.5px]">
              Created by
            </AppText>
            <AppText variant="captionStrong" className="mt-0.5" numberOfLines={1}>
              {period.createdBy?.name ?? 'Admin'}
            </AppText>
          </View>
        </View>
      </View>

      <View className="mt-4 flex-row gap-2.5">
        {[
          { label: 'Paid', value: paid, color: palette.success },
          { label: 'Partial', value: partial, color: palette.warning },
          { label: 'Unpaid', value: unpaid, color: palette.inkMuted },
          { label: 'Overdue', value: overdueCount, color: palette.danger },
        ].map((item) => (
          <View key={item.label} className="flex-1 rounded-[18px] border border-line/70 bg-white p-3">
            <View className="flex-row items-center gap-1.5">
              <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: item.color }} />
              <AppText variant="caption" tone="faint" className="text-[9px]">
                {item.label}
              </AppText>
            </View>
            <AppText variant="heading" className="mt-1.5 text-[18px]">
              {item.value}
            </AppText>
          </View>
        ))}
      </View>

      {myRow ? (
        <Card className="mt-4">
          <View className="flex-row items-center justify-between">
            <View>
              <AppText variant="captionStrong" tone="muted">
                Your share
              </AppText>
              <AppText variant="heading" className="mt-0.5 text-[19px]">
                {formatMoney(myRow.paidMinor, period.currency)}{' '}
                <AppText variant="caption" tone="faint">
                  of {formatMoney(myRow.expectedMinor, period.currency)}
                </AppText>
              </AppText>
            </View>
            <Badge
              label={memberStatus(myRow.status).label}
              tone={memberStatus(myRow.status).tone}
            />
          </View>
          <ProgressBar
            value={myRow.expectedMinor > 0 ? myRow.paidMinor / myRow.expectedMinor : 0}
            height={5}
            className="mt-3"
          />
          {myRow.remainingMinor > 0 && open ? (
            <Button
              title={`Pay ${formatMoney(myRow.remainingMinor, period.currency)} remaining`}
              size="sm"
              className="mt-3"
              onPress={() => router.push('/payment-request')}
            />
          ) : myRow.remainingMinor <= 0 ? (
            <View className="mt-3 flex-row items-center gap-1.5">
              <Ionicons name="checkmark-circle" size={14} color={palette.success} />
              <AppText variant="caption" tone="success">
                Your share is fully settled for this period.
              </AppText>
            </View>
          ) : null}
        </Card>
      ) : null}

      <View className="mt-5">
        <View className="flex-row gap-2">
          {(
            [
              { label: 'Everyone', value: 'ALL' },
              { label: 'Outstanding', value: 'OUTSTANDING' },
              { label: 'Paid', value: 'PAID' },
            ] as Array<{ label: string; value: MemberFilter }>
          ).map((option) => {
            const active = filter === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setFilter(option.value)}
                className={cn(
                  'flex-1 items-center rounded-full border py-2 active:opacity-70',
                  active ? 'border-primary bg-primary-pale' : 'border-line bg-white',
                )}
              >
                <AppText variant="captionStrong" tone={active ? 'primary' : 'muted'} className="text-[11px]">
                  {option.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="mt-4">
        <SectionHeader title="Member shares" />
        <View className="mt-2 gap-2">
          {members.map((member) => {
            const meta = memberStatus(member.status);
            const memberProgress =
              member.expectedMinor > 0 ? member.paidMinor / member.expectedMinor : 0;
            const custom = member.expectedMinor !== period.defaultAmountMinor;
            return (
              <View
                key={member.memberId}
                className="rounded-[20px] border border-line/70 bg-white px-4 py-3"
              >
                <Pressable
                  onPress={() => router.push(`/member/${member.userId}`)}
                  className="flex-row items-center gap-3 active:opacity-60"
                >
                  <Avatar name={member.name} uri={member.avatarUrl} size={42} />
                  <View className="flex-1">
                    <View className="flex-row items-center gap-2">
                      <AppText variant="bodyStrong" numberOfLines={1} className="flex-shrink">
                        {member.name}
                      </AppText>
                      {custom ? (
                        <Badge label="Custom" tone="warning" className="px-1.5 py-0" />
                      ) : null}
                    </View>
                    <View className="mt-1 flex-row items-center gap-2">
                      <ProgressBar
                        value={memberProgress}
                        height={4}
                        className="flex-1 bg-lilac"
                        barClassName={
                          member.status === 'PAID'
                            ? 'bg-success'
                            : member.status === 'OVERDUE'
                              ? 'bg-danger'
                              : 'bg-primary'
                        }
                      />
                      <Badge label={meta.label} tone={meta.tone} className="px-1.5 py-0" />
                    </View>
                  </View>
                  <View className="items-end">
                    <AppText variant="captionStrong" className="text-[12px]">
                      {formatMoney(member.paidMinor, currency)}
                    </AppText>
                    <AppText variant="caption" tone="faint" className="mt-0.5 text-[10px]">
                      of {formatMoney(member.expectedMinor, currency)}
                    </AppText>
                  </View>
                </Pressable>
                {isAdmin && open && member.remainingMinor > 0 && can('recordContribution') ? (
                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: '/add-contribution',
                        params: { memberId: member.userId, periodId: period.id },
                      })
                    }
                    className="mt-3 flex-row items-center justify-center gap-1.5 rounded-[12px] bg-success-soft py-2 active:opacity-70"
                  >
                    <Ionicons name="add-circle-outline" size={14} color={palette.successDark} />
                    <AppText variant="captionStrong" tone="success" className="text-[10px]">
                      Record payment · {formatMoney(member.remainingMinor, currency)} remaining
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
          {!members.length ? (
            <EmptyState
              icon="people-outline"
              title="No member shares"
              message="This period does not have any member share data yet."
            />
          ) : null}
        </View>
      </View>

      {isAdmin && open ? (
        <View className="mt-5 gap-2.5">
          {can('recordContribution') ? (
            <Button
              title="Record a contribution"
              leftIcon={<Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />}
              onPress={() =>
                router.push({
                  pathname: '/add-contribution',
                  params: { periodId: period.id },
                })
              }
            />
          ) : null}
          {can('manageContributionPeriods') ? (
            <Button
              title="Close collection period"
              variant="ghost"
              leftIcon={<Ionicons name="lock-closed-outline" size={17} color={palette.ink} />}
              onPress={() => setCloseOpen(true)}
            />
          ) : null}
        </View>
      ) : null}

      {!open ? (
        <InfoBanner
          className="mt-4"
          tone="primary"
          icon="lock-closed-outline"
          title="This period is closed"
          message="The full collection history remains available. Admins can still record a correction or standalone payment if needed."
        />
      ) : null}

      <View className="mt-6 flex-row items-center justify-center gap-1.5">
        <Ionicons name="shield-checkmark-outline" size={12} color={palette.inkFaint} />
        <AppText variant="caption" tone="faint" className="text-[10px]">
          Shares recalculate automatically from posted contributions
        </AppText>
      </View>

      <Sheet
        visible={editOpen}
        onClose={() => {
          if (!updateMutation.isPending) setEditOpen(false);
        }}
        title="Edit collection period"
        subtitle="Only the title and deadline can be changed after publishing."
        scroll
      >
        <View>
          {formError ? (
            <InfoBanner
              tone="danger"
              icon="alert-circle-outline"
              title="Could not update period"
              message={formError}
              className="mb-4"
            />
          ) : null}
          <Input
            label="Collection title"
            value={editTitle}
            maxLength={80}
            onChangeText={(value) => {
              setEditTitle(value);
              setEditError(null);
            }}
            error={editError ?? undefined}
          />
          <View className="mt-4">
            <DateField
              label="Deadline"
              value={editDeadline}
              onChange={(value) => {
                if (value) setEditDeadline(value);
              }}
              minimumDate={new Date(period.startsAt)}
            />
          </View>
          <Button
            title="Save changes"
            className="mt-5"
            loading={updateMutation.isPending}
            onPress={submitEdit}
          />
        </View>
      </Sheet>

      <ConfirmSheet
        visible={closeOpen}
        onClose={() => {
          if (!closeMutation.isPending) setCloseOpen(false);
        }}
        onConfirm={() => closeMutation.mutate()}
        title="Close this collection period?"
        message="Members will see it as closed and the default share will no longer be expected. Existing contributions and history are preserved permanently."
        confirmLabel="Close period"
        loading={closeMutation.isPending}
        tone="danger"
      />
    </Screen>
  );
}
