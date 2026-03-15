import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import {
  CONTRIBUTION_PERIOD_TYPES,
  currencyInfo,
  formatMoney,
  fromMinor,
  parseMoneyToMinor,
  type ContributionPeriodType,
  type CreatePeriodInput,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button, IconButton } from '@/components/ui/button';
import { AmountInput, Input } from '@/components/ui/input';
import { Avatar, Badge, InfoBanner, Sheet, toast } from '@/components/ui/misc';
import { DateField } from '@/components/ui/pickers';
import { Screen } from '@/components/ui/layout';
import { periodApi } from '@/api/finance';
import { getErrorMessage } from '@/lib/api';
import { invalidateGroupData } from '@/lib/query';
import { useMembers } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

const typeLabels: Record<ContributionPeriodType, string> = {
  MONTHLY: 'Monthly',
  WEEKLY: 'Weekly',
  CUSTOM: 'Custom',
  ONE_TIME: 'One-time',
};

function defaultDeadline(startsAt: string, day: number): string {
  const start = new Date(startsAt);
  let candidate = new Date(start.getFullYear(), start.getMonth(), Math.min(day, 28), 21, 0, 0, 0);
  if (candidate.getTime() < start.getTime()) {
    candidate = new Date(start.getFullYear(), start.getMonth() + 1, Math.min(day, 28), 21, 0, 0, 0);
  }
  return candidate.toISOString();
}

function dateLabel(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

export default function NewPeriodScreen() {
  const router = useRouter();
  const { groupId, group, currency, can } = useActiveGroup();
  const membersQuery = useMembers();
  const members = (membersQuery.data ?? []).filter((member) => member.status === 'ACTIVE');
  const symbol = currencyInfo(currency).symbol;
  const initialStart = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0).toISOString();
  }, []);
  const defaultMonthly = group?.settings.monthlyContributionMinor ?? 0;
  const initialAmount =
    defaultMonthly > 0
      ? Number.isInteger(fromMinor(defaultMonthly, currency))
        ? String(fromMinor(defaultMonthly, currency))
        : fromMinor(defaultMonthly, currency).toFixed(2)
      : '';
  const initialTitle = new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const [title, setTitle] = useState(`${initialTitle} contribution`);
  const [amount, setAmount] = useState(initialAmount);
  const [periodType, setPeriodType] = useState<ContributionPeriodType>('MONTHLY');
  const [startsAt, setStartsAt] = useState(initialStart);
  const [deadline, setDeadline] = useState(
    defaultDeadline(initialStart, group?.settings.contributionDeadlineDay ?? 10),
  );
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [notifyMembers, setNotifyMembers] = useState(true);
  const [overrideMemberId, setOverrideMemberId] = useState<string | null>(null);
  const [overrideAmount, setOverrideAmount] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ title?: string; amount?: string; deadline?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  const overrideMember = members.find((member) => member.userId === overrideMemberId) ?? null;
  const defaultMinor = parseMoneyToMinor(amount, currency) ?? 0;
  const expectedTotal = members.reduce(
    (total, member) => total + (overrides[member.userId] ?? defaultMinor),
    0,
  );

  const mutation = useMutation({
    mutationFn: (input: CreatePeriodInput) => periodApi.create(groupId, input),
    onSuccess: async (period) => {
      await invalidateGroupData(groupId);
      toast.success('Contribution period published.');
      router.replace(`/periods/${period.id}`);
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  });

  const openOverride = (memberId: string) => {
    setOverrideMemberId(memberId);
    const existing = overrides[memberId];
    if (existing !== undefined) {
      setOverrideAmount(
        Number.isInteger(fromMinor(existing, currency))
          ? String(fromMinor(existing, currency))
          : fromMinor(existing, currency).toFixed(2),
      );
    } else if (defaultMinor > 0) {
      setOverrideAmount(
        Number.isInteger(fromMinor(defaultMinor, currency))
          ? String(fromMinor(defaultMinor, currency))
          : fromMinor(defaultMinor, currency).toFixed(2),
      );
    } else {
      setOverrideAmount('');
    }
    setOverrideError(null);
  };

  const saveOverride = () => {
    if (!overrideMemberId) return;
    const minor = parseMoneyToMinor(overrideAmount, currency, { allowZero: true });
    if (minor === null) {
      setOverrideError('Enter a valid amount. Zero means the member is exempt.');
      return;
    }
    setOverrides((current) => ({ ...current, [overrideMemberId]: minor }));
    setOverrideMemberId(null);
    setOverrideAmount('');
  };

  const submit = () => {
    setFormError(null);
    const nextErrors: typeof errors = {};
    if (title.trim().length < 2) nextErrors.title = 'Give this collection a clear title.';
    if (!defaultMinor) nextErrors.amount = 'Enter an expected amount greater than zero.';
    if (new Date(deadline).getTime() < new Date(startsAt).getTime()) {
      nextErrors.deadline = 'The deadline must be on or after the start date.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !defaultMinor) return;

    const payload: CreatePeriodInput = {
      title: title.trim(),
      defaultAmountMinor: defaultMinor,
      periodType,
      startsAt,
      deadline,
      notifyMembers,
      overrides: Object.entries(overrides).map(([memberId, amountMinor]) => ({
        memberId,
        amountMinor,
      })),
    };
    mutation.mutate(payload);
  };

  if (!can('manageContributionPeriods')) {
    return (
      <Screen scroll edges={['top', 'bottom']} contentContainerClassName="px-5 pb-8">
        <IconButton name="close" variant="white" className="border border-line" onPress={() => router.back()} />
        <View className="mt-8">
          <InfoBanner
            tone="danger"
            icon="lock-closed-outline"
            title="Admin permission required"
            message="Only owners and admins can create contribution periods."
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll keyboard edges={['top', 'bottom']} contentContainerClassName="px-5 pb-8">
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-4">
          <AppText variant="caption" tone="primary" className="font-sans-bold uppercase tracking-[0.8px] text-[10px]">
            {group?.name ?? 'Hostel'} · New collection
          </AppText>
          <AppText variant="display" className="mt-1">
            Contribution period
          </AppText>
          <AppText variant="caption" tone="muted" className="mt-1">
            Set a fair expected share, a clear deadline and optional per-member amounts.
          </AppText>
        </View>
        <IconButton name="close" variant="white" className="border border-line" onPress={() => router.back()} />
      </View>

      <View className="mt-6 gap-4">
        {formError ? (
          <InfoBanner
            tone="danger"
            icon="alert-circle-outline"
            title="Period not created"
            message={formError}
          />
        ) : null}

        <Input
          label="Collection title"
          placeholder="e.g. December 2026 contribution"
          value={title}
          maxLength={80}
          onChangeText={(value) => {
            setTitle(value);
            setErrors((current) => ({ ...current, title: undefined }));
          }}
          error={errors.title}
        />

        <AmountInput
          value={amount}
          onChangeText={(value) => {
            setAmount(value);
            setErrors((current) => ({ ...current, amount: undefined }));
          }}
          currency={currency}
          symbol={symbol}
          label={`Expected share per member (${currency})`}
          error={errors.amount}
        />

        <View>
          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Period type
          </AppText>
          <View className="flex-row flex-wrap gap-2">
            {CONTRIBUTION_PERIOD_TYPES.map((type) => {
              const active = periodType === type;
              return (
                <Pressable
                  key={type}
                  onPress={() => setPeriodType(type)}
                  className={cn(
                    'rounded-full border px-3.5 py-2 active:opacity-70',
                    active ? 'border-primary bg-primary-pale' : 'border-line bg-white',
                  )}
                >
                  <AppText variant="captionStrong" tone={active ? 'primary' : 'muted'} className="text-[11px]">
                    {typeLabels[type]}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="flex-row gap-3">
          <View className="flex-1">
            <DateField
              label="Starts"
              value={startsAt}
              onChange={(value) => {
                if (!value) return;
                setStartsAt(value);
                if (new Date(deadline).getTime() < new Date(value).getTime()) {
                  setDeadline(defaultDeadline(value, group?.settings.contributionDeadlineDay ?? 10));
                }
              }}
            />
          </View>
          <View className="flex-1">
            <DateField
              label="Deadline"
              value={deadline}
              onChange={(value) => {
                if (value) setDeadline(value);
              }}
              minimumDate={new Date(startsAt)}
              error={errors.deadline}
            />
          </View>
        </View>

        <View className="rounded-[22px] border border-line/70 bg-white p-4">
          <View className="flex-row items-center justify-between">
            <View className="flex-1">
              <AppText variant="bodyStrong">Expected collection</AppText>
              <AppText variant="caption" tone="muted" className="mt-0.5">
                {members.length} active member{members.length === 1 ? '' : 's'} ·{' '}
                {formatMoney(defaultMinor, currency)} default share
              </AppText>
            </View>
            <AppText variant="heading" className="text-[20px]">
              {formatMoney(expectedTotal, currency)}
            </AppText>
          </View>
          <View className="mt-3 flex-row items-center gap-1.5">
            <Ionicons name="calendar-outline" size={13} color={palette.inkFaint} />
            <AppText variant="caption" tone="faint" className="text-[10px]">
              Due {dateLabel(deadline)}
            </AppText>
            {Object.keys(overrides).length > 0 ? (
              <Badge
                label={`${Object.keys(overrides).length} custom`}
                tone="warning"
                className="ml-1 px-2 py-0.5"
              />
            ) : null}
          </View>
        </View>

        <View>
          <View className="mb-2 flex-row items-center justify-between">
            <AppText variant="captionStrong" tone="muted">
              Custom member amounts
            </AppText>
            <Badge label="Optional" tone="neutral" className="px-2 py-0.5" />
          </View>
          <View className="overflow-hidden rounded-[22px] border border-line/70 bg-white px-4">
            {members.map((member, index) => {
              const custom = overrides[member.userId];
              const effective = custom !== undefined ? custom : defaultMinor;
              return (
                <View key={member.id}>
                  <Pressable
                    onPress={() => openOverride(member.userId)}
                    className="flex-row items-center gap-3 py-3 active:opacity-60"
                  >
                    <Avatar name={member.nickname || member.name} uri={member.avatarUrl} size={38} />
                    <View className="flex-1">
                      <AppText variant="bodyStrong" numberOfLines={1}>
                        {member.nickname || member.name}
                      </AppText>
                      <AppText variant="caption" tone="faint" className="mt-0.5">
                        {custom !== undefined
                          ? custom === 0
                            ? 'Exempt from this period'
                            : 'Custom amount'
                          : 'Default share'}
                      </AppText>
                    </View>
                    <AppText variant="captionStrong" tone={custom !== undefined ? 'primary' : 'muted'}>
                      {custom === 0 ? 'Exempt' : formatMoney(effective, currency)}
                    </AppText>
                    <Ionicons name="create-outline" size={15} color={palette.inkFaint} />
                  </Pressable>
                  {index < members.length - 1 ? <View className="ml-[50px] h-px bg-line/80" /> : null}
                </View>
              );
            })}
            {!members.length ? (
              <AppText variant="caption" tone="muted" className="py-4" align="center">
                {membersQuery.isLoading ? 'Loading members…' : 'No active members yet.'}
              </AppText>
            ) : null}
          </View>
        </View>

        <Pressable
          onPress={() => setNotifyMembers((current) => !current)}
          className="flex-row items-center gap-3 rounded-[20px] border border-line/70 bg-white p-4 active:opacity-70"
        >
          <View className="h-10 w-10 items-center justify-center rounded-[13px] bg-primary-pale">
            <Ionicons name="notifications-outline" size={19} color={palette.primary} />
          </View>
          <View className="flex-1">
            <AppText variant="bodyStrong">Notify members</AppText>
            <AppText variant="caption" tone="muted" className="mt-0.5">
              Send an in-app alert when this period opens.
            </AppText>
          </View>
          <View
            className={cn(
              'h-7 w-12 justify-center rounded-full px-1',
              notifyMembers ? 'bg-primary' : 'bg-line',
            )}
          >
            <View
              className={cn(
                'h-5 w-5 rounded-full bg-white',
                notifyMembers ? 'self-end' : 'self-start',
              )}
            />
          </View>
        </Pressable>

        <InfoBanner
          tone="primary"
          icon="people-outline"
          title="Every member can see progress"
          message="Members see their own expected share, paid amount and remaining balance. Only owners and admins can edit this period."
        />

        <Button
          title="Publish contribution period"
          size="lg"
          loading={mutation.isPending}
          onPress={submit}
          leftIcon={
            mutation.isPending ? undefined : (
              <Ionicons name="megaphone-outline" size={18} color="#FFFFFF" />
            )
          }
        />
      </View>

      <Sheet
        visible={Boolean(overrideMemberId)}
        onClose={() => {
          setOverrideMemberId(null);
          setOverrideAmount('');
          setOverrideError(null);
        }}
        title={overrideMember ? `Amount for ${overrideMember.nickname || overrideMember.name}` : 'Custom amount'}
        subtitle="This only affects the selected contribution period."
      >
        <View>
          <AmountInput
            value={overrideAmount}
            onChangeText={(value) => {
              setOverrideAmount(value);
              setOverrideError(null);
            }}
            currency={currency}
            symbol={symbol}
            label={`Expected share (${currency})`}
            error={overrideError ?? undefined}
          />
          <View className="mt-3 flex-row gap-2">
            <Pressable
              onPress={() => {
                if (!overrideMemberId) return;
                setOverrides((current) => ({ ...current, [overrideMemberId]: 0 }));
                setOverrideMemberId(null);
                setOverrideAmount('');
              }}
              className="flex-1 items-center justify-center rounded-[16px] bg-warning-soft py-3 active:opacity-70"
            >
              <AppText variant="captionStrong" tone="warning">
                Mark as exempt
              </AppText>
            </Pressable>
            <Pressable
              onPress={() => {
                if (!overrideMemberId) return;
                setOverrides((current) => {
                  const next = { ...current };
                  delete next[overrideMemberId];
                  return next;
                });
                setOverrideMemberId(null);
                setOverrideAmount('');
              }}
              className="flex-1 items-center justify-center rounded-[16px] border border-line bg-white py-3 active:opacity-70"
            >
              <AppText variant="captionStrong" tone="muted">
                Use default
              </AppText>
            </Pressable>
          </View>
          <Button title="Save custom amount" className="mt-4" onPress={saveOverride} />
        </View>
      </Sheet>
    </Screen>
  );
}
