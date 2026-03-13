import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { formatMoney } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { IconButton } from '@/components/ui/button';
import { Card, InfoBanner } from '@/components/ui/misc';
import { Screen } from '@/components/ui/layout';
import { useWallet } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { palette } from '@/theme/palette';

function ActionCard({
  icon,
  title,
  description,
  onPress,
  tone,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  description: string;
  onPress: () => void;
  tone: 'success' | 'danger' | 'warning';
}) {
  const tones = {
    success: { bg: palette.successSoft, color: palette.success },
    danger: { bg: palette.dangerSoft, color: palette.danger },
    warning: { bg: palette.warningSoft, color: palette.warning },
  };
  const selected = tones[tone];
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3.5 rounded-[24px] border border-line/70 bg-white p-4 active:opacity-70"
    >
      <View
        className="h-14 w-14 items-center justify-center rounded-[18px]"
        style={{ backgroundColor: selected.bg }}
      >
        <Ionicons name={icon} size={25} color={selected.color} />
      </View>
      <View className="flex-1">
        <AppText variant="subtitle">{title}</AppText>
        <AppText variant="caption" tone="muted" className="mt-1 leading-[18px]">
          {description}
        </AppText>
      </View>
      <View className="h-8 w-8 items-center justify-center rounded-full bg-canvas">
        <Ionicons name="arrow-forward" size={15} color={palette.inkMuted} />
      </View>
    </Pressable>
  );
}

export default function AddTransactionHubScreen() {
  const router = useRouter();
  const { group, can, isAdmin, isOwner, currency } = useActiveGroup();
  const walletQuery = useWallet();
  const wallet = walletQuery.data;

  return (
    <Screen scroll edges={['top', 'bottom']} contentContainerClassName="px-5 pb-8">
      <View className="flex-row items-start justify-between">
        <View>
          <AppText variant="caption" tone="primary" className="font-sans-bold uppercase tracking-[0.8px] text-[10px]">
            {group?.name ?? 'Hostel'} · {isOwner ? 'Owner' : isAdmin ? 'Admin' : 'Member'}
          </AppText>
          <AppText variant="display" className="mt-1">
            Add a transaction
          </AppText>
          <AppText variant="caption" tone="muted" className="mt-1">
            Every action updates the ledger instantly.
          </AppText>
        </View>
        <IconButton
          name="close"
          variant="white"
          className="border border-line"
          onPress={() => router.back()}
        />
      </View>

      <Card className="mt-5 flex-row items-center gap-3 p-4">
        <View className="h-11 w-11 items-center justify-center rounded-[15px] bg-primary-pale">
          <Ionicons name="wallet-outline" size={21} color={palette.primary} />
        </View>
        <View className="flex-1">
          <AppText variant="caption" tone="muted">
            Current hostel balance
          </AppText>
          <AppText variant="heading" className="mt-0.5 text-[19px]">
            {wallet ? formatMoney(wallet.balanceMinor, wallet.currency) : 'Loading…'}
          </AppText>
        </View>
        <View className="items-end">
          <AppText variant="caption" tone="faint">
            Ledger entries
          </AppText>
          <AppText variant="captionStrong">{wallet?.transactionCount ?? 0}</AppText>
        </View>
      </Card>

      <View className="mt-5 gap-2.5">
        {can('recordContribution') ? (
          <ActionCard
            icon="arrow-down-circle-outline"
            title="Record contribution"
            description="Log money received from a member, including partial payments."
            tone="success"
            onPress={() => router.replace('/add-contribution')}
          />
        ) : null}
        {can('recordExpense') ? (
          <ActionCard
            icon="bag-handle-outline"
            title="Record expense"
            description="Add a hostel purchase with category, buyer and receipt."
            tone="danger"
            onPress={() => router.replace('/add-expense')}
          />
        ) : null}
        {can('adjustLedger') ? (
          <ActionCard
            icon="options-outline"
            title="Owner adjustment"
            description="Post an audited correction or opening balance adjustment."
            tone="warning"
            onPress={() => router.replace('/wallet/adjustment')}
          />
        ) : null}
      </View>

      {!can('recordContribution') && !can('recordExpense') ? (
        <InfoBanner
          className="mt-5"
          tone="primary"
          icon="lock-closed-outline"
          title="Members submit, admins record"
          message="You can submit a payment proof from the wallet. A hostel admin will review and post it to the ledger."
        />
      ) : (
        <InfoBanner
          className="mt-5"
          tone="warning"
          icon="shield-checkmark-outline"
          title="Permanent by design"
          message="Posted transactions cannot be deleted. If something is wrong, an authorised admin reverses it with a linked reason."
        />
      )}

      <View className="mt-6">
        <AppText variant="captionStrong" tone="faint" className="mb-2 ml-1 text-[10px] uppercase tracking-[0.7px]">
          What happens next
        </AppText>
        <View className="gap-2 rounded-[22px] bg-lilac/60 p-4">
          {[
            'A permanent ledger entry is posted and the wallet balance updates.',
            'Members receive a notification about the new hostel movement.',
            'Reports and contribution progress recalculate automatically.',
          ].map((line, index) => (
            <View key={line} className="flex-row gap-2.5">
              <View className="mt-0.5 h-5 w-5 items-center justify-center rounded-full bg-white">
                <AppText variant="captionStrong" tone="primary" className="text-[9px]">
                  {index + 1}
                </AppText>
              </View>
              <AppText variant="caption" tone="muted" className="flex-1 leading-[18px]">
                {line}
              </AppText>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}
