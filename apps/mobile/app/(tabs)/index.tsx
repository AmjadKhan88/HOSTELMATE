import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  daysUntil,
  formatDate,
  formatMoney,
  type PaymentStatus,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button, IconButton } from '@/components/ui/button';
import { Avatar, Badge, Card, ProgressBar } from '@/components/ui/misc';
import {
  ErrorState,
  refreshControlProps,
  Screen,
  ScreenSkeleton,
  SectionHeader,
} from '@/components/ui/layout';
import { BalanceCard } from '@/components/balance-card';
import { ContributionProgressCard, TransactionRow } from '@/components/data-rows';
import { BarChart } from '@/components/charts/charts';
import {
  useDashboard,
  useReport,
  useUnreadCount,
} from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { useAuthStore } from '@/store/auth';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

function greetingForHour(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function paymentStatusTone(status: PaymentStatus): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'PAID') return 'success';
  if (status === 'PARTIAL') return 'warning';
  if (status === 'OVERDUE') return 'danger';
  return 'neutral';
}

function paymentStatusLabel(status: PaymentStatus): string {
  return status === 'PAID' ? 'Paid' : status === 'PARTIAL' ? 'Partial' : status === 'OVERDUE' ? 'Overdue' : 'Unpaid';
}

function QuickAction({
  icon,
  label,
  onPress,
  tone = 'primary',
  badge,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  tone?: 'primary' | 'success' | 'danger' | 'warning';
  badge?: number;
}) {
  const tones = {
    primary: { background: 'bg-primary-pale', color: palette.primary },
    success: { background: 'bg-success-soft', color: palette.success },
    danger: { background: 'bg-danger-soft', color: palette.danger },
    warning: { background: 'bg-warning-soft', color: palette.warning },
  };
  const selected = tones[tone];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-1 items-center active:opacity-60"
    >
      <View className={cn('h-12 w-12 items-center justify-center rounded-[17px]', selected.background)}>
        <Ionicons name={icon} size={21} color={selected.color} />
        {badge && badge > 0 ? (
          <View className="absolute -right-1 -top-1 min-w-[17px] items-center justify-center rounded-full bg-danger px-1">
            <AppText tone="white" className="font-sans-bold text-[9px] leading-[14px]">
              {badge > 9 ? '9+' : badge}
            </AppText>
          </View>
        ) : null}
      </View>
      <AppText
        variant="caption"
        tone="muted"
        align="center"
        className="mt-2 text-[10px] leading-[14px]"
        numberOfLines={2}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function Header({
  groupName,
  groupAvatar,
  memberCount,
  userName,
  userAvatar,
  unread,
  onGroupPress,
  onNotifications,
  onProfile,
}: {
  groupName: string;
  groupAvatar?: string | null;
  memberCount: number;
  userName: string;
  userAvatar?: string | null;
  unread: number;
  onGroupPress: () => void;
  onNotifications: () => void;
  onProfile: () => void;
}) {
  const greeting = greetingForHour(new Date().getHours());
  return (
    <View className="px-5 pt-1">
      <View className="flex-row items-center justify-between">
        <Pressable
          onPress={onGroupPress}
          className="flex-row items-center gap-2 rounded-full border border-line bg-white py-1.5 pl-1.5 pr-3 active:opacity-70"
        >
          <Avatar name={groupName} uri={groupAvatar} size={30} rounded />
          <View className="max-w-[150px]">
            <AppText variant="captionStrong" numberOfLines={1} className="text-[12px]">
              {groupName}
            </AppText>
            <AppText variant="caption" tone="faint" className="text-[9px] leading-[12px]">
              {memberCount} member{memberCount === 1 ? '' : 's'}
            </AppText>
          </View>
          <Ionicons name="chevron-down" size={13} color={palette.inkMuted} />
        </Pressable>
        <View className="flex-row items-center gap-2.5">
          <IconButton
            name="notifications-outline"
            variant="white"
            badge={unread}
            onPress={onNotifications}
            className="h-10 w-10 border border-line"
          />
          <Pressable onPress={onProfile} className="active:opacity-70">
            <Avatar name={userName} uri={userAvatar} size={40} />
          </Pressable>
        </View>
      </View>

      <View className="mt-5">
        <AppText variant="title" className="text-[25px] leading-[31px]">
          {greeting}, {userName.split(' ')[0] || 'there'} <AppText className="text-[22px]">👋</AppText>
        </AppText>
        <AppText variant="caption" tone="muted" className="mt-1">
          Here is what is happening in your hostel today.
        </AppText>
      </View>
    </View>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const { can, isAdmin } = useActiveGroup();
  const dashboardQuery = useDashboard();
  const reportQuery = useReport({ period: 'week', groupBy: 'day' });
  const unreadQuery = useUnreadCount();
  const [refreshing, setRefreshing] = useState(false);

  const dashboard = dashboardQuery.data;
  const report = reportQuery.data;
  const unread = unreadQuery.data?.unread ?? 0;
  const group = dashboard?.group;
  const groupName = group?.name ?? 'Your hostel';
  const currency = dashboard?.wallet.currency ?? 'PKR';
  const myStats = dashboard?.myStats;
  const activePeriod = dashboard?.activePeriod;
  const periodStats = activePeriod?.stats;
  const expected = periodStats?.expectedTotalMinor ?? myStats?.expectedMinor ?? 0;
  const collected = periodStats?.collectedTotalMinor ?? 0;
  const paidMembers = periodStats?.paidCount ?? 0;
  const totalMembers = periodStats?.membersTotal ?? dashboard?.memberCount ?? 0;
  const daysLeft = activePeriod ? daysUntil(activePeriod.deadline) : null;
  const myRemaining = myStats?.remainingMinor ?? 0;
  const canPay = can('submitPaymentRequest') && myRemaining > 0;

  const weeklyData =
    report?.daily.slice(-7).map((item) => ({
      label: formatDate(item.date, { weekday: 'short' }),
      income: item.contributionsMinor,
      expense: item.expensesMinor,
    })) ?? [];

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        dashboardQuery.refetch(),
        reportQuery.refetch(),
        unreadQuery.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const onGroupPress = () => router.push('/group-switcher');
  const onNotifications = () => router.push('/notifications');
  const onProfile = () => router.navigate('/settings');

  if (dashboardQuery.isLoading) {
    return (
      <Screen scroll bottomPadding={128}>
        <Header
          groupName={groupName}
          memberCount={0}
          userName={user?.name ?? 'You'}
          userAvatar={user?.avatarUrl}
          unread={unread}
          onGroupPress={onGroupPress}
          onNotifications={onNotifications}
          onProfile={onProfile}
        />
        <ScreenSkeleton rows={4} />
      </Screen>
    );
  }

  if (dashboardQuery.isError || !dashboard) {
    return (
      <Screen scroll bottomPadding={128}>
        <Header
          groupName={groupName}
          memberCount={0}
          userName={user?.name ?? 'You'}
          userAvatar={user?.avatarUrl}
          unread={unread}
          onGroupPress={onGroupPress}
          onNotifications={onNotifications}
          onProfile={onProfile}
        />
        <View className="px-5 pt-4">
          <ErrorState
            message={
              dashboardQuery.error instanceof Error
                ? dashboardQuery.error.message
                : 'Your hostel data could not be loaded.'
            }
            onRetry={() => void dashboardQuery.refetch()}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      bottomPadding={128}
      refreshControl={refreshControlProps(refreshing, () => void refresh())}
    >
      <Header
        groupName={groupName}
        groupAvatar={group?.avatarUrl}
        memberCount={dashboard.memberCount}
        userName={user?.name ?? 'You'}
        userAvatar={user?.avatarUrl}
        unread={unread}
        onGroupPress={onGroupPress}
        onNotifications={onNotifications}
        onProfile={onProfile}
      />

      <View className="mt-5 px-5">
        <BalanceCard
          wallet={dashboard.wallet}
          monthIn={dashboard.month.contributionsMinor}
          monthOut={dashboard.month.expensesMinor}
        />
      </View>

      <View className="mt-5 px-5">
        <View className="flex-row gap-1">
          {isAdmin ? (
            <>
              <QuickAction
                icon="arrow-down-circle-outline"
                label="Add money"
                tone="success"
                onPress={() => router.push('/add-contribution')}
              />
              <QuickAction
                icon="bag-handle-outline"
                label="New expense"
                tone="danger"
                onPress={() => router.push('/add-expense')}
              />
              <QuickAction
                icon="calendar-outline"
                label="New period"
                tone="primary"
                onPress={() => router.push('/periods/new')}
              />
              <QuickAction
                icon="checkmark-done-outline"
                label="Requests"
                tone="warning"
                badge={dashboard.pendingPaymentRequests}
                onPress={() => router.push('/payment-requests')}
              />
            </>
          ) : (
            <>
              <QuickAction
                icon="arrow-up-circle-outline"
                label="Pay my share"
                tone="primary"
                onPress={() => router.push('/payment-request')}
              />
              <QuickAction
                icon="hourglass-outline"
                label="My requests"
                tone="warning"
                onPress={() => router.push('/payment-requests')}
              />
              <QuickAction
                icon="wallet-outline"
                label="Open wallet"
                tone="success"
                onPress={() => router.navigate('/wallet')}
              />
              <QuickAction
                icon="bar-chart-outline"
                label="Reports"
                tone="primary"
                onPress={() => router.push('/reports')}
              />
            </>
          )}
        </View>
      </View>

      {dashboard.pendingPaymentRequests > 0 && isAdmin ? (
        <Pressable
          onPress={() => router.push('/payment-requests')}
          className="mx-5 mt-5 flex-row items-center gap-3 rounded-[20px] border border-warning/20 bg-warning-soft/60 p-4 active:opacity-70"
        >
          <View className="h-10 w-10 items-center justify-center rounded-full bg-warning/15">
            <Ionicons name="hourglass-outline" size={20} color={palette.warningDark} />
          </View>
          <View className="flex-1">
            <AppText variant="bodyStrong" className="text-[13px]">
              {dashboard.pendingPaymentRequests} payment
              {dashboard.pendingPaymentRequests === 1 ? '' : 's'} need review
            </AppText>
            <AppText variant="caption" tone="muted" className="mt-0.5">
              Approve or reject member payment proofs.
            </AppText>
          </View>
          <Ionicons name="arrow-forward" size={17} color={palette.warningDark} />
        </Pressable>
      ) : null}

      <View className="mt-6 px-5">
        <SectionHeader
          title="Current collection"
          actionLabel={activePeriod ? 'Details' : undefined}
          onAction={
            activePeriod
              ? () => router.push(`/periods/${activePeriod.id}`)
              : undefined
          }
        />
        {activePeriod ? (
          <View className="mt-3">
            <ContributionProgressCard
              title={activePeriod.title}
              collectedMinor={collected}
              expectedMinor={expected}
              paidCount={paidMembers}
              membersTotal={totalMembers}
              deadline={activePeriod.deadline}
              currency={currency}
              onPress={() => router.push(`/periods/${activePeriod.id}`)}
            />
            <View className="mt-2.5 flex-row items-center gap-2.5 rounded-[18px] border border-line/70 bg-white px-4 py-3">
              <View className="h-8 w-8 items-center justify-center rounded-full bg-primary-pale">
                <Ionicons name="person-outline" size={15} color={palette.primary} />
              </View>
              <View className="flex-1">
                <AppText variant="captionStrong" className="text-[11px]">
                  Your share · {formatMoney(myStats?.paidMinor ?? 0, currency)} paid
                </AppText>
                <View className="mt-1.5">
                  <ProgressBar
                    value={
                      (myStats?.expectedMinor ?? 0) > 0
                        ? (myStats?.paidMinor ?? 0) / (myStats?.expectedMinor ?? 1)
                        : 0
                    }
                    height={4}
                  />
                </View>
              </View>
              <Badge
                label={paymentStatusLabel(myStats?.status ?? 'UNPAID')}
                tone={paymentStatusTone(myStats?.status ?? 'UNPAID')}
              />
            </View>
            {canPay ? (
              <Pressable
                onPress={() => router.push('/payment-request')}
                className="mt-2 flex-row items-center justify-between rounded-[16px] bg-primary px-4 py-3 active:opacity-80"
              >
                <View className="flex-row items-center gap-2">
                  <Ionicons name="arrow-up-circle" size={18} color="#FFFFFF" />
                  <AppText variant="captionStrong" tone="white">
                    Pay {formatMoney(myRemaining, currency)} remaining
                  </AppText>
                </View>
                <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
              </Pressable>
            ) : null}
            {daysLeft !== null && daysLeft <= 3 ? (
              <View className="mt-2 flex-row items-center gap-1.5 px-1">
                <Ionicons
                  name={daysLeft < 0 ? 'alert-circle' : 'time-outline'}
                  size={13}
                  color={daysLeft < 0 ? palette.danger : palette.warningDark}
                />
                <AppText
                  variant="caption"
                  tone={daysLeft < 0 ? 'danger' : 'warning'}
                  className="text-[10px]"
                >
                  {daysLeft < 0
                    ? `Deadline passed ${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? '' : 's'} ago`
                    : daysLeft === 0
                      ? 'Collection deadline is today'
                      : `Only ${daysLeft} day${daysLeft === 1 ? '' : 's'} left to collect`}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : (
          <Card className="mt-3 items-center py-7">
            <View className="mb-3 h-12 w-12 items-center justify-center rounded-full bg-primary-pale">
              <Ionicons name="calendar-outline" size={22} color={palette.primary} />
            </View>
            <AppText variant="bodyStrong">No open collection right now</AppText>
            <AppText variant="caption" tone="muted" align="center" className="mt-1 max-w-[260px]">
              {isAdmin
                ? 'Start a contribution period so members know exactly what to pay and when.'
                : 'Your admin will publish the next contribution period soon.'}
            </AppText>
            {isAdmin ? (
              <Button
                title="Create period"
                size="sm"
                fullWidth={false}
                className="mt-4"
                onPress={() => router.push('/periods/new')}
              />
            ) : null}
          </Card>
        )}
      </View>

      <View className="mt-6 px-5">
        <SectionHeader
          title="Cash flow this week"
          actionLabel="Reports"
          onAction={() => router.push('/reports')}
        />
        <Card className="mt-3">
          <View className="flex-row items-start justify-between">
            <View>
              <AppText variant="caption" tone="muted">
                Spent this week
              </AppText>
              <AppText variant="heading" className="mt-1 text-[21px]">
                {formatMoney(
                  weeklyData.reduce((total, item) => total + item.expense, 0),
                  currency,
                )}
              </AppText>
            </View>
            <View className="items-end">
              <AppText variant="caption" tone="muted">
                Collected
              </AppText>
              <AppText variant="bodyStrong" tone="success" className="mt-1">
                {formatMoney(
                  weeklyData.reduce((total, item) => total + item.income, 0),
                  currency,
                )}
              </AppText>
            </View>
          </View>
          <View className="mt-5">
            {reportQuery.isLoading ? (
              <View className="h-[142px] items-center justify-center">
                <AppText variant="caption" tone="faint">
                  Loading cash flow…
                </AppText>
              </View>
            ) : weeklyData.length ? (
              <BarChart data={weeklyData} height={128} />
            ) : (
              <View className="h-[142px] items-center justify-center">
                <AppText variant="caption" tone="faint">
                  No cash movement this week yet.
                </AppText>
              </View>
            )}
          </View>
        </Card>
      </View>

      <View className="mt-6 px-5">
        <SectionHeader
          title="Recent activity"
          actionLabel="See all"
          onAction={() => router.navigate('/transactions')}
        />
        <Card className="mt-3 px-3 py-1.5">
          {dashboard.recentTransactions.length ? (
            dashboard.recentTransactions.slice(0, 5).map((transaction, index) => (
              <View key={transaction.id}>
                <TransactionRow
                  transaction={transaction}
                  onPress={() => router.push(`/transaction/${transaction.id}`)}
                />
                {index < Math.min(4, dashboard.recentTransactions.length - 1) ? (
                  <View className="ml-14 h-px bg-line/80" />
                ) : null}
              </View>
            ))
          ) : (
            <View className="items-center py-8">
              <View className="mb-3 h-12 w-12 items-center justify-center rounded-full bg-primary-pale">
                <Ionicons name="receipt-outline" size={22} color={palette.primary} />
              </View>
              <AppText variant="bodyStrong">No ledger entries yet</AppText>
              <AppText variant="caption" tone="muted" align="center" className="mt-1 max-w-[250px]">
                Contributions and expenses will appear here as soon as they are recorded.
              </AppText>
            </View>
          )}
        </Card>
      </View>

      <View className="mt-6 items-center px-5">
        <View className="flex-row items-center gap-1.5">
          <Ionicons name="shield-checkmark-outline" size={13} color={palette.inkFaint} />
          <AppText variant="caption" tone="faint" className="text-[10px]">
            Every amount is verified against the hostel ledger
          </AppText>
        </View>
      </View>
    </Screen>
  );
}
