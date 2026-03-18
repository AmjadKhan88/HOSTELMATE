import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  currencyInfo,
  formatMoney,
  fromMinor,
  parseMoneyToMinor,
  type CreatePaymentRequestInput,
  type PaymentMethod,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button, IconButton } from '@/components/ui/button';
import { AmountInput, Input } from '@/components/ui/input';
import { Badge, InfoBanner, ListRow, Sheet, toast } from '@/components/ui/misc';
import { Screen } from '@/components/ui/layout';
import { ReceiptPicker } from '@/components/receipt-picker';
import { paymentRequestApi } from '@/api/finance';
import { getErrorMessage } from '@/lib/api';
import { invalidateGroupData } from '@/lib/query';
import { useDashboard, usePeriods } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

function plainAmount(minor: number, currency: string): string {
  const value = fromMinor(minor, currency);
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export default function SubmitPaymentRequestScreen() {
  const router = useRouter();
  const { groupId, group, currency, can, role } = useActiveGroup();
  const dashboardQuery = useDashboard();
  const periodsQuery = usePeriods();
  const dashboard = dashboardQuery.data;
  const periods = periodsQuery.data ?? [];
  const openPeriods = periods.filter((period) => period.status === 'OPEN');

  const [amount, setAmount] = useState('');
  const [periodId, setPeriodId] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('EASYPAISA');
  const [note, setNote] = useState('');
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [periodSheet, setPeriodSheet] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ amount?: string }>({});
  const initialized = useRef(false);

  const symbol = currencyInfo(currency).symbol;
  const selectedPeriod = openPeriods.find((period) => period.id === periodId) ?? null;
  const myStats = dashboard?.myStats;
  const remaining = myStats?.remainingMinor ?? 0;

  useEffect(() => {
    if (initialized.current || periodsQuery.isLoading || dashboardQuery.isLoading) return;
    initialized.current = true;
    const preferred =
      openPeriods.find((period) => period.id === dashboard?.activePeriod?.id) ??
      [...openPeriods].sort(
        (a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
      )[0];
    setPeriodId(preferred?.id ?? null);
    if (remaining > 0 && preferred?.id === dashboard?.activePeriod?.id) {
      setAmount(plainAmount(remaining, currency));
    }
  }, [
    currency,
    dashboard?.activePeriod?.id,
    dashboardQuery.isLoading,
    openPeriods,
    periodsQuery.isLoading,
    remaining,
  ]);

  const mutation = useMutation({
    mutationFn: (input: CreatePaymentRequestInput) =>
      paymentRequestApi.create(groupId, input),
    onSuccess: async (result) => {
      await invalidateGroupData(groupId);
      toast.success(
        result.replayed
          ? 'This payment claim was already submitted.'
          : 'Payment submitted. An admin will review it shortly.',
      );
      router.back();
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  });

  const submit = () => {
    setFormError(null);
    const amountMinor = parseMoneyToMinor(amount, currency);
    if (!amountMinor) {
      setErrors({ amount: 'Enter the amount you paid.' });
      return;
    }
    setErrors({});
    const payload: CreatePaymentRequestInput = {
      amountMinor,
      paymentMethod: method,
      ...(periodId ? { periodId } : { periodId: null }),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(proofUrl ? { proofUrl } : {}),
    };
    mutation.mutate(payload);
  };

  if (!can('submitPaymentRequest')) {
    return (
      <Screen scroll edges={['top', 'bottom']} contentContainerClassName="px-5 pb-8">
        <IconButton name="close" variant="white" className="border border-line" onPress={() => router.back()} />
        <View className="mt-8">
          <InfoBanner
            tone="danger"
            icon="lock-closed-outline"
            title="Payment submission unavailable"
            message="Your hostel role does not allow payment claims in this workspace."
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
            {group?.name ?? 'Hostel'} · Payment claim
          </AppText>
          <AppText variant="display" className="mt-1">
            Submit a payment
          </AppText>
          <AppText variant="caption" tone="muted" className="mt-1">
            Tell your admin you paid. They will verify and post it to the ledger.
          </AppText>
        </View>
        <IconButton name="close" variant="white" className="border border-line" onPress={() => router.back()} />
      </View>

      {myStats && myStats.expectedMinor > 0 ? (
        <View className="mt-5 rounded-[22px] border border-primary/10 bg-primary-wash p-4">
          <View className="flex-row items-center justify-between">
            <AppText variant="captionStrong" tone="primary">
              Your current share
            </AppText>
            <Badge
              label={
                myStats.status === 'PAID'
                  ? 'Paid'
                  : myStats.status === 'PARTIAL'
                    ? 'Partial'
                    : myStats.status === 'OVERDUE'
                      ? 'Overdue'
                      : 'Unpaid'
              }
              tone={
                myStats.status === 'PAID'
                  ? 'success'
                  : myStats.status === 'PARTIAL'
                    ? 'warning'
                    : myStats.status === 'OVERDUE'
                      ? 'danger'
                      : 'neutral'
              }
            />
          </View>
          <View className="mt-2 flex-row items-end gap-2">
            <AppText variant="heading" className="text-[22px]">
              {formatMoney(myStats.paidMinor, currency)}
            </AppText>
            <AppText variant="caption" tone="muted" className="mb-1">
              paid of {formatMoney(myStats.expectedMinor, currency)}
            </AppText>
          </View>
          {remaining > 0 ? (
            <AppText variant="caption" tone="muted" className="mt-1">
              Remaining: {formatMoney(remaining, currency)}
              {myStats.periodTitle ? ` · ${myStats.periodTitle}` : ''}
            </AppText>
          ) : (
            <AppText variant="caption" tone="success" className="mt-1">
              You have fully paid your active share.
            </AppText>
          )}
        </View>
      ) : null}

      <View className="mt-5 gap-4">
        {formError ? (
          <InfoBanner
            tone="danger"
            icon="alert-circle-outline"
            title="Payment not submitted"
            message={formError}
          />
        ) : null}

        <AmountInput
          value={amount}
          onChangeText={(value) => {
            setAmount(value);
            setErrors({});
          }}
          currency={currency}
          symbol={symbol}
          label={`Amount you paid (${currency})`}
          error={errors.amount}
        />
        {remaining > 0 ? (
          <Pressable
            onPress={() => setAmount(plainAmount(remaining, currency))}
            className="-mt-2 flex-row items-center gap-1.5 self-start rounded-full bg-primary-pale px-3 py-1.5 active:opacity-70"
          >
            <Ionicons name="sparkles-outline" size={12} color={palette.primary} />
            <AppText variant="captionStrong" tone="primary" className="text-[10px]">
              Use remaining {formatMoney(remaining, currency)}
            </AppText>
          </Pressable>
        ) : null}

        <View>
          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Which collection?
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
                {selectedPeriod ? selectedPeriod.title : 'General payment'}
              </AppText>
              <AppText variant="caption" tone="faint" className="mt-0.5">
                {selectedPeriod
                  ? `Due ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(selectedPeriod.deadline))}`
                  : 'Not linked to an open period'}
              </AppText>
            </View>
            <Ionicons name="chevron-down" size={16} color={palette.inkFaint} />
          </Pressable>
        </View>

        <View>
          <AppText variant="captionStrong" tone="muted" className="mb-2">
            How did you pay?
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
                  <AppText variant="captionStrong" tone={active ? 'primary' : 'muted'} className="text-[11px]">
                    {PAYMENT_METHOD_LABELS[paymentMethod]}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Input
          label="Note for the admin (optional)"
          placeholder="e.g. Sent from my Easypaisa account ending 4821"
          multiline
          maxLength={300}
          value={note}
          onChangeText={setNote}
        />

        <ReceiptPicker
          value={proofUrl}
          onChange={setProofUrl}
          label="Payment proof"
          hint="Attach a screenshot or transaction receipt so your admin can verify faster."
        />

        <InfoBanner
          tone="primary"
          icon="information-circle-outline"
          title="What happens next"
          message="An admin reviews your claim. Once approved, it is recorded as a contribution and the hostel wallet updates immediately."
        />

        <View className="rounded-[20px] bg-lilac/60 p-4">
          <AppText variant="captionStrong" className="mb-2">
            You are submitting as {role === 'OWNER' ? 'the owner' : role === 'ADMIN' ? 'an admin' : 'a member'}
          </AppText>
          {[
            'Your claim is visible only to members of this hostel.',
            'Submitting a claim does not change the wallet until it is approved.',
            'You can cancel a pending claim from the payment requests screen.',
          ].map((line) => (
            <View key={line} className="mt-1.5 flex-row gap-2">
              <Ionicons name="checkmark-circle" size={13} color={palette.success} />
              <AppText variant="caption" tone="muted" className="flex-1 leading-[17px]">
                {line}
              </AppText>
            </View>
          ))}
        </View>

        <Button
          title="Submit payment claim"
          size="lg"
          loading={mutation.isPending}
          onPress={submit}
          leftIcon={
            mutation.isPending ? undefined : (
              <Ionicons name="paper-plane-outline" size={18} color="#FFFFFF" />
            )
          }
        />
      </View>

      <Sheet
        visible={periodSheet}
        onClose={() => setPeriodSheet(false)}
        title="Choose a collection"
        subtitle="General payments can be approved without a period."
        scroll
      >
        <View className="gap-1">
          <ListRow
            icon="remove-circle-outline"
            title="General payment"
            subtitle="Not tied to a collection period"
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
          {openPeriods.map((period) => (
            <ListRow
              key={period.id}
              icon="calendar-outline"
              title={period.title}
              subtitle={`${formatMoney(period.defaultAmountMinor, period.currency)} expected · due ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(period.deadline))}`}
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
                There are no open collections. Submit a general payment instead.
              </AppText>
            </View>
          ) : null}
        </View>
      </Sheet>
    </Screen>
  );
}
