import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  currencyInfo,
  formatMoney,
  fromMinor,
  parseMoneyToMinor,
  type ContributionPeriodDTO,
  type MemberDTO,
  type PaymentMethod,
  type RecordContributionInput,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button, IconButton } from '@/components/ui/button';
import { AmountInput, Input } from '@/components/ui/input';
import { Avatar, Badge, InfoBanner, ListRow, Sheet, toast } from '@/components/ui/misc';
import { DateField } from '@/components/ui/pickers';
import { Screen } from '@/components/ui/layout';
import { ReceiptPicker } from '@/components/receipt-picker';
import { contributionApi } from '@/api/finance';
import { getErrorMessage } from '@/lib/api';
import { invalidateGroupData } from '@/lib/query';
import { useMembers, usePeriods } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

function plainAmount(minor: number, currency: string): string {
  const value = fromMinor(minor, currency);
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export default function AddContributionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ memberId?: string; periodId?: string }>();
  const { groupId, group, membership, currency, can } = useActiveGroup();
  const membersQuery = useMembers();
  const periodsQuery = usePeriods();
  const members = (membersQuery.data ?? []).filter((member) => member.status === 'ACTIVE');
  const periods = periodsQuery.data ?? [];
  const openPeriods = periods.filter((period) => period.status === 'OPEN');

  const [memberId, setMemberId] = useState<string | null>(null);
  const [periodId, setPeriodId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [description, setDescription] = useState('');
  const [occurredAt, setOccurredAt] = useState<string>(new Date().toISOString());
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [memberSheet, setMemberSheet] = useState(false);
  const [periodSheet, setPeriodSheet] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ member?: string; amount?: string }>({});
  const periodInitialized = useRef(false);

  const selectedMember = members.find((member) => member.userId === memberId) ?? null;
  const selectedPeriod = openPeriods.find((period) => period.id === periodId) ?? null;
  const symbol = currencyInfo(currency).symbol;

  useEffect(() => {
    if (memberId || !members.length) return;
    const requested = params.memberId
      ? members.find((member) => member.userId === params.memberId)
      : null;
    const self = members.find((member) => member.userId === membership?.userId);
    setMemberId(requested?.userId ?? self?.userId ?? members[0]?.userId ?? null);
  }, [memberId, members, membership?.userId, params.memberId]);

  useEffect(() => {
    if (periodInitialized.current || periodsQuery.isLoading) return;
    periodInitialized.current = true;
    const requested = params.periodId
      ? openPeriods.find((period) => period.id === params.periodId)
      : null;
    const newestOpen = [...openPeriods].sort(
      (a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
    )[0];
    setPeriodId(requested?.id ?? newestOpen?.id ?? null);
  }, [openPeriods, params.periodId, periodsQuery.isLoading]);

  const remainingMinor = useMemo(() => {
    if (!selectedMember || !selectedPeriod) return 0;
    if (selectedMember.stats.periodId !== selectedPeriod.id) return 0;
    return Math.max(0, selectedMember.stats.remainingMinor);
  }, [selectedMember, selectedPeriod]);

  const mutation = useMutation({
    mutationFn: (input: RecordContributionInput) => contributionApi.record(groupId, input),
    onSuccess: async (result) => {
      await invalidateGroupData(groupId);
      toast.success(
        result.replayed
          ? 'This contribution was already recorded — duplicate prevented.'
          : 'Contribution posted to the hostel ledger.',
      );
      router.back();
    },
    onError: (error) => {
      setFormError(getErrorMessage(error));
    },
  });

  const submit = () => {
    setFormError(null);
    const nextErrors: { member?: string; amount?: string } = {};
    if (!memberId) nextErrors.member = 'Choose the member who paid.';
    const amountMinor = parseMoneyToMinor(amount, currency);
    if (!amountMinor) nextErrors.amount = 'Enter an amount greater than zero.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !amountMinor || !memberId) return;

    const payload: RecordContributionInput = {
      memberId,
      amountMinor,
      paymentMethod: method,
      occurredAt,
      ...(periodId ? { periodId } : { periodId: null }),
      ...(description.trim() ? { description: description.trim() } : {}),
      ...(receiptUrl ? { receiptUrl } : {}),
    };
    mutation.mutate(payload);
  };

  if (!can('recordContribution')) {
    return (
      <Screen scroll edges={['top', 'bottom']} contentContainerClassName="px-5 pb-8">
        <IconButton
          name="close"
          variant="white"
          className="border border-line"
          onPress={() => router.back()}
        />
        <View className="mt-8">
          <InfoBanner
            tone="danger"
            icon="lock-closed-outline"
            title="Admin permission required"
            message="Only owners and admins can record contributions. Members can submit a payment proof instead."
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
            {group?.name ?? 'Hostel'} · Money in
          </AppText>
          <AppText variant="display" className="mt-1">
            Record contribution
          </AppText>
          <AppText variant="caption" tone="muted" className="mt-1">
            Log a full or partial payment from a member.
          </AppText>
        </View>
        <IconButton
          name="close"
          variant="white"
          className="border border-line"
          onPress={() => router.back()}
        />
      </View>

      <View className="mt-6 gap-4">
        {formError ? (
          <InfoBanner
            tone="danger"
            icon="alert-circle-outline"
            title="Contribution not recorded"
            message={formError}
          />
        ) : null}

        <View>
          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Paid by
          </AppText>
          <Pressable
            onPress={() => setMemberSheet(true)}
            className={cn(
              'flex-row items-center gap-3 rounded-[18px] border bg-white p-3 active:opacity-70',
              errors.member ? 'border-danger' : 'border-line',
            )}
          >
            {selectedMember ? (
              <>
                <Avatar
                  name={selectedMember.nickname || selectedMember.name}
                  uri={selectedMember.avatarUrl}
                  size={40}
                />
                <View className="flex-1">
                  <AppText variant="bodyStrong" numberOfLines={1}>
                    {selectedMember.nickname || selectedMember.name}
                  </AppText>
                  <AppText variant="caption" tone="faint" className="mt-0.5">
                    @{selectedMember.username}
                  </AppText>
                </View>
              </>
            ) : (
              <>
                <View className="h-10 w-10 items-center justify-center rounded-full bg-primary-pale">
                  <Ionicons name="person-outline" size={19} color={palette.primary} />
                </View>
                <AppText variant="body" tone="faint" className="flex-1">
                  {membersQuery.isLoading ? 'Loading members…' : 'Choose a member'}
                </AppText>
              </>
            )}
            <Ionicons name="chevron-down" size={16} color={palette.inkFaint} />
          </Pressable>
          {errors.member ? (
            <AppText variant="caption" tone="danger" className="ml-1 mt-1.5">
              {errors.member}
            </AppText>
          ) : null}
        </View>

        <View>
          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Contribution period
          </AppText>
          <Pressable
            onPress={() => setPeriodSheet(true)}
            className="flex-row items-center gap-3 rounded-[18px] border border-line bg-white p-3.5 active:opacity-70"
          >
            <View className="h-10 w-10 items-center justify-center rounded-[13px] bg-primary-pale">
              <Ionicons name="calendar-outline" size={19} color={palette.primary} />
            </View>
            <View className="flex-1">
              <AppText variant="bodyStrong" numberOfLines={1}>
                {selectedPeriod ? selectedPeriod.title : 'Standalone contribution'}
              </AppText>
              <AppText variant="caption" tone="faint" className="mt-0.5">
                {selectedPeriod
                  ? `Due ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(selectedPeriod.deadline))}`
                  : 'Not linked to a collection period'}
              </AppText>
            </View>
            <Ionicons name="chevron-down" size={16} color={palette.inkFaint} />
          </Pressable>
        </View>

        <View>
          <AmountInput
            value={amount}
            onChangeText={(value) => {
              setAmount(value);
              setErrors((current) => ({ ...current, amount: undefined }));
            }}
            currency={currency}
            symbol={symbol}
            label={`Amount received (${currency})`}
            error={errors.amount}
          />
          {remainingMinor > 0 ? (
            <Pressable
              onPress={() => setAmount(plainAmount(remainingMinor, currency))}
              className="mt-2 flex-row items-center gap-1.5 self-start rounded-full bg-warning-soft px-3 py-1.5 active:opacity-70"
            >
              <Ionicons name="sparkles-outline" size={12} color={palette.warningDark} />
              <AppText variant="captionStrong" tone="warning" className="text-[10px]">
                Use remaining {formatMoney(remainingMinor, currency)}
              </AppText>
            </Pressable>
          ) : null}
          {selectedMember && selectedMember.stats.expectedMinor > 0 ? (
            <AppText variant="caption" tone="faint" className="ml-1 mt-2 text-[10px]">
              Paid so far: {formatMoney(selectedMember.stats.paidMinor, currency)} of{' '}
              {formatMoney(selectedMember.stats.expectedMinor, currency)}
            </AppText>
          ) : null}
        </View>

        <View>
          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Payment method
          </AppText>
          <View className="flex-row flex-wrap gap-2">
            {PAYMENT_METHODS.map((paymentMethod) => {
              const active = method === paymentMethod;
              return (
                <Pressable
                  key={paymentMethod}
                  onPress={() => setMethod(paymentMethod)}
                  className={cn(
                    'rounded-full border px-3.5 py-2 active:opacity-70',
                    active ? 'border-primary bg-primary-pale' : 'border-line bg-white',
                  )}
                >
                  <AppText
                    variant="captionStrong"
                    tone={active ? 'primary' : 'muted'}
                    className="text-[11px]"
                  >
                    {PAYMENT_METHOD_LABELS[paymentMethod]}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <DateField
          label="Payment date"
          value={occurredAt}
          onChange={(value) => {
            if (value) setOccurredAt(value);
          }}
          maximumDate={new Date()}
          hint="Use the date the money actually changed hands."
        />

        <Input
          label="Note (optional)"
          placeholder="e.g. October share, part payment"
          multiline
          maxLength={300}
          value={description}
          onChangeText={setDescription}
        />

        <ReceiptPicker
          value={receiptUrl}
          onChange={setReceiptUrl}
          hint="Optional for contributions, but helpful for everyone's records."
        />

        {selectedPeriod ? (
          <View className="rounded-[20px] bg-primary-wash p-4">
            <View className="flex-row items-center gap-2">
              <Ionicons name="information-circle-outline" size={16} color={palette.primary} />
              <AppText variant="captionStrong" tone="primary" className="text-[11px]">
                Partial payments are supported
              </AppText>
            </View>
            <AppText variant="caption" tone="muted" className="mt-1.5 leading-[18px]">
              This entry updates {selectedPeriod.title} automatically. You can record another payment
              later if the member has not paid their full share.
            </AppText>
          </View>
        ) : null}

        <View className="mt-1 flex-row items-center justify-center gap-1.5">
          <Ionicons name="lock-closed-outline" size={12} color={palette.inkFaint} />
          <AppText variant="caption" tone="faint" className="text-[10px]">
            Duplicate submissions are automatically blocked.
          </AppText>
        </View>

        <Button
          title="Post contribution"
          size="lg"
          loading={mutation.isPending}
          onPress={submit}
          leftIcon={
            mutation.isPending ? undefined : (
              <Ionicons name="checkmark-circle-outline" size={19} color="#FFFFFF" />
            )
          }
        />
      </View>

      <Sheet
        visible={memberSheet}
        onClose={() => setMemberSheet(false)}
        title="Who paid?"
        subtitle="Choose the member this contribution belongs to."
        scroll
      >
        <View className="gap-0.5">
          {members.map((member) => (
            <Pressable
              key={member.id}
              onPress={() => {
                setMemberId(member.userId);
                setErrors((current) => ({ ...current, member: undefined }));
                setMemberSheet(false);
              }}
              className="flex-row items-center gap-3 rounded-[16px] px-2 py-3 active:bg-canvas"
            >
              <Avatar name={member.nickname || member.name} uri={member.avatarUrl} size={42} />
              <View className="flex-1">
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {member.nickname || member.name}
                </AppText>
                <AppText variant="caption" tone="faint" className="mt-0.5">
                  @{member.username} · {formatMoney(member.stats.remainingMinor, currency)} remaining
                </AppText>
              </View>
              {memberId === member.userId ? (
                <Ionicons name="checkmark-circle" size={22} color={palette.primary} />
              ) : null}
            </Pressable>
          ))}
        </View>
      </Sheet>

      <Sheet
        visible={periodSheet}
        onClose={() => setPeriodSheet(false)}
        title="Link to a collection"
        subtitle="Standalone contributions still update the wallet."
        scroll
      >
        <View className="gap-1">
          <ListRow
            icon="remove-circle-outline"
            title="No period"
            subtitle="Record a standalone or advance payment"
            showChevron={false}
            onPress={() => {
              setPeriodId(null);
              setPeriodSheet(false);
            }}
            right={
              periodId === null ? (
                <Ionicons name="checkmark-circle" size={22} color={palette.primary} />
              ) : undefined
            }
            className="py-3.5"
          />
          {openPeriods.map((period: ContributionPeriodDTO) => (
            <ListRow
              key={period.id}
              icon="calendar-outline"
              title={period.title}
              subtitle={`${formatMoney(period.defaultAmountMinor, period.currency)} default`}
              showChevron={false}
              onPress={() => {
                setPeriodId(period.id);
                setPeriodSheet(false);
              }}
              right={
                periodId === period.id ? (
                  <Ionicons name="checkmark-circle" size={22} color={palette.primary} />
                ) : (
                  <Badge label="Open" tone="success" />
                )
              }
              className="py-3.5"
            />
          ))}
          {!openPeriods.length ? (
            <View className="rounded-[18px] bg-canvas p-4">
              <AppText variant="caption" tone="muted" align="center">
                There are no open collection periods. You can still record a standalone payment.
              </AppText>
            </View>
          ) : null}
        </View>
      </Sheet>
    </Screen>
  );
}
