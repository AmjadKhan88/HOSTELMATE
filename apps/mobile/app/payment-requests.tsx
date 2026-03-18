import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import {
  PAYMENT_METHOD_LABELS,
  formatDateTime,
  formatMoney,
  formatRelativeTime,
  type PaymentRequestDTO,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button, IconButton } from '@/components/ui/button';
import { Avatar, Badge, ConfirmSheet, InfoBanner, Sheet, toast } from '@/components/ui/misc';
import {
  EmptyState,
  ErrorState,
  refreshControlProps,
  Screen,
  ScreenSkeleton,
} from '@/components/ui/layout';
import { Input } from '@/components/ui/input';
import { DateField } from '@/components/ui/pickers';
import { paymentRequestApi } from '@/api/finance';
import { getErrorMessage } from '@/lib/api';
import { invalidateGroupData } from '@/lib/query';
import { usePaymentRequests } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { useAuthStore } from '@/store/auth';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

type StatusFilter = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';

const filterOptions: Array<{ label: string; value: StatusFilter }> = [
  { label: 'Pending', value: 'PENDING' },
  { label: 'Approved', value: 'APPROVED' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'All', value: 'ALL' },
];

function statusMeta(status: PaymentRequestDTO['status']) {
  if (status === 'APPROVED') return { label: 'Approved', tone: 'success' as const };
  if (status === 'REJECTED') return { label: 'Rejected', tone: 'danger' as const };
  if (status === 'CANCELLED') return { label: 'Cancelled', tone: 'neutral' as const };
  return { label: 'Pending review', tone: 'warning' as const };
}

export default function PaymentRequestsScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const { groupId, can, isAdmin, currency } = useActiveGroup();
  const [status, setStatus] = useState<StatusFilter>('PENDING');
  const [refreshing, setRefreshing] = useState(false);
  const query = usePaymentRequests(
    status === 'ALL' ? {} : { status },
  );
  const requests = query.data?.items ?? [];

  const [selected, setSelected] = useState<PaymentRequestDTO | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [reason, setReason] = useState('');
  const [occurredAt, setOccurredAt] = useState<string>(new Date().toISOString());
  const [formError, setFormError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PaymentRequestDTO | null>(null);

  const reviewMutation = useMutation({
    mutationFn: async () => {
      if (!selected || !reviewAction) throw new Error('No request selected.');
      return paymentRequestApi.review(groupId, selected.id, {
        action: reviewAction,
        ...(reviewAction === 'REJECT' ? { reason: reason.trim() } : { occurredAt }),
      });
    },
    onSuccess: async (result) => {
      await invalidateGroupData(groupId);
      toast.success(
        result.replayed
          ? 'This request was already reviewed.'
          : reviewAction === 'APPROVE'
            ? 'Payment approved and posted to the ledger.'
            : 'Payment request rejected.',
      );
      closeReview();
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  });

  const cancelMutation = useMutation({
    mutationFn: (request: PaymentRequestDTO) => paymentRequestApi.cancel(groupId, request.id),
    onSuccess: async () => {
      await invalidateGroupData(groupId);
      setCancelTarget(null);
      toast.success('Payment request cancelled.');
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const closeReview = () => {
    setSelected(null);
    setReviewAction(null);
    setReason('');
    setFormError(null);
    setReasonError(null);
  };

  const openReview = (request: PaymentRequestDTO, action: 'APPROVE' | 'REJECT') => {
    setSelected(request);
    setReviewAction(action);
    setReason('');
    setFormError(null);
    setReasonError(null);
    setOccurredAt(new Date().toISOString());
  };

  const submitReview = () => {
    setFormError(null);
    if (reviewAction === 'REJECT' && reason.trim().length < 2) {
      setReasonError('Add a short reason for rejecting this payment.');
      return;
    }
    setReasonError(null);
    reviewMutation.mutate();
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const openProof = async (url: string) => {
    try {
      await WebBrowser.openBrowserAsync(url);
    } catch {
      toast.error('The proof could not be opened.');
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
            {isAdmin ? 'Review queue' : 'Your claims'}
          </AppText>
          <AppText variant="display" className="mt-1">
            Payment requests
          </AppText>
          <AppText variant="caption" tone="muted" className="mt-1">
            {isAdmin
              ? 'Verify member payment proofs before they enter the ledger.'
              : 'Track every payment claim you have submitted.'}
          </AppText>
        </View>
        {can('submitPaymentRequest') ? (
          <IconButton
            name="add"
            variant="primary"
            onPress={() => router.push('/payment-request')}
          />
        ) : null}
      </View>

      <View className="mt-5 flex-row gap-2">
        {filterOptions.map((option) => {
          const active = status === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => setStatus(option.value)}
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
                : 'Payment requests could not be loaded.'
            }
            onRetry={() => void query.refetch()}
          />
        </View>
      ) : requests.length === 0 ? (
        <View className="mt-4">
          <EmptyState
            icon={status === 'PENDING' ? 'hourglass-outline' : 'reader-outline'}
            title={
              status === 'PENDING'
                ? isAdmin
                  ? 'Nothing waiting for review'
                  : 'No pending claims'
                : 'No requests here'
            }
            message={
              isAdmin
                ? 'When a member submits a payment claim, it will appear here for approval.'
                : 'Submit proof when you pay your share. Your admin will review it here.'
            }
            actionLabel={can('submitPaymentRequest') ? 'Submit a payment' : undefined}
            onAction={can('submitPaymentRequest') ? () => router.push('/payment-request') : undefined}
          />
        </View>
      ) : (
        <View className="mt-4 gap-3">
          {requests.map((request) => {
            const meta = statusMeta(request.status);
            const own = request.memberId === user?.id;
            const proofIsPdf = request.proofUrl ? /\.pdf($|\?)/i.test(request.proofUrl) : false;
            return (
              <View key={request.id} className="rounded-[24px] border border-line/70 bg-white p-4">
                <View className="flex-row items-start gap-3">
                  <Avatar
                    name={request.member?.name ?? 'Member'}
                    uri={request.member?.avatarUrl}
                    size={42}
                  />
                  <View className="flex-1">
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {request.member?.name ?? 'Member'}
                    </AppText>
                    <AppText variant="caption" tone="faint" className="mt-0.5">
                      {formatRelativeTime(request.createdAt)}
                      {request.member?.username ? ` · @${request.member.username}` : ''}
                    </AppText>
                  </View>
                  <Badge label={meta.label} tone={meta.tone} className="px-2 py-0.5" />
                </View>

                <View className="mt-4 flex-row items-end justify-between gap-3">
                  <View className="flex-1">
                    <AppText variant="heading" className="text-[24px]">
                      {formatMoney(request.amountMinor, request.currency)}
                    </AppText>
                    <AppText variant="caption" tone="muted" className="mt-0.5">
                      {PAYMENT_METHOD_LABELS[request.paymentMethod]}
                      {request.periodTitle ? ` · ${request.periodTitle}` : ' · General payment'}
                    </AppText>
                  </View>
                  {request.proofUrl ? (
                    <Pressable
                      onPress={() => void openProof(request.proofUrl!)}
                      className="flex-row items-center gap-1.5 rounded-full bg-primary-pale px-3 py-2 active:opacity-70"
                    >
                      <Ionicons
                        name={proofIsPdf ? 'document-text-outline' : 'image-outline'}
                        size={13}
                        color={palette.primary}
                      />
                      <AppText variant="captionStrong" tone="primary" className="text-[10px]">
                        Proof
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>

                {request.note ? (
                  <View className="mt-3 rounded-[14px] bg-canvas px-3 py-2.5">
                    <AppText variant="caption" tone="muted">
                      “{request.note}”
                    </AppText>
                  </View>
                ) : null}

                {request.status === 'PENDING' && can('approvePayments') ? (
                  <View className="mt-4 flex-row gap-2">
                    <Button
                      title="Reject"
                      variant="ghost"
                      size="sm"
                      className="flex-1"
                      textClassName="text-danger"
                      onPress={() => openReview(request, 'REJECT')}
                    />
                    <Button
                      title="Approve"
                      variant="success"
                      size="sm"
                      className="flex-[1.4]"
                      leftIcon={<Ionicons name="checkmark" size={16} color="#FFFFFF" />}
                      onPress={() => openReview(request, 'APPROVE')}
                    />
                  </View>
                ) : null}

                {request.status === 'PENDING' && own ? (
                  <Pressable
                    onPress={() => setCancelTarget(request)}
                    className="mt-3 flex-row items-center justify-center gap-1.5 rounded-[14px] bg-canvas py-2.5 active:opacity-70"
                  >
                    <Ionicons name="close-circle-outline" size={14} color={palette.inkMuted} />
                    <AppText variant="captionStrong" tone="muted" className="text-[10px]">
                      Cancel this claim
                    </AppText>
                  </Pressable>
                ) : null}

                {request.status !== 'PENDING' ? (
                  <View className="mt-3 border-t border-line/80 pt-3">
                    <View className="flex-row items-center gap-1.5">
                      <Ionicons
                        name={request.status === 'APPROVED' ? 'checkmark-circle' : 'information-circle'}
                        size={14}
                        color={request.status === 'APPROVED' ? palette.success : palette.inkMuted}
                      />
                      <AppText variant="caption" tone="muted" className="flex-1">
                        {request.status === 'APPROVED'
                          ? `Approved${request.reviewedBy?.name ? ` by ${request.reviewedBy.name}` : ''}`
                          : request.status === 'REJECTED'
                            ? `Rejected${request.reviewedBy?.name ? ` by ${request.reviewedBy.name}` : ''}`
                            : 'Withdrawn by member'}
                        {request.reviewedAt ? ` · ${formatDateTime(request.reviewedAt)}` : ''}
                      </AppText>
                    </View>
                    {request.rejectionReason ? (
                      <AppText variant="caption" tone="danger" className="mt-1.5">
                        {request.rejectionReason}
                      </AppText>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}

      <Sheet
        visible={Boolean(selected && reviewAction)}
        onClose={() => {
          if (!reviewMutation.isPending) closeReview();
        }}
        title={reviewAction === 'APPROVE' ? 'Approve this payment?' : 'Reject this payment?'}
        subtitle={
          reviewAction === 'APPROVE'
            ? 'Approval posts a contribution to the hostel ledger and updates the wallet.'
            : 'The member will see your reason. No ledger entry is created.'
        }
        scroll
      >
        {selected ? (
          <View>
            {formError ? (
              <InfoBanner
                tone="danger"
                icon="alert-circle-outline"
                title="Could not update request"
                message={formError}
                className="mb-4"
              />
            ) : null}
            <View className="rounded-[18px] bg-canvas p-4">
              <View className="flex-row items-center gap-3">
                <Avatar
                  name={selected.member?.name ?? 'Member'}
                  uri={selected.member?.avatarUrl}
                  size={40}
                />
                <View className="flex-1">
                  <AppText variant="bodyStrong">{selected.member?.name ?? 'Member'}</AppText>
                  <AppText variant="caption" tone="faint" className="mt-0.5">
                    {selected.periodTitle ?? 'General payment'}
                  </AppText>
                </View>
                <AppText variant="heading" className="text-[19px]">
                  {formatMoney(selected.amountMinor, selected.currency)}
                </AppText>
              </View>
              {selected.note ? (
                <AppText variant="caption" tone="muted" className="mt-3 border-t border-line pt-3">
                  “{selected.note}”
                </AppText>
              ) : null}
            </View>

            {reviewAction === 'APPROVE' ? (
              <View className="mt-4">
                <DateField
                  label="Payment date"
                  value={occurredAt}
                  onChange={(value) => {
                    if (value) setOccurredAt(value);
                  }}
                  maximumDate={new Date()}
                  hint="The contribution will be dated to when the member actually paid."
                />
                <InfoBanner
                  className="mt-4"
                  tone="success"
                  icon="shield-checkmark-outline"
                  title="Ledger will update immediately"
                  message={`${formatMoney(selected.amountMinor, selected.currency)} will be added to the hostel wallet. This action is permanently logged.`}
                />
              </View>
            ) : (
              <View className="mt-4">
                <Input
                  label="Reason for rejection"
                  placeholder="e.g. The payment screenshot does not match the amount"
                  multiline
                  maxLength={300}
                  value={reason}
                  onChangeText={(value) => {
                    setReason(value);
                    setReasonError(null);
                  }}
                  error={reasonError ?? undefined}
                />
                <AppText variant="caption" tone="faint" className="mt-2 text-[10px]">
                  Be specific. This message is shared with the member and kept in the audit trail.
                </AppText>
              </View>
            )}

            <Button
              title={reviewAction === 'APPROVE' ? 'Approve and post' : 'Reject request'}
              variant={reviewAction === 'APPROVE' ? 'success' : 'danger'}
              className="mt-5"
              loading={reviewMutation.isPending}
              onPress={submitReview}
            />
          </View>
        ) : null}
      </Sheet>

      <ConfirmSheet
        visible={Boolean(cancelTarget)}
        onClose={() => {
          if (!cancelMutation.isPending) setCancelTarget(null);
        }}
        onConfirm={() => {
          if (cancelTarget) cancelMutation.mutate(cancelTarget);
        }}
        title="Cancel this payment claim?"
        message="Your admin will no longer see this claim. You can submit a new one at any time."
        confirmLabel="Cancel claim"
        loading={cancelMutation.isPending}
        tone="danger"
      />
    </Screen>
  );
}
