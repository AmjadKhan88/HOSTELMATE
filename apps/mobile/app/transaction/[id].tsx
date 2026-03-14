import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import {
  PAYMENT_METHOD_LABELS,
  formatDateTime,
  formatMoney,
  formatRelativeTime,
  type TransactionDTO,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Card, InfoBanner, Sheet, toast } from '@/components/ui/misc';
import {
  AppHeader,
  ErrorState,
  LoadingView,
  Screen,
  ScreenSkeleton,
} from '@/components/ui/layout';
import { Input } from '@/components/ui/input';
import { Avatar } from '@/components/ui/misc';
import { contributionApi, expenseApi } from '@/api/finance';
import { getErrorMessage } from '@/lib/api';
import { invalidateGroupData } from '@/lib/query';
import { useTransaction } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { useAuthStore } from '@/store/auth';
import { palette } from '@/theme/palette';

const typeMeta = {
  CONTRIBUTION: { label: 'Contribution', icon: 'arrow-down' as const, color: palette.success },
  EXPENSE: { label: 'Expense', icon: 'arrow-up' as const, color: palette.danger },
  ADJUSTMENT: { label: 'Adjustment', icon: 'swap-vertical' as const, color: palette.primary },
  REVERSAL: { label: 'Reversal', icon: 'return-down-back' as const, color: palette.warning },
};

function DetailRow({ label, value, icon }: { label: string; value: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <View className="flex-row items-center gap-3 py-3">
      {icon ? <View className="w-5 items-center">{icon}</View> : null}
      <AppText variant="caption" tone="muted" className="flex-1">
        {label}
      </AppText>
      <View className="max-w-[62%] items-end">{typeof value === 'string' ? (
        <AppText variant="captionStrong" align="right">
          {value}
        </AppText>
      ) : (
        value
      )}</View>
    </View>
  );
}

export default function TransactionDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const transactionId = params.id ?? '';
  const user = useAuthStore((state) => state.user);
  const { groupId, can, isOwner, isAdmin } = useActiveGroup();
  const transactionQuery = useTransaction(transactionId);
  const transaction = transactionQuery.data;
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const reverseMutation = useMutation({
    mutationFn: async (input: { reason: string }) => {
      if (!transaction) throw new Error('Transaction is not loaded.');
      if (transaction.type === 'CONTRIBUTION' && transaction.contributionId) {
        return contributionApi.reverse(groupId, transaction.contributionId, input.reason);
      }
      if (transaction.type === 'EXPENSE' && transaction.expenseId) {
        return expenseApi.reverse(groupId, transaction.expenseId, input.reason);
      }
      throw new Error('This transaction type cannot be reversed from the app.');
    },
    onSuccess: async () => {
      await invalidateGroupData(groupId);
      await transactionQuery.refetch();
      setReverseOpen(false);
      setReason('');
      toast.success('Transaction reversed. A linked ledger entry was created.');
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  });

  if (transactionQuery.isLoading) {
    return (
      <Screen scroll edges={['top']} bottomPadding={32}>
        <AppHeader title="Transaction details" />
        <ScreenSkeleton rows={4} />
      </Screen>
    );
  }

  if (transactionQuery.isError || !transaction) {
    return (
      <Screen scroll edges={['top']} contentContainerClassName="px-5 pb-8">
        <AppHeader title="Transaction details" />
        <View className="mt-5">
          <ErrorState
            message={
              transactionQuery.error instanceof Error
                ? transactionQuery.error.message
                : 'This transaction could not be loaded.'
            }
            onRetry={() => void transactionQuery.refetch()}
          />
        </View>
      </Screen>
    );
  }

  const meta = typeMeta[transaction.type];
  const sign = transaction.direction === 'IN' ? '+' : '−';
  const reversed = transaction.status === 'REVERSED';
  const ownRecord = transaction.recordedBy.id === user?.id;
  const withinWindow =
    Date.now() - new Date(transaction.createdAt).getTime() <= 24 * 60 * 60 * 1000;
  const canReverse =
    !reversed &&
    transaction.type !== 'REVERSAL' &&
    Boolean(transaction.contributionId || transaction.expenseId) &&
    (isOwner || (can('reverseOwnTransaction') && ownRecord && withinWindow));
  const isPdf = transaction.receiptUrl ? /\.pdf($|\?)/i.test(transaction.receiptUrl) : false;

  const openReceipt = async () => {
    if (!transaction.receiptUrl) return;
    try {
      await WebBrowser.openBrowserAsync(transaction.receiptUrl);
    } catch {
      toast.error('The receipt could not be opened.');
    }
  };

  const confirmReverse = () => {
    setFormError(null);
    if (reason.trim().length < 3) {
      setReasonError('Explain why this entry is being reversed.');
      return;
    }
    setReasonError(null);
    reverseMutation.mutate({ reason: reason.trim() });
  };

  return (
    <Screen scroll edges={['top']} contentContainerClassName="px-5 pb-10">
      <AppHeader title="Transaction details" subtitle={transaction.reference} />

      <View
        className="mt-3 overflow-hidden rounded-[28px] p-5"
        style={{ backgroundColor: reversed ? palette.inkMuted : '#1D1740' }}
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <View className="h-9 w-9 items-center justify-center rounded-full bg-white/10">
              <Ionicons name={meta.icon} size={18} color="#FFFFFF" />
            </View>
            <View>
              <AppText variant="captionStrong" tone="white" className="text-[11px]">
                {meta.label}
              </AppText>
              <AppText variant="caption" className="text-[10px] text-white/55">
                Sequence #{transaction.sequence}
              </AppText>
            </View>
          </View>
          <View className="rounded-full bg-white/10 px-3 py-1.5">
            <AppText variant="captionStrong" tone="white" className="text-[10px]">
              {reversed ? 'Reversed' : 'Posted'}
            </AppText>
          </View>
        </View>

        <AppText variant="display" tone="white" className="mt-6 text-[34px] leading-[40px]">
          {sign} {formatMoney(transaction.amountMinor, transaction.currency)}
        </AppText>
        <AppText variant="body" className="mt-1 max-w-[90%] text-white/60" numberOfLines={2}>
          {transaction.description || meta.label}
        </AppText>

        <View className="mt-5 flex-row items-center justify-between border-t border-white/10 pt-4">
          <View>
            <AppText variant="caption" className="text-[10px] text-white/50">
              Balance after
            </AppText>
            <AppText variant="captionStrong" tone="white" className="mt-0.5">
              {formatMoney(transaction.balanceAfterMinor, transaction.currency)}
            </AppText>
          </View>
          <View className="items-end">
            <AppText variant="caption" className="text-[10px] text-white/50">
              Recorded
            </AppText>
            <AppText variant="captionStrong" tone="white" className="mt-0.5">
              {formatRelativeTime(transaction.createdAt)}
            </AppText>
          </View>
        </View>
      </View>

      {reversed ? (
        <InfoBanner
          className="mt-4"
          tone="danger"
          icon="return-down-back-outline"
          title="This entry has been reversed"
          message={
            transaction.reversalReason
              ? `Reason: ${transaction.reversalReason}`
              : 'A linked reversal entry restored the wallet balance. Both entries remain in the audit trail.'
          }
        />
      ) : null}

      {transaction.type === 'REVERSAL' ? (
        <InfoBanner
          className="mt-4"
          tone="warning"
          icon="git-compare-outline"
          title="Reversal entry"
          message={
            transaction.reversalReason
              ? `Reason: ${transaction.reversalReason}`
              : 'This entry offsets an earlier transaction. The original is still permanently visible.'
          }
        />
      ) : null}

      <Card className="mt-4 px-4 py-2">
        <DetailRow
          label="Status"
          icon={<Ionicons name="pulse-outline" size={16} color={palette.inkFaint} />}
          value={
            <View className={reversed ? 'rounded-full bg-danger-soft px-2.5 py-1' : 'rounded-full bg-success-soft px-2.5 py-1'}>
              <AppText variant="captionStrong" tone={reversed ? 'danger' : 'success'} className="text-[10px]">
                {reversed ? 'Reversed' : 'Posted'}
              </AppText>
            </View>
          }
        />
        <View className="h-px bg-line/80" />
        <DetailRow
          label="Occurred on"
          icon={<Ionicons name="calendar-outline" size={16} color={palette.inkFaint} />}
          value={formatDateTime(transaction.occurredAt)}
        />
        <View className="h-px bg-line/80" />
        <DetailRow
          label="Recorded by"
          icon={<Ionicons name="person-outline" size={16} color={palette.inkFaint} />}
          value={
            <View className="flex-row items-center gap-2">
              <Avatar name={transaction.recordedBy.name} uri={transaction.recordedBy.avatarUrl} size={22} />
              <AppText variant="captionStrong">{transaction.recordedBy.name}</AppText>
            </View>
          }
        />
        {transaction.member ? (
          <>
            <View className="h-px bg-line/80" />
            <DetailRow
              label={transaction.type === 'EXPENSE' ? 'Purchased by' : 'Member'}
              icon={<Ionicons name="people-outline" size={16} color={palette.inkFaint} />}
              value={
                <View className="flex-row items-center gap-2">
                  <Avatar name={transaction.member.name} uri={transaction.member.avatarUrl} size={22} />
                  <AppText variant="captionStrong">{transaction.member.name}</AppText>
                </View>
              }
            />
          </>
        ) : null}
        {transaction.category ? (
          <>
            <View className="h-px bg-line/80" />
            <DetailRow
              label="Category"
              icon={<Ionicons name="pricetag-outline" size={16} color={palette.inkFaint} />}
              value={
                <View className="flex-row items-center gap-1.5">
                  <View
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: transaction.category.color || palette.primary }}
                  />
                  <AppText variant="captionStrong">{transaction.category.name}</AppText>
                </View>
              }
            />
          </>
        ) : null}
        {transaction.paymentMethod ? (
          <>
            <View className="h-px bg-line/80" />
            <DetailRow
              label="Payment method"
              icon={<Ionicons name="card-outline" size={16} color={palette.inkFaint} />}
              value={PAYMENT_METHOD_LABELS[transaction.paymentMethod]}
            />
          </>
        ) : null}
        <View className="h-px bg-line/80" />
        <DetailRow
          label="Reference"
          icon={<Ionicons name="barcode-outline" size={16} color={palette.inkFaint} />}
          value={transaction.reference}
        />
        {transaction.relatedTransactionId ? (
          <>
            <View className="h-px bg-line/80" />
            <Pressable
              onPress={() => router.push(`/transaction/${transaction.relatedTransactionId}`)}
              className="flex-row items-center gap-3 py-3 active:opacity-60"
            >
              <View className="w-5 items-center">
                <Ionicons name="git-compare-outline" size={16} color={palette.primary} />
              </View>
              <AppText variant="caption" tone="muted" className="flex-1">
                Related ledger entry
              </AppText>
              <AppText variant="captionStrong" tone="primary">
                Open
              </AppText>
              <Ionicons name="chevron-forward" size={14} color={palette.primary} />
            </Pressable>
          </>
        ) : null}
      </Card>

      {transaction.receiptUrl ? (
        <View className="mt-4">
          <AppText variant="heading" className="mb-2.5">
            Receipt
          </AppText>
          <Pressable
            onPress={() => void openReceipt()}
            className="overflow-hidden rounded-[22px] border border-line bg-white active:opacity-80"
          >
            {isPdf ? (
              <View className="h-32 items-center justify-center gap-2">
                <Ionicons name="document-text-outline" size={36} color={palette.danger} />
                <AppText variant="captionStrong">PDF receipt</AppText>
                <AppText variant="caption" tone="faint">
                  Tap to open
                </AppText>
              </View>
            ) : (
              <Image
                source={{ uri: transaction.receiptUrl }}
                style={{ width: '100%', height: 180 }}
                contentFit="cover"
              />
            )}
            <View className="flex-row items-center justify-between px-4 py-3">
              <AppText variant="captionStrong" tone="primary">
                View full receipt
              </AppText>
              <Ionicons name="open-outline" size={15} color={palette.primary} />
            </View>
          </Pressable>
        </View>
      ) : null}

      {isAdmin && transaction.auditTrail?.length ? (
        <View className="mt-5">
          <AppText variant="heading" className="mb-2.5">
            Activity trail
          </AppText>
          <Card className="px-4 py-2">
            {transaction.auditTrail.slice(0, 8).map((log, index) => (
              <View key={log.id}>
                <View className="flex-row items-start gap-3 py-3">
                  <View className="mt-0.5 h-7 w-7 items-center justify-center rounded-full bg-primary-pale">
                    <Ionicons name="pulse-outline" size={13} color={palette.primary} />
                  </View>
                  <View className="flex-1">
                    <AppText variant="captionStrong" className="capitalize">
                      {log.action.replaceAll('_', ' ').toLowerCase()}
                    </AppText>
                    <AppText variant="caption" tone="faint" className="mt-0.5">
                      {log.actor?.name ?? 'System'} · {formatRelativeTime(log.createdAt)}
                    </AppText>
                    {log.reason ? (
                      <AppText variant="caption" tone="muted" className="mt-1">
                        {log.reason}
                      </AppText>
                    ) : null}
                  </View>
                </View>
                {index < Math.min(7, transaction.auditTrail!.length - 1) ? (
                  <View className="ml-10 h-px bg-line/80" />
                ) : null}
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      {canReverse ? (
        <View className="mt-6">
          {ownRecord && !isOwner ? (
            <AppText variant="caption" tone="faint" align="center" className="mb-2 text-[10px]">
              As the recorder, you can reverse this entry within 24 hours of posting.
            </AppText>
          ) : null}
          <Button
            title="Reverse this transaction"
            variant="ghost"
            leftIcon={<Ionicons name="return-down-back-outline" size={17} color={palette.danger} />}
            textClassName="text-danger"
            onPress={() => {
              setFormError(null);
              setReasonError(null);
              setReason('');
              setReverseOpen(true);
            }}
          />
        </View>
      ) : null}

      <View className="mt-6 flex-row items-center justify-center gap-1.5">
        <Ionicons name="lock-closed-outline" size={12} color={palette.inkFaint} />
        <AppText variant="caption" tone="faint" className="text-[10px]">
          Ledger entries are permanent and cannot be deleted
        </AppText>
      </View>

      <Sheet
        visible={reverseOpen}
        onClose={() => {
          if (reverseMutation.isPending) return;
          setReverseOpen(false);
        }}
        title="Reverse transaction"
        subtitle="A linked reversal will restore the wallet balance. Nothing is deleted."
      >
        <View>
          {formError ? (
            <InfoBanner
              tone="danger"
              icon="alert-circle-outline"
              title="Could not reverse"
              message={formError}
              className="mb-4"
            />
          ) : null}
          <View className="rounded-[18px] bg-canvas p-4">
            <AppText variant="caption" tone="muted">
              Original entry
            </AppText>
            <AppText variant="bodyStrong" className="mt-1">
              {sign} {formatMoney(transaction.amountMinor, transaction.currency)} · {meta.label}
            </AppText>
            <AppText variant="caption" tone="faint" className="mt-0.5">
              {transaction.reference} · {formatDateTime(transaction.occurredAt)}
            </AppText>
          </View>
          <View className="mt-4">
            <Input
              label="Why is this being reversed?"
              placeholder="e.g. Recorded the wrong amount by mistake"
              multiline
              maxLength={300}
              value={reason}
              onChangeText={(value) => {
                setReason(value);
                setReasonError(null);
              }}
              error={reasonError ?? undefined}
            />
          </View>
          <AppText variant="caption" tone="faint" className="mt-3 text-[10px]">
            This reason is visible to admins in the audit trail and cannot be changed afterwards.
          </AppText>
          <Button
            title="Confirm reversal"
            variant="danger"
            className="mt-5"
            loading={reverseMutation.isPending}
            onPress={confirmReverse}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
