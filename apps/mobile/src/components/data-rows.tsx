import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  formatDateShort,
  formatMoney,
  formatRelativeTime,
  type MemberDTO,
  type TransactionDTO,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Avatar, Badge, ProgressBar } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { palette } from '@/theme/palette';

const typeStyles = {
  CONTRIBUTION: {
    icon: 'arrow-down' as const,
    color: palette.success,
    background: palette.successSoft,
    label: 'Contribution',
  },
  EXPENSE: {
    icon: 'arrow-up' as const,
    color: palette.danger,
    background: palette.dangerSoft,
    label: 'Expense',
  },
  ADJUSTMENT: {
    icon: 'swap-vertical' as const,
    color: palette.primary,
    background: palette.primaryPale,
    label: 'Adjustment',
  },
  REVERSAL: {
    icon: 'return-down-back' as const,
    color: palette.warning,
    background: palette.warningSoft,
    label: 'Reversal',
  },
};

export function TransactionRow({
  transaction,
  onPress,
  className,
  showDate = true,
}: {
  transaction: TransactionDTO;
  onPress?: () => void;
  className?: string;
  showDate?: boolean;
}) {
  const style = typeStyles[transaction.type];
  const reversed = transaction.status === 'REVERSED';
  const sign = transaction.direction === 'IN' ? '+' : '−';
  const amountColor =
    reversed
      ? palette.inkFaint
      : transaction.direction === 'IN'
        ? palette.successDark
        : palette.ink;

  const body = (
    <>
      <View
        className="h-11 w-11 items-center justify-center rounded-[15px]"
        style={{ backgroundColor: style.background }}
      >
        <Ionicons name={style.icon} size={19} color={reversed ? palette.inkFaint : style.color} />
      </View>
      <View className="flex-1">
        <AppText variant="bodyStrong" numberOfLines={1} tone={reversed ? 'muted' : 'default'}>
          {transaction.description || style.label}
        </AppText>
        <View className="mt-0.5 flex-row items-center gap-1.5">
          <AppText variant="caption" tone="faint" numberOfLines={1} className="flex-shrink">
            {showDate ? formatRelativeTime(transaction.occurredAt) : style.label}
          </AppText>
          {transaction.member?.name ? (
            <>
              <View className="h-0.5 w-0.5 rounded-full bg-ink-faint" />
              <AppText variant="caption" tone="faint" numberOfLines={1} className="flex-shrink">
                {transaction.member.name}
              </AppText>
            </>
          ) : null}
          {reversed ? (
            <Badge label="Reversed" tone="neutral" className="ml-1 px-1.5 py-0" />
          ) : null}
        </View>
      </View>
      <View className="items-end">
        <AppText
          variant="bodyStrong"
          style={{ color: reversed ? palette.inkFaint : amountColor }}
          className="text-[14px]"
          numberOfLines={1}
        >
          {sign} {formatMoney(transaction.amountMinor, transaction.currency)}
        </AppText>
        <AppText variant="caption" tone="faint" className="mt-0.5 text-[10px]">
          {transaction.reference}
        </AppText>
      </View>
    </>
  );

  if (!onPress) {
    return <View className={cn('flex-row items-center gap-3 px-1 py-2.5', className)}>{body}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      className={cn('flex-row items-center gap-3 px-1 py-2.5 active:opacity-60', className)}
      accessibilityRole="button"
    >
      {body}
    </Pressable>
  );
}

function roleLabel(member: MemberDTO): { label: string; tone: 'primary' | 'warning' | 'neutral' | 'dark' } {
  if (member.effectiveRole === 'OWNER') return { label: 'Owner', tone: 'dark' };
  if (member.effectiveRole === 'ADMIN') {
    if (member.role === 'ADMIN' && member.tempAdminUntil) return { label: 'Temp admin', tone: 'warning' };
    return { label: 'Admin', tone: 'primary' };
  }
  return { label: 'Member', tone: 'neutral' };
}

function paymentLabel(status: MemberDTO['stats']['status']): {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
} {
  switch (status) {
    case 'PAID':
      return { label: 'Paid', tone: 'success' };
    case 'PARTIAL':
      return { label: 'Partial', tone: 'warning' };
    case 'OVERDUE':
      return { label: 'Overdue', tone: 'danger' };
    default:
      return { label: 'Unpaid', tone: 'neutral' };
  }
}

export function MemberRow({
  member,
  onPress,
  showStats = true,
  currency = 'PKR',
  className,
}: {
  member: MemberDTO;
  onPress?: () => void;
  showStats?: boolean;
  currency?: string;
  className?: string;
}) {
  const role = roleLabel(member);
  const payment = paymentLabel(member.stats.status);
  const expected = member.stats.expectedMinor;
  const progress = expected > 0 ? member.stats.paidMinor / expected : member.stats.paidMinor > 0 ? 1 : 0;
  const displayName = member.nickname || member.name;

  const content = (
    <>
      <Avatar name={displayName} uri={member.avatarUrl} size={46} />
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <AppText variant="bodyStrong" numberOfLines={1} className="flex-shrink">
            {displayName}
          </AppText>
          <Badge label={role.label} tone={role.tone} className="px-2 py-0.5" />
        </View>
        <AppText variant="caption" tone="faint" numberOfLines={1} className="mt-0.5">
          @{member.username}
          {member.status === 'SUSPENDED' ? ' · Suspended' : ''}
        </AppText>
        {showStats ? (
          <View className="mt-2 flex-row items-center gap-2">
            <ProgressBar
              value={progress}
              height={5}
              className="flex-1 bg-lilac"
              barClassName={
                member.stats.status === 'OVERDUE'
                  ? 'bg-danger'
                  : member.stats.status === 'PAID'
                    ? 'bg-success'
                    : 'bg-primary'
              }
            />
            <Badge label={payment.label} tone={payment.tone} className="px-2 py-0.5" />
          </View>
        ) : null}
      </View>
      {showStats ? (
        <View className="items-end">
          <AppText variant="captionStrong" className="text-[12px]">
            {formatMoney(member.stats.paidMinor, currency)}
          </AppText>
          <AppText variant="caption" tone="faint" className="mt-0.5 text-[10px]">
            of {formatMoney(member.stats.expectedMinor, currency)}
          </AppText>
        </View>
      ) : null}
    </>
  );

  if (!onPress) {
    return <View className={cn('flex-row items-center gap-3 py-2.5', className)}>{content}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={cn('flex-row items-center gap-3 py-2.5 active:opacity-60', className)}
    >
      {content}
    </Pressable>
  );
}

export function ContributionProgressCard({
  title,
  collectedMinor,
  expectedMinor,
  paidCount,
  membersTotal,
  deadline,
  currency,
  onPress,
  className,
}: {
  title: string;
  collectedMinor: number;
  expectedMinor: number;
  paidCount: number;
  membersTotal: number;
  deadline?: string | null;
  currency: string;
  onPress?: () => void;
  className?: string;
}) {
  const progress = expectedMinor > 0 ? collectedMinor / expectedMinor : 0;
  const percent = Math.min(100, Math.round(progress * 100));
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      className={cn(
        'rounded-[24px] border border-line/80 bg-white p-4 active:opacity-80',
        className,
      )}
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1">
          <AppText variant="captionStrong" tone="muted" numberOfLines={1}>
            {title}
          </AppText>
          <AppText variant="subtitle" className="mt-1">
            {formatMoney(collectedMinor, currency)}{' '}
            <AppText variant="caption" tone="faint">
              of {formatMoney(expectedMinor, currency)}
            </AppText>
          </AppText>
        </View>
        <View className="h-11 w-11 items-center justify-center rounded-full bg-primary-pale">
          <AppText variant="captionStrong" tone="primary" className="text-[12px]">
            {percent}%
          </AppText>
        </View>
      </View>
      <ProgressBar value={progress} className="mt-3" height={7} />
      <View className="mt-2.5 flex-row items-center justify-between">
        <AppText variant="caption" tone="faint">
          {paidCount} of {membersTotal} members paid
        </AppText>
        {deadline ? (
          <View className="flex-row items-center gap-1">
            <Ionicons name="calendar-outline" size={12} color={palette.inkFaint} />
            <AppText variant="caption" tone="faint">
              {formatDateShort(deadline)}
            </AppText>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
