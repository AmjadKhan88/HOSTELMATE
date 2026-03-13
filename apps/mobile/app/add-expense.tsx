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
  parseMoneyToMinor,
  type MemberDTO,
  type PaymentMethod,
  type RecordExpenseInput,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button, IconButton } from '@/components/ui/button';
import { AmountInput, Input } from '@/components/ui/input';
import { Avatar, InfoBanner, ListRow, Sheet, toast } from '@/components/ui/misc';
import { DateField } from '@/components/ui/pickers';
import { Screen } from '@/components/ui/layout';
import { ReceiptPicker } from '@/components/receipt-picker';
import { expenseApi } from '@/api/finance';
import { getErrorMessage } from '@/lib/api';
import { invalidateGroupData } from '@/lib/query';
import { useCategories, useMembers } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

export default function AddExpenseScreen() {
  const router = useRouter();
  const { groupId, group, membership, currency, can } = useActiveGroup();
  const membersQuery = useMembers();
  const categoriesQuery = useCategories();
  const members = (membersQuery.data ?? []).filter((member) => member.status === 'ACTIVE');
  const categories = (categoriesQuery.data ?? []).filter((category) => category.isActive);

  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [buyerId, setBuyerId] = useState<string | null>(null);
  const [purchasedAt, setPurchasedAt] = useState(new Date().toISOString());
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [categorySheet, setCategorySheet] = useState(false);
  const [buyerSheet, setBuyerSheet] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{
    amount?: string;
    category?: string;
    description?: string;
    buyer?: string;
    receipt?: string;
  }>({});
  const categoriesInitialized = useRef(false);

  const symbol = currencyInfo(currency).symbol;
  const selectedCategory = categories.find((category) => category.id === categoryId) ?? null;
  const selectedBuyer = members.find((member) => member.userId === buyerId) ?? null;
  const receiptThreshold = group?.settings.receiptRequiredAboveMinor ?? 0;
  const amountMinor = parseMoneyToMinor(amount, currency) ?? 0;
  const receiptRequired = receiptThreshold > 0 && amountMinor >= receiptThreshold;

  useEffect(() => {
    if (buyerId || !members.length) return;
    const self = members.find((member) => member.userId === membership?.userId);
    setBuyerId(self?.userId ?? members[0]?.userId ?? null);
  }, [buyerId, members, membership?.userId]);

  useEffect(() => {
    if (categoryId || categoriesInitialized.current || !categories.length) return;
    categoriesInitialized.current = true;
    setCategoryId(categories[0]?.id ?? null);
  }, [categories, categoryId]);

  const mutation = useMutation({
    mutationFn: (input: RecordExpenseInput) => expenseApi.create(groupId, input),
    onSuccess: async (result) => {
      await invalidateGroupData(groupId);
      toast.success(
        result.replayed
          ? 'This expense was already recorded — duplicate prevented.'
          : 'Expense posted to the hostel ledger.',
      );
      router.back();
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  });

  const submit = () => {
    setFormError(null);
    const nextErrors: typeof errors = {};
    if (!amountMinor) nextErrors.amount = 'Enter an amount greater than zero.';
    if (!categoryId) nextErrors.category = 'Choose an expense category.';
    if (description.trim().length < 2) nextErrors.description = 'Add a short description.';
    if (!buyerId) nextErrors.buyer = 'Choose who purchased this.';
    if (receiptRequired && !receiptUrl) {
      nextErrors.receipt = `A receipt is required for expenses of ${formatMoney(receiptThreshold, currency)} or more.`;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !categoryId || !buyerId || !amountMinor) return;

    const payload: RecordExpenseInput = {
      amountMinor,
      categoryId,
      description: description.trim(),
      purchasedAt,
      purchasedById: buyerId,
      paymentMethod: method,
      ...(receiptUrl ? { receiptUrl } : {}),
    };
    mutation.mutate(payload);
  };

  if (!can('recordExpense')) {
    return (
      <Screen scroll edges={['top', 'bottom']} contentContainerClassName="px-5 pb-8">
        <IconButton name="close" variant="white" className="border border-line" onPress={() => router.back()} />
        <View className="mt-8">
          <InfoBanner
            tone="danger"
            icon="lock-closed-outline"
            title="Admin permission required"
            message="Only owners and admins can record hostel expenses."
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
            {group?.name ?? 'Hostel'} · Money out
          </AppText>
          <AppText variant="display" className="mt-1">
            Record expense
          </AppText>
          <AppText variant="caption" tone="muted" className="mt-1">
            Every purchase needs a category, a buyer and a clear description.
          </AppText>
        </View>
        <IconButton name="close" variant="white" className="border border-line" onPress={() => router.back()} />
      </View>

      <View className="mt-6 gap-4">
        {formError ? (
          <InfoBanner
            tone="danger"
            icon="alert-circle-outline"
            title="Expense not recorded"
            message={formError}
          />
        ) : null}

        <AmountInput
          value={amount}
          onChangeText={(value) => {
            setAmount(value);
            setErrors((current) => ({ ...current, amount: undefined, receipt: undefined }));
          }}
          currency={currency}
          symbol={symbol}
          label={`Expense amount (${currency})`}
          error={errors.amount}
        />

        <View>
          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Category
          </AppText>
          <Pressable
            onPress={() => setCategorySheet(true)}
            className={cn(
              'flex-row items-center gap-3 rounded-[18px] border bg-white p-3.5 active:opacity-70',
              errors.category ? 'border-danger' : 'border-line',
            )}
          >
            {selectedCategory ? (
              <>
                <View
                  className="h-10 w-10 items-center justify-center rounded-[13px]"
                  style={{ backgroundColor: `${selectedCategory.color}18` }}
                >
                  <Ionicons
                    name={(selectedCategory.icon || 'pricetag-outline') as React.ComponentProps<typeof Ionicons>['name']}
                    size={19}
                    color={selectedCategory.color || palette.primary}
                  />
                </View>
                <View className="flex-1">
                  <AppText variant="bodyStrong">{selectedCategory.name}</AppText>
                  <AppText variant="caption" tone="faint" className="mt-0.5">
                    {selectedCategory.usageCount ?? 0} previous expense
                    {selectedCategory.usageCount === 1 ? '' : 's'}
                  </AppText>
                </View>
              </>
            ) : (
              <>
                <View className="h-10 w-10 items-center justify-center rounded-[13px] bg-primary-pale">
                  <Ionicons name="pricetag-outline" size={19} color={palette.primary} />
                </View>
                <AppText variant="body" tone="faint" className="flex-1">
                  {categoriesQuery.isLoading ? 'Loading categories…' : 'Choose a category'}
                </AppText>
              </>
            )}
            <Ionicons name="chevron-down" size={16} color={palette.inkFaint} />
          </Pressable>
          {errors.category ? (
            <AppText variant="caption" tone="danger" className="ml-1 mt-1.5">
              {errors.category}
            </AppText>
          ) : null}
        </View>

        <Input
          label="What was it for?"
          placeholder="e.g. Kitchen gas refill"
          value={description}
          maxLength={300}
          onChangeText={(value) => {
            setDescription(value);
            setErrors((current) => ({ ...current, description: undefined }));
          }}
          error={errors.description}
        />

        <View>
          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Purchased by
          </AppText>
          <Pressable
            onPress={() => setBuyerSheet(true)}
            className={cn(
              'flex-row items-center gap-3 rounded-[18px] border bg-white p-3 active:opacity-70',
              errors.buyer ? 'border-danger' : 'border-line',
            )}
          >
            {selectedBuyer ? (
              <>
                <Avatar name={selectedBuyer.nickname || selectedBuyer.name} uri={selectedBuyer.avatarUrl} size={40} />
                <View className="flex-1">
                  <AppText variant="bodyStrong">{selectedBuyer.nickname || selectedBuyer.name}</AppText>
                  <AppText variant="caption" tone="faint" className="mt-0.5">
                    @{selectedBuyer.username}
                  </AppText>
                </View>
              </>
            ) : (
              <>
                <View className="h-10 w-10 items-center justify-center rounded-full bg-primary-pale">
                  <Ionicons name="person-outline" size={19} color={palette.primary} />
                </View>
                <AppText variant="body" tone="faint" className="flex-1">
                  {membersQuery.isLoading ? 'Loading members…' : 'Who paid for this?'}
                </AppText>
              </>
            )}
            <Ionicons name="chevron-down" size={16} color={palette.inkFaint} />
          </Pressable>
          {errors.buyer ? (
            <AppText variant="caption" tone="danger" className="ml-1 mt-1.5">
              {errors.buyer}
            </AppText>
          ) : null}
        </View>

        <DateField
          label="Purchase date"
          value={purchasedAt}
          onChange={(value) => {
            if (value) setPurchasedAt(value);
          }}
          maximumDate={new Date()}
        />

        <View>
          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Paid with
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

        <View>
          <ReceiptPicker
            value={receiptUrl}
            onChange={(value) => {
              setReceiptUrl(value);
              if (value) setErrors((current) => ({ ...current, receipt: undefined }));
            }}
            hint={
              receiptRequired
                ? `Receipt is required for expenses of ${formatMoney(receiptThreshold, currency)} or more.`
                : 'Attach proof so members can trust every hostel purchase.'
            }
          />
          {errors.receipt ? (
            <AppText variant="caption" tone="danger" className="ml-1 mt-1.5">
              {errors.receipt}
            </AppText>
          ) : null}
        </View>

        {receiptRequired ? (
          <InfoBanner
            tone="warning"
            icon="receipt-outline"
            title="Receipt required"
            message={`This amount is above your hostel's ${formatMoney(receiptThreshold, currency)} receipt threshold.`}
          />
        ) : null}

        <View className="mt-1 flex-row items-center justify-center gap-1.5">
          <Ionicons name="shield-checkmark-outline" size={12} color={palette.inkFaint} />
          <AppText variant="caption" tone="faint" className="text-[10px]">
            This expense will be visible to every hostel member.
          </AppText>
        </View>

        <Button
          title="Post expense"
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
        visible={categorySheet}
        onClose={() => setCategorySheet(false)}
        title="Expense category"
        subtitle="Choose the closest fit for this purchase."
        scroll
      >
        <View className="gap-0.5">
          {categories.map((category) => (
            <Pressable
              key={category.id}
              onPress={() => {
                setCategoryId(category.id);
                setErrors((current) => ({ ...current, category: undefined }));
                setCategorySheet(false);
              }}
              className="flex-row items-center gap-3 rounded-[16px] px-2 py-3 active:bg-canvas"
            >
              <View
                className="h-10 w-10 items-center justify-center rounded-[13px]"
                style={{ backgroundColor: `${category.color}18` }}
              >
                <Ionicons
                  name={(category.icon || 'pricetag-outline') as React.ComponentProps<typeof Ionicons>['name']}
                  size={19}
                  color={category.color || palette.primary}
                />
              </View>
              <View className="flex-1">
                <AppText variant="bodyStrong">{category.name}</AppText>
                <AppText variant="caption" tone="faint" className="mt-0.5">
                  Used {category.usageCount ?? 0} times
                </AppText>
              </View>
              {categoryId === category.id ? (
                <Ionicons name="checkmark-circle" size={22} color={palette.primary} />
              ) : null}
            </Pressable>
          ))}
          {!categories.length ? (
            <View className="rounded-[18px] bg-canvas p-4">
              <AppText variant="caption" tone="muted" align="center">
                No active expense categories. Add one from hostel settings first.
              </AppText>
              <Button
                title="Manage categories"
                size="sm"
                variant="secondary"
                className="mt-3"
                onPress={() => {
                  setCategorySheet(false);
                  router.push('/categories');
                }}
              />
            </View>
          ) : null}
        </View>
      </Sheet>

      <Sheet
        visible={buyerSheet}
        onClose={() => setBuyerSheet(false)}
        title="Who made the purchase?"
        subtitle="This member will be credited in reports."
        scroll
      >
        <View className="gap-0.5">
          {members.map((member: MemberDTO) => (
            <Pressable
              key={member.id}
              onPress={() => {
                setBuyerId(member.userId);
                setErrors((current) => ({ ...current, buyer: undefined }));
                setBuyerSheet(false);
              }}
              className="flex-row items-center gap-3 rounded-[16px] px-2 py-3 active:bg-canvas"
            >
              <Avatar name={member.nickname || member.name} uri={member.avatarUrl} size={42} />
              <View className="flex-1">
                <AppText variant="bodyStrong">{member.nickname || member.name}</AppText>
                <AppText variant="caption" tone="faint" className="mt-0.5">
                  @{member.username}
                </AppText>
              </View>
              {buyerId === member.userId ? (
                <Ionicons name="checkmark-circle" size={22} color={palette.primary} />
              ) : null}
            </Pressable>
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
