import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { formatDateShort, formatMoney } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { IconButton } from '@/components/ui/button';
import { Badge, Card, ProgressBar } from '@/components/ui/misc';
import {
  EmptyState,
  ErrorState,
  refreshControlProps,
  Screen,
  ScreenSkeleton,
} from '@/components/ui/layout';
import { usePeriods } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

type PeriodFilter = 'ALL' | 'OPEN' | 'CLOSED';

export default function PeriodsScreen() {
  const router = useRouter();
  const { can, currency } = useActiveGroup();
  const query = usePeriods();
  const [filter, setFilter] = useState<PeriodFilter>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const periods = query.data ?? [];

  const filtered = useMemo(() => {
    return [...periods]
      .filter((period) => (filter === 'ALL' ? true : period.status === filter))
      .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
  }, [filter, periods]);

  const openTotal = periods.filter((period) => period.status === 'OPEN').length;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Screen
      scroll
      edges={['top']}
      contentContainerClassName="px-5 pb-10"
      refreshControl={refreshControlProps(refreshing, () => void refresh())}
    >
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-4">
          <AppText variant="caption" tone="primary" className="font-sans-bold uppercase tracking-[0.8px] text-[10px]">
            Collection calendar
          </AppText>
          <AppText variant="display" className="mt-1">
            Contribution periods
          </AppText>
          <AppText variant="caption" tone="muted" className="mt-1">
            {openTotal > 0
              ? `${openTotal} open collection${openTotal === 1 ? '' : 's'} · ${periods.length} total`
              : `${periods.length} collection${periods.length === 1 ? '' : 's'} recorded`}
          </AppText>
        </View>
        {can('manageContributionPeriods') ? (
          <IconButton name="add" variant="primary" onPress={() => router.push('/periods/new')} />
        ) : null}
      </View>

      <View className="mt-5 flex-row gap-2">
        {(
          [
            { label: 'All periods', value: 'ALL' },
            { label: 'Open', value: 'OPEN' },
            { label: 'Closed', value: 'CLOSED' },
          ] as Array<{ label: string; value: PeriodFilter }>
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

      {query.isLoading ? (
        <ScreenSkeleton rows={4} />
      ) : query.isError ? (
        <View className="mt-4">
          <ErrorState
            message={
              query.error instanceof Error
                ? query.error.message
                : 'Contribution periods could not be loaded.'
            }
            onRetry={() => void query.refetch()}
          />
        </View>
      ) : filtered.length === 0 ? (
        <View className="mt-4">
          <EmptyState
            icon="calendar-outline"
            title={filter === 'ALL' ? 'No collection periods yet' : `No ${filter.toLowerCase()} periods`}
            message={
              can('manageContributionPeriods')
                ? 'Create a period to set a fair expected share and a clear deadline for everyone.'
                : 'Your admin has not published this collection yet.'
            }
            actionLabel={can('manageContributionPeriods') ? 'Create a period' : undefined}
            onAction={
              can('manageContributionPeriods') ? () => router.push('/periods/new') : undefined
            }
          />
        </View>
      ) : (
        <View className="mt-4 gap-3">
          {filtered.map((period) => {
            const stats = period.stats;
            const progress =
              stats && stats.expectedTotalMinor > 0
                ? stats.collectedTotalMinor / stats.expectedTotalMinor
                : 0;
            const open = period.status === 'OPEN';
            const deadline = new Date(period.deadline);
            const overdue = open && deadline.getTime() < Date.now();
            return (
              <Pressable
                key={period.id}
                onPress={() => router.push(`/periods/${period.id}`)}
                className="rounded-[24px] border border-line/70 bg-white p-4 active:opacity-70"
              >
                <View className="flex-row items-start justify-between gap-3">
                  <View className="flex-1">
                    <View className="flex-row items-center gap-2">
                      <AppText variant="subtitle" numberOfLines={1} className="flex-shrink">
                        {period.title}
                      </AppText>
                      <Badge
                        label={open ? (overdue ? 'Overdue' : 'Open') : 'Closed'}
                        tone={open ? (overdue ? 'danger' : 'primary') : 'neutral'}
                        className="px-2 py-0.5"
                      />
                    </View>
                    <View className="mt-1.5 flex-row items-center gap-2">
                      <Ionicons name="calendar-outline" size={12} color={palette.inkFaint} />
                      <AppText variant="caption" tone="muted">
                        {formatDateShort(period.startsAt)} → {formatDateShort(period.deadline)}
                      </AppText>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={palette.inkFaint} />
                </View>

                <View className="mt-3.5">
                  <View className="mb-1.5 flex-row items-center justify-between">
                    <AppText variant="caption" tone="muted">
                      {formatMoney(stats?.collectedTotalMinor ?? 0, period.currency)} collected
                    </AppText>
                    <AppText variant="captionStrong" className="text-[11px]">
                      {Math.min(100, Math.round(progress * 100))}%
                    </AppText>
                  </View>
                  <ProgressBar
                    value={progress}
                    height={6}
                    barClassName={open ? (overdue ? 'bg-danger' : 'bg-primary') : 'bg-ink-faint'}
                  />
                </View>

                <View className="mt-3 flex-row items-center justify-between rounded-[14px] bg-canvas px-3 py-2.5">
                  <View className="flex-row items-center gap-1.5">
                    <View className="h-2 w-2 rounded-full bg-success" />
                    <AppText variant="caption" tone="muted">
                      {stats?.paidCount ?? 0} paid
                    </AppText>
                    <View className="ml-2 h-2 w-2 rounded-full bg-warning" />
                    <AppText variant="caption" tone="muted">
                      {stats?.partialCount ?? 0} partial
                    </AppText>
                    <View className="ml-2 h-2 w-2 rounded-full bg-danger" />
                    <AppText variant="caption" tone="muted">
                      {(stats?.unpaidCount ?? 0) + (stats?.overdueCount ?? 0)} due
                    </AppText>
                  </View>
                  <AppText variant="caption" tone="faint" className="text-[10px]">
                    {formatMoney(period.defaultAmountMinor, period.currency)} default
                  </AppText>
                </View>
              </Pressable>
            );
          })}

          {can('manageContributionPeriods') ? (
            <Pressable
              onPress={() => router.push('/periods/new')}
              className="flex-row items-center gap-2.5 rounded-[20px] border border-dashed border-primary/30 bg-primary-wash/60 p-4 active:opacity-70"
            >
              <View className="h-9 w-9 items-center justify-center rounded-full bg-primary-pale">
                <Ionicons name="add" size={18} color={palette.primary} />
              </View>
              <AppText variant="captionStrong" tone="primary">
                Start a new collection period
              </AppText>
            </Pressable>
          ) : null}
        </View>
      )}

      <Card className="mt-6 flex-row items-start gap-3 bg-lilac/50">
        <Ionicons name="information-circle-outline" size={18} color={palette.primary} />
        <AppText variant="caption" tone="muted" className="flex-1 leading-[18px]">
          Expected shares are calculated from each member's override or the period default. Partial
          payments count toward progress automatically. Default currency is {currency}.
        </AppText>
      </Card>
    </Screen>
  );
}
