import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { TransactionDTO, TransactionType } from '@hostelmate/shared';
import { formatDate, isSameDay } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { IconButton } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState, Screen, ScreenSkeleton } from '@/components/ui/layout';
import { Badge, SegmentedControl, Sheet } from '@/components/ui/misc';
import { TransactionRow } from '@/components/data-rows';
import { useTransactions } from '@/hooks/queries';
import type { TransactionListFilters } from '@/api/finance';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

type DirectionFilter = 'ALL' | 'IN' | 'OUT';
type DatePreset = 'all' | 'month' | 'last30';
type SortOption = 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';

interface AppliedFilters {
  type?: TransactionType;
  sort: SortOption;
  datePreset: DatePreset;
}

const defaultFilters: AppliedFilters = {
  sort: 'newest',
  datePreset: 'all',
};

const typeOptions: Array<{ label: string; value: TransactionType | undefined; icon: React.ComponentProps<typeof Ionicons>['name'] }> = [
  { label: 'All types', value: undefined, icon: 'apps-outline' },
  { label: 'Contributions', value: 'CONTRIBUTION', icon: 'arrow-down' },
  { label: 'Expenses', value: 'EXPENSE', icon: 'arrow-up' },
  { label: 'Adjustments', value: 'ADJUSTMENT', icon: 'swap-vertical' },
  { label: 'Reversals', value: 'REVERSAL', icon: 'return-down-back' },
];

const sortOptions: Array<{ label: string; value: SortOption }> = [
  { label: 'Newest first', value: 'newest' },
  { label: 'Oldest first', value: 'oldest' },
  { label: 'Highest amount', value: 'amount_desc' },
  { label: 'Lowest amount', value: 'amount_asc' },
];

const dateOptions: Array<{ label: string; value: DatePreset }> = [
  { label: 'Any time', value: 'all' },
  { label: 'This month', value: 'month' },
  { label: 'Last 30 days', value: 'last30' },
];

function dayTitle(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  if (isSameDay(date)) return 'Today';
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameDay(date, yesterday)) return 'Yesterday';
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(date);
}

function dayKey(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'unknown';
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function FilterChip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  return (
    <Pressable
      onPress={onPress}
      className={cn(
        'flex-row items-center gap-1.5 rounded-full border px-3 py-2 active:opacity-70',
        selected ? 'border-primary bg-primary-pale' : 'border-line bg-white',
      )}
    >
      {icon ? (
        <Ionicons name={icon} size={13} color={selected ? palette.primary : palette.inkMuted} />
      ) : null}
      <AppText variant="captionStrong" tone={selected ? 'primary' : 'muted'} className="text-[11px]">
        {label}
      </AppText>
    </Pressable>
  );
}

export default function TransactionsScreen() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [direction, setDirection] = useState<DirectionFilter>('ALL');
  const [applied, setApplied] = useState<AppliedFilters>(defaultFilters);
  const [draft, setDraft] = useState<AppliedFilters>(defaultFilters);
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 320);
    return () => clearTimeout(timer);
  }, [search]);

  const queryFilters = useMemo<TransactionListFilters>(() => {
    const next: TransactionListFilters = {
      sort: applied.sort,
      ...(debouncedSearch ? { q: debouncedSearch } : {}),
      ...(direction === 'ALL' ? {} : { direction }),
      ...(applied.type ? { type: applied.type } : {}),
    };
    if (applied.datePreset === 'month') {
      const now = new Date();
      next.from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      next.to = now.toISOString();
    } else if (applied.datePreset === 'last30') {
      next.from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      next.to = new Date().toISOString();
    }
    return next;
  }, [applied, debouncedSearch, direction]);

  const transactions = useTransactions(queryFilters, 20);
  const items = transactions.items;

  const sections = useMemo(() => {
    const groups = new Map<string, { title: string; data: TransactionDTO[] }>();
    for (const transaction of items) {
      const key = dayKey(transaction.occurredAt);
      const existing = groups.get(key);
      if (existing) existing.data.push(transaction);
      else groups.set(key, { title: dayTitle(transaction.occurredAt), data: [transaction] });
    }
    return Array.from(groups.values());
  }, [items]);

  const activeFilterCount =
    (applied.type ? 1 : 0) +
    (applied.sort !== 'newest' ? 1 : 0) +
    (applied.datePreset !== 'all' ? 1 : 0);
  const total = transactions.data?.pages[0]?.meta.total ?? items.length;

  const openFilters = () => {
    setDraft(applied);
    setFilterOpen(true);
  };

  const applyFilters = () => {
    setApplied(draft);
    setFilterOpen(false);
  };

  const clearAll = () => {
    setSearch('');
    setDirection('ALL');
    setApplied(defaultFilters);
    setDraft(defaultFilters);
  };

  const header = (
    <View className="px-5 pt-2">
      <View className="flex-row items-start justify-between">
        <View>
          <AppText variant="caption" tone="primary" className="font-sans-bold uppercase tracking-[0.8px] text-[10px]">
            Permanent ledger
          </AppText>
          <AppText variant="display" className="mt-1">
            Transactions
          </AppText>
          <AppText variant="caption" tone="muted" className="mt-1">
            {total} entr{total === 1 ? 'y' : 'ies'} · every movement stays traceable
          </AppText>
        </View>
        <IconButton
          name="bar-chart-outline"
          variant="white"
          className="border border-line"
          onPress={() => router.push('/reports')}
        />
      </View>

      <View className="mt-5 flex-row items-center gap-2.5">
        <View className="flex-1">
          <Input
            placeholder="Search description, reference or member"
            autoCapitalize="none"
            autoCorrect={false}
            value={search}
            onChangeText={setSearch}
            leftIcon={<Ionicons name="search-outline" size={18} color={palette.inkFaint} />}
            rightElement={
              search ? (
                <Pressable
                  onPress={() => setSearch('')}
                  className="h-8 w-8 items-center justify-center active:opacity-60"
                >
                  <Ionicons name="close-circle" size={17} color={palette.inkFaint} />
                </Pressable>
              ) : undefined
            }
          />
        </View>
        <Pressable
          onPress={openFilters}
          className={cn(
            'h-[54px] w-[54px] items-center justify-center rounded-[18px] border active:opacity-70',
            activeFilterCount > 0 ? 'border-primary bg-primary' : 'border-line bg-white',
          )}
        >
          <Ionicons
            name="options-outline"
            size={21}
            color={activeFilterCount > 0 ? '#FFFFFF' : palette.ink}
          />
          {activeFilterCount > 0 ? (
            <View className="absolute -right-1 -top-1 h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-canvas bg-warning px-1">
              <AppText tone="white" className="font-sans-bold text-[9px] leading-[12px]">
                {activeFilterCount}
              </AppText>
            </View>
          ) : null}
        </Pressable>
      </View>

      <View className="mt-3">
        <SegmentedControl<DirectionFilter>
          options={[
            { label: 'All activity', value: 'ALL' },
            { label: 'Money in', value: 'IN' },
            { label: 'Money out', value: 'OUT' },
          ]}
          value={direction}
          onChange={setDirection}
        />
      </View>

      {applied.type || applied.datePreset !== 'all' ? (
        <View className="mt-3 flex-row flex-wrap gap-2">
          {applied.type ? (
            <Pressable
              onPress={() => setApplied((current) => ({ ...current, type: undefined }))}
              className="flex-row items-center gap-1 rounded-full bg-primary-pale px-3 py-1.5 active:opacity-70"
            >
              <AppText variant="caption" tone="primary" className="text-[10px]">
                {typeOptions.find((option) => option.value === applied.type)?.label}
              </AppText>
              <Ionicons name="close" size={12} color={palette.primaryDark} />
            </Pressable>
          ) : null}
          {applied.datePreset !== 'all' ? (
            <Pressable
              onPress={() => setApplied((current) => ({ ...current, datePreset: 'all' }))}
              className="flex-row items-center gap-1 rounded-full bg-primary-pale px-3 py-1.5 active:opacity-70"
            >
              <AppText variant="caption" tone="primary" className="text-[10px]">
                {dateOptions.find((option) => option.value === applied.datePreset)?.label}
              </AppText>
              <Ionicons name="close" size={12} color={palette.primaryDark} />
            </Pressable>
          ) : null}
          <Pressable onPress={clearAll} className="justify-center px-1 active:opacity-60">
            <AppText variant="captionStrong" tone="muted" className="text-[10px]">
              Clear all
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  if (transactions.isLoading) {
    return (
      <Screen scroll bottomPadding={128}>
        {header}
        <ScreenSkeleton rows={5} />
      </Screen>
    );
  }

  if (transactions.isError) {
    return (
      <Screen scroll bottomPadding={128}>
        {header}
        <View className="mt-6 px-5">
          <ErrorState
            message={
              transactions.error instanceof Error
                ? transactions.error.message
                : 'The ledger could not be loaded.'
            }
            onRetry={() => void transactions.refetch()}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 132, paddingTop: 14 }}
        onEndReachedThreshold={0.35}
        onEndReached={() => {
          if (transactions.hasNextPage && !transactions.isFetchingNextPage) {
            void transactions.fetchNextPage();
          }
        }}
        refreshing={transactions.isRefetching && !transactions.isFetchingNextPage}
        onRefresh={() => void transactions.refetch()}
        renderSectionHeader={({ section }) => (
          <View className="mb-2 mt-3 flex-row items-center gap-2">
            <AppText variant="captionStrong" tone="muted" className="text-[11px]">
              {section.title}
            </AppText>
            <View className="h-px flex-1 bg-line" />
          </View>
        )}
        renderItem={({ item }) => (
          <View className="mb-2 rounded-[20px] border border-line/60 bg-white px-3">
            <TransactionRow
              transaction={item}
              onPress={() => router.push(`/transaction/${item.id}`)}
            />
          </View>
        )}
        ListEmptyComponent={
          <View className="pt-6">
            <EmptyState
              icon="search-outline"
              title="No transactions found"
              message={
                activeFilterCount > 0 || debouncedSearch
                  ? 'Try changing the search or clearing some filters.'
                  : 'New contributions and expenses will appear in the ledger.'
              }
              actionLabel={activeFilterCount > 0 || debouncedSearch ? 'Clear filters' : undefined}
              onAction={clearAll}
            />
          </View>
        }
        ListFooterComponent={
          transactions.isFetchingNextPage ? (
            <View className="flex-row items-center justify-center gap-2 py-5">
              <ActivityIndicator color={palette.primary} size="small" />
              <AppText variant="caption" tone="muted">
                Loading more entries…
              </AppText>
            </View>
          ) : items.length > 0 ? (
            <View className="items-center gap-1 py-5">
              <Ionicons name="shield-checkmark-outline" size={14} color={palette.inkFaint} />
              <AppText variant="caption" tone="faint" className="text-[10px]">
                End of the loaded ledger
              </AppText>
            </View>
          ) : undefined
        }
      />

      <Sheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filter the ledger"
        subtitle="Narrow down transactions without changing any records."
        scroll
      >
        <View>
          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Transaction type
          </AppText>
          <View className="flex-row flex-wrap gap-2">
            {typeOptions.map((option) => (
              <FilterChip
                key={option.label}
                label={option.label}
                icon={option.icon}
                selected={draft.type === option.value}
                onPress={() => setDraft((current) => ({ ...current, type: option.value }))}
              />
            ))}
          </View>

          <AppText variant="captionStrong" tone="muted" className="mb-2 mt-6">
            Date range
          </AppText>
          <View className="flex-row flex-wrap gap-2">
            {dateOptions.map((option) => (
              <FilterChip
                key={option.value}
                label={option.label}
                selected={draft.datePreset === option.value}
                onPress={() => setDraft((current) => ({ ...current, datePreset: option.value }))}
              />
            ))}
          </View>

          <AppText variant="captionStrong" tone="muted" className="mb-2 mt-6">
            Sort order
          </AppText>
          <View className="flex-row flex-wrap gap-2">
            {sortOptions.map((option) => (
              <FilterChip
                key={option.value}
                label={option.label}
                selected={draft.sort === option.value}
                onPress={() => setDraft((current) => ({ ...current, sort: option.value }))}
              />
            ))}
          </View>

          <View className="mt-7 flex-row gap-3">
            <Pressable
              onPress={() => setDraft(defaultFilters)}
              className="h-[52px] flex-1 items-center justify-center rounded-[18px] border border-line bg-white active:opacity-70"
            >
              <AppText variant="bodyStrong">Reset</AppText>
            </Pressable>
            <Pressable
              onPress={applyFilters}
              className="h-[52px] flex-[1.4] items-center justify-center rounded-[18px] bg-primary active:opacity-80"
            >
              <AppText variant="bodyStrong" tone="white">
                Apply filters
              </AppText>
            </Pressable>
          </View>
        </View>
      </Sheet>
    </Screen>
  );
}
