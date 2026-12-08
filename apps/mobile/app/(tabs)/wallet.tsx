import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  formatDateShort,
  formatMoney,
  formatRelativeTime,
  formatSignedMoney,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button, IconButton } from '@/components/ui/button';
import { Badge, Card, InfoBanner, ProgressBar, Sheet } from '@/components/ui/misc';
import {
  EmptyState,
  ErrorState,
  LoadingView,
  refreshControlProps,
  Screen,
  ScreenSkeleton,
  SectionHeader,
} from '@/components/ui/layout';
import { BalanceCard } from '@/components/balance-card';
import { useDashboard, usePeriods, useWallet, useWalletVerification } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

function WalletAction({
  icon,
  label,
  onPress,
  variant = 'white',
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'white' | 'danger';
}) {
  const isPrimary = variant === 'primary';
  const isDanger = variant === 'danger';
  return (
    <Pressable
      onPress={onPress}
      className={cn(
        'basis-[47%] grow flex-row items-center gap-2.5 rounded-[20px] border p-3.5 active:opacity-70',
        isPrimary
          ? 'border-primary bg-primary'
          : isDanger
            ? 'border-danger/10 bg-danger-soft/50'
            : 'border-line bg-white',
      )}
    >
      <View
        className={cn(
          'h-10 w-10 items-center justify-center rounded-[14px]',
          isPrimary ? 'bg-white/15' : isDanger ? 'bg-danger/10' : 'bg-primary-pale',
        )}
      >
        <Ionicons
          name={icon}
          size={19}
          color={isPrimary ? '#FFFFFF' : isDanger ? palette.danger : palette.primary}
        />
      </View>
      <AppText
        variant="captionStrong"
        tone={isPrimary ? 'white' : isDanger ? 'danger' : 'default'}
        className="flex-1 text-[12px]"
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function StatBox({
  label,
  value,
  icon,
  color,
  background,
  caption,
}: {
  label: string;
  value: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  background: string;
  caption?: string;
}) {
  return (
    <View className="flex-1 rounded-[20px] border border-line/80 bg-white p-3.5">
      <View className="flex-col md:flex-row items-center justify-between">
        <View
          className="h-8 w-8 items-center justify-center rounded-[11px]"
          style={{ backgroundColor: background }}
        >
          <Ionicons name={icon} size={15} color={color} />
        </View>
        <AppText variant="caption" tone="faint" className="text-[9px] uppercase tracking-[0.5px]">
          {label}
        </AppText>
      </View>
      <AppText
        variant="bodyStrong"
        numberOfLines={1}
        adjustsFontSizeToFit
        className="text-center mt-3 text-[16px] md:text-start"
      >
        {value}
      </AppText>
      {caption ? (
        <AppText variant="caption" tone="faint" className="mt-0.5 text-[10px]">
          {caption}
        </AppText>
      ) : null}
    </View>
  );
}

export default function WalletScreen() {
  const router = useRouter();
  const { isOwner, can, isAdmin } = useActiveGroup();
  const walletQuery = useWallet();
  const dashboardQuery = useDashboard();
  const periodsQuery = usePeriods();
  const [refreshing, setRefreshing] = useState(false);
  const [verifyVisible, setVerifyVisible] = useState(false);
  const verifyQuery = useWalletVerification(verifyVisible);

  const wallet = walletQuery.data;
  const dashboard = dashboardQuery.data;
  const periods = periodsQuery.data ?? [];
  const currency = wallet?.currency ?? 'PKR';

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([walletQuery.refetch(), dashboardQuery.refetch(), periodsQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  if (walletQuery.isLoading) {
    return (
      <Screen scroll bottomPadding={128}>
        <View className="flex-row items-center justify-between px-5 pt-2">
          <View>
            <AppText
              variant="caption"
              tone="primary"
              className="font-sans-bold uppercase tracking-[0.8px] text-[10px]"
            >
              Hostel wallet
            </AppText>
            <AppText variant="display" className="mt-1">
              Wallet
            </AppText>
          </View>
        </View>
        <ScreenSkeleton rows={4} />
      </Screen>
    );
  }

  if (walletQuery.isError || !wallet) {
    return (
      <Screen scroll bottomPadding={128}>
        <View className="px-5 pt-2">
          <AppText variant="display">Wallet</AppText>
        </View>
        <View className="mt-6 px-5">
          <ErrorState
            message={
              walletQuery.error instanceof Error
                ? walletQuery.error.message
                : 'The hostel wallet could not be loaded.'
            }
            onRetry={() => void walletQuery.refetch()}
          />
        </View>
      </Screen>
    );
  }

  const sortedPeriods = [...periods].sort(
    (a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
  );
  const visiblePeriods = sortedPeriods.slice(0, 3);

  return (
    <Screen
      scroll
      bottomPadding={128}
      refreshControl={refreshControlProps(refreshing, () => void refresh())}
    >
      <View className="flex-row items-center justify-between px-5 pt-2">
        <View>
          <AppText
            variant="caption"
            tone="primary"
            className="font-sans-bold uppercase tracking-[0.8px] text-[10px]"
          >
            Hostel wallet
          </AppText>
          <AppText variant="display" className="mt-1">
            Money at a glance
          </AppText>
        </View>
        <IconButton
          name="shield-checkmark-outline"
          variant="white"
          className="border border-line"
          onPress={() => setVerifyVisible(true)}
        />
      </View>

      <View className="mt-5 px-5">
        <BalanceCard
          wallet={wallet}
          monthIn={dashboard?.month.contributionsMinor}
          monthOut={dashboard?.month.expensesMinor}
        />
      </View>

      <View className="mt-4 flex-row gap-2.5 px-5" style={{ flexWrap: 'wrap' }}>
        {isAdmin ? (
          <>
            <WalletAction
              icon="add-circle-outline"
              label="Add contribution"
              variant="primary"
              onPress={() => router.push('/add-contribution')}
            />
            <WalletAction
              icon="bag-handle-outline"
              label="Record expense"
              onPress={() => router.push('/add-expense')}
            />
            <WalletAction
              icon="options-outline"
              label="Adjust ledger"
              variant="danger"
              onPress={() => (isOwner ? router.push('/wallet/adjustment') : setVerifyVisible(true))}
            />
            <WalletAction
              icon="list-outline"
              label="View ledger"
              onPress={() => router.navigate('/transactions')}
            />
          </>
        ) : (
          <>
            <WalletAction
              icon="arrow-up-circle-outline"
              label="Pay my share"
              variant="primary"
              onPress={() => router.push('/payment-request')}
            />
            <WalletAction
              icon="hourglass-outline"
              label="My requests"
              onPress={() => router.push('/payment-requests')}
            />
            <WalletAction
              icon="bar-chart-outline"
              label="Reports"
              onPress={() => router.push('/reports')}
            />
            <WalletAction
              icon="receipt-outline"
              label="View ledger"
              onPress={() => router.navigate('/transactions')}
            />
          </>
        )}
      </View>

      {!isOwner && isAdmin ? (
        <View className="mt-2 px-5">
          <AppText variant="caption" tone="faint" className="text-[10px]">
            Only the hostel owner can post balance adjustments.
          </AppText>
        </View>
      ) : null}

      <View className="mt-6 flex flex-wrap gap-2.5 px-5">
        <StatBox
          label="Money in"
          value={formatMoney(wallet.contributionsMinor, currency)}
          icon="arrow-down"
          color={palette.success}
          background={palette.successSoft}
          caption="All contributions"
        />
        <StatBox
          label="Money out"
          value={formatMoney(wallet.expensesMinor, currency)}
          icon="arrow-up"
          color={palette.danger}
          background={palette.dangerSoft}
          caption="All expenses"
        />
        <StatBox
          label="Adjustments"
          value={formatSignedMoney(wallet.adjustmentsMinor, currency)}
          icon="swap-vertical"
          color={palette.primary}
          background={palette.primaryPale}
          caption="Owner entries"
        />
        <StatBox
          label="Outstanding"
          value={formatMoney(wallet.pendingContributionsMinor, currency)}
          icon="time"
          color={palette.warning}
          background={palette.warningSoft}
          caption={wallet.pendingContributionsMinor > 0 ? 'Still to collect' : 'All settled'}
        />
      </View>

      {wallet.pendingContributionsMinor > 0 ? (
        <View className="mt-3 px-5">
          <InfoBanner
            tone="warning"
            icon="time-outline"
            title="Outstanding contributions"
            message={`${formatMoney(wallet.pendingContributionsMinor, currency)} is still expected from members for open collection periods.`}
          />
        </View>
      ) : null}

      <View className="mt-6 px-5">
        <SectionHeader
          title="Collection periods"
          actionLabel="See all"
          onAction={() => router.push('/periods')}
        />
        {periodsQuery.isLoading ? (
          <LoadingView label="Loading periods…" className="py-8" />
        ) : periodsQuery.isError ? (
          <ErrorState
            compact
            className="mt-3"
            message="Collection periods could not be loaded."
            onRetry={() => void periodsQuery.refetch()}
          />
        ) : visiblePeriods.length ? (
          <View className="mt-3 gap-2.5">
            {visiblePeriods.map((period) => {
              const stats = period.stats;
              const progress =
                stats && stats.expectedTotalMinor > 0
                  ? stats.collectedTotalMinor / stats.expectedTotalMinor
                  : 0;
              const open = period.status === 'OPEN';
              return (
                <Pressable
                  key={period.id}
                  onPress={() => router.push(`/periods/${period.id}`)}
                  className="rounded-[22px] border border-line/80 bg-white p-4 active:opacity-70"
                >
                  <View className="flex-row items-start justify-between gap-3">
                    <View className="flex-1">
                      <View className="flex-row items-center gap-2">
                        <AppText variant="bodyStrong" numberOfLines={1} className="flex-shrink">
                          {period.title}
                        </AppText>
                        <Badge
                          label={open ? 'Open' : 'Closed'}
                          tone={open ? 'primary' : 'neutral'}
                          className="px-2 py-0.5"
                        />
                      </View>
                      <AppText variant="caption" tone="faint" className="mt-1">
                        {open ? 'Due' : 'Closed'} {formatDateShort(period.deadline)} ·{' '}
                        {formatMoney(period.defaultAmountMinor, period.currency)} default
                      </AppText>
                    </View>
                    <Ionicons name="chevron-forward" size={17} color={palette.inkFaint} />
                  </View>
                  <View className="mt-3.5">
                    <View className="mb-1.5 flex-row items-center justify-between">
                      <AppText variant="caption" tone="muted">
                        Collected
                      </AppText>
                      <AppText variant="captionStrong" className="text-[11px]">
                        {formatMoney(stats?.collectedTotalMinor ?? 0, period.currency)} /{' '}
                        {formatMoney(stats?.expectedTotalMinor ?? 0, period.currency)}
                      </AppText>
                    </View>
                    <ProgressBar
                      value={progress}
                      height={6}
                      barClassName={open ? 'bg-primary' : 'bg-ink-faint'}
                    />
                    <View className="mt-2 flex-row items-center gap-3">
                      <View className="flex-row items-center gap-1">
                        <View className="h-1.5 w-1.5 rounded-full bg-success" />
                        <AppText variant="caption" tone="faint" className="text-[10px]">
                          {stats?.paidCount ?? 0} paid
                        </AppText>
                      </View>
                      <View className="flex-row items-center gap-1">
                        <View className="h-1.5 w-1.5 rounded-full bg-warning" />
                        <AppText variant="caption" tone="faint" className="text-[10px]">
                          {stats?.partialCount ?? 0} partial
                        </AppText>
                      </View>
                      <View className="flex-row items-center gap-1">
                        <View className="h-1.5 w-1.5 rounded-full bg-danger" />
                        <AppText variant="caption" tone="faint" className="text-[10px]">
                          {(stats?.unpaidCount ?? 0) + (stats?.overdueCount ?? 0)} pending
                        </AppText>
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            })}
            {can('manageContributionPeriods') ? (
              <Button
                title="Create new period"
                variant="secondary"
                size="sm"
                leftIcon={<Ionicons name="add" size={17} color={palette.primaryDark} />}
                onPress={() => router.push('/periods/new')}
                className="mt-1"
              />
            ) : null}
          </View>
        ) : (
          <EmptyState
            className="mt-3"
            icon="calendar-outline"
            title="No collection periods yet"
            message={
              isAdmin
                ? 'Create a period to tell members exactly how much to contribute and by when.'
                : 'When your admin publishes a collection, it will show up here.'
            }
            actionLabel={isAdmin ? 'Create period' : undefined}
            onAction={isAdmin ? () => router.push('/periods/new') : undefined}
          />
        )}
      </View>

      <View className="mt-6 px-5">
        <Card className="flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-[15px] bg-ink">
            <Ionicons name="shield-checkmark" size={21} color="#FFFFFF" />
          </View>
          <View className="flex-1">
            <AppText variant="bodyStrong">Ledger reconciliation</AppText>
            <AppText variant="caption" tone="muted" className="mt-0.5">
              {wallet.transactionCount} entries · last sequence #{wallet.lastSequence}
            </AppText>
          </View>
          <Pressable
            onPress={() => setVerifyVisible(true)}
            className="rounded-full bg-primary-pale px-3 py-2 active:opacity-70"
          >
            <AppText variant="captionStrong" tone="primary" className="text-[11px]">
              Verify
            </AppText>
          </Pressable>
        </Card>
        <AppText variant="caption" tone="faint" className="mt-2 px-1 text-[10px]">
          Updated {formatRelativeTime(wallet.updatedAt)} · the ledger is append-only and never
          silently edited.
        </AppText>
      </View>

      <Sheet
        visible={verifyVisible}
        onClose={() => setVerifyVisible(false)}
        title="Verify hostel wallet"
        subtitle="We recalculate the balance from every permanent ledger entry."
      >
        {verifyQuery.isLoading ? (
          <LoadingView label="Recalculating the ledger…" />
        ) : verifyQuery.isError ? (
          <ErrorState
            message="The wallet could not be verified right now."
            onRetry={() => void verifyQuery.refetch()}
          />
        ) : verifyQuery.data ? (
          <View>
            <View
              className={`items-center rounded-[22px] p-5 ${
                verifyQuery.data.valid ? 'bg-success-soft/70' : 'bg-danger-soft/70'
              }`}
            >
              <View
                className={`mb-3 h-14 w-14 items-center justify-center rounded-full ${
                  verifyQuery.data.valid ? 'bg-success' : 'bg-danger'
                }`}
              >
                <Ionicons
                  name={verifyQuery.data.valid ? 'checkmark' : 'close'}
                  size={27}
                  color="#FFFFFF"
                />
              </View>
              <AppText variant="heading">
                {verifyQuery.data.valid ? 'Wallet is balanced' : 'Difference detected'}
              </AppText>
              <AppText variant="caption" tone="muted" align="center" className="mt-1">
                {verifyQuery.data.valid
                  ? 'The cached balance matches the full transaction ledger.'
                  : 'The cached balance does not match the ledger. Contact support before posting more entries.'}
              </AppText>
            </View>
            <View className="mt-4 gap-2 rounded-[18px] bg-canvas p-4">
              <View className="flex-row justify-between">
                <AppText variant="caption" tone="muted">
                  Cached balance
                </AppText>
                <AppText variant="captionStrong">
                  {formatMoney(verifyQuery.data.cachedBalanceMinor, currency)}
                </AppText>
              </View>
              <View className="flex-row justify-between">
                <AppText variant="caption" tone="muted">
                  Ledger balance
                </AppText>
                <AppText variant="captionStrong">
                  {formatMoney(verifyQuery.data.computedBalanceMinor, currency)}
                </AppText>
              </View>
              <View className="flex-row justify-between">
                <AppText variant="caption" tone="muted">
                  Difference
                </AppText>
                <AppText
                  variant="captionStrong"
                  tone={verifyQuery.data.differenceMinor === 0 ? 'success' : 'danger'}
                >
                  {formatMoney(verifyQuery.data.differenceMinor, currency)}
                </AppText>
              </View>
              <View className="flex-row justify-between">
                <AppText variant="caption" tone="muted">
                  Entries checked
                </AppText>
                <AppText variant="captionStrong">{verifyQuery.data.transactionCount}</AppText>
              </View>
            </View>
            <Button
              title="Check again"
              variant="secondary"
              className="mt-4"
              onPress={() => void verifyQuery.refetch()}
            />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
