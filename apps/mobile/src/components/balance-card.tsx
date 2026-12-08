import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, type WalletDTO } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { shadows } from '@/theme/palette';

export function BalanceCard({
  wallet,
  monthIn,
  monthOut,
  className,
}: {
  wallet: WalletDTO;
  monthIn?: number;
  monthOut?: number;
  className?: string;
}) {
  const [hidden, setHidden] = useState(false);
  const currency = wallet.currency;

  return (
    <View className={`overflow-hidden rounded-[30px] ${className ?? ''}`} style={shadows.float}>
      <LinearGradient
        colors={['#22194C', '#352276', '#5A3CD7']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ padding: 20 }}
      >
        <View className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-white/8" />
        <View className="absolute -bottom-20 -left-12 h-52 w-52 rounded-full bg-primary-soft/20" />
        <View className="absolute right-10 bottom-2 h-14 w-14 rounded-full border border-white/10" />

        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <View className="h-7 w-7 items-center justify-center rounded-full bg-white/12">
              <Ionicons name="wallet" size={14} color="#C9BFFF" />
            </View>
            <AppText variant="captionStrong" tone="white" className="text-white/80">
              Total hostel balance
            </AppText>
          </View>
          <Pressable
            onPress={() => setHidden((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show balance' : 'Hide balance'}
            className="h-8 w-8 items-center justify-center rounded-full bg-white/10 active:opacity-70"
          >
            <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={16} color="#DAD4FF" />
          </Pressable>
        </View>

        <AppText
          variant="amount"
          tone="white"
          className="mt-5 text-[34px] leading-[42px]"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {hidden ? '••••••' : formatMoney(wallet.balanceMinor, currency)}
        </AppText>
        <AppText variant="caption" className="mt-1 text-white/55">
          {hidden
            ? 'Balance protected'
            : `${wallet.transactionCount} verified ledger entries · opening ${formatMoney(
                wallet.openingBalanceMinor,
                currency,
              )}`}
        </AppText>

        <View className="mt-4 flex-row gap-2.5">
          <View className="flex-1 flex-row items-center gap-2 rounded-[16px] border border-white/10 bg-white/8 px-3 py-2.5">
            <View className="h-7 w-7 items-center justify-center rounded-full bg-success/25">
              <Ionicons name="arrow-down" size={13} color="#7EF0C2" />
            </View>
            <View className="flex-1">
              <AppText variant="caption" className="text-[9px] text-white/55">
                {monthIn === undefined ? 'Contributions' : 'This month in'}
              </AppText>
              <AppText
                variant="captionStrong"
                tone="white"
                numberOfLines={1}
                className="text-[12px]"
              >
                {hidden ? '••••' : formatMoney(monthIn ?? wallet.contributionsMinor, currency)}
              </AppText>
            </View>
          </View>
          <View className="flex-1 flex-row items-center gap-2 rounded-[16px] border border-white/10 bg-white/8 px-3 py-2.5">
            <View className="h-7 w-7 items-center justify-center rounded-full bg-danger/25">
              <Ionicons name="arrow-up" size={13} color="#FFB4AD" />
            </View>
            <View className="flex-1">
              <AppText variant="caption" className="text-[9px] text-white/55">
                {monthOut === undefined ? 'Expenses' : 'This month out'}
              </AppText>
              <AppText
                variant="captionStrong"
                tone="white"
                numberOfLines={1}
                className="text-[12px]"
              >
                {hidden ? '••••' : formatMoney(monthOut ?? wallet.expensesMinor, currency)}
              </AppText>
            </View>
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}
