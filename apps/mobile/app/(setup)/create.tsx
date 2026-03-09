import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  CURRENCIES,
  parseMoneyToMinor,
  type CreateGroupInput,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Input, AmountInput } from '@/components/ui/input';
import { InfoBanner, ListRow, Sheet, toast } from '@/components/ui/misc';
import { AppHeader, Screen } from '@/components/ui/layout';
import { groupApi } from '@/api/groups';
import { getErrorMessage } from '@/lib/api';
import { queryClient, queryKeys } from '@/lib/query';
import { useWorkspaceStore } from '@/store/workspace';
import { palette } from '@/theme/palette';

const schema = z.object({
  name: z.string().trim().min(2, 'Give your hostel a name').max(60),
  description: z.string().trim().max(240).optional().or(z.literal('')),
  monthlyContribution: z
    .string()
    .optional()
    .refine((value) => !value || parseMoneyToMinor(value) !== null, 'Enter a valid amount'),
  deadlineDay: z
    .string()
    .trim()
    .refine((value) => {
      const day = Number(value);
      return Number.isInteger(day) && day >= 1 && day <= 28;
    }, 'Choose a day between 1 and 28'),
});

type FormValues = z.infer<typeof schema>;

export default function CreateGroupScreen() {
  const router = useRouter();
  const [currency, setCurrency] = useState('PKR');
  const [currencySheet, setCurrencySheet] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const selectFromNewGroup = useWorkspaceStore((state) => state.selectFromNewGroup);

  const selectedCurrency = CURRENCIES.find((entry) => entry.code === currency) ?? CURRENCIES[0]!;

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      description: '',
      monthlyContribution: '',
      deadlineDay: '5',
    },
  });

  const monthly = watch('monthlyContribution') ?? '';

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const monthlyMinor = values.monthlyContribution?.trim()
      ? parseMoneyToMinor(values.monthlyContribution, currency)
      : 0;
    if (monthlyMinor === null) {
      setFormError('The monthly contribution amount is not valid.');
      return;
    }

    const payload: CreateGroupInput = {
      name: values.name.trim(),
      description: values.description?.trim() || undefined,
      currency,
      monthlyContributionMinor: monthlyMinor,
      contributionDeadlineDay: Number(values.deadlineDay),
    };

    try {
      const result = await groupApi.create(payload);
      await selectFromNewGroup(result.group.id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.groups });
      toast.success(`${result.group.name} is ready. Welcome home!`);
      router.replace('/(tabs)');
    } catch (error) {
      setFormError(getErrorMessage(error));
    }
  });

  return (
    <Screen scroll keyboard contentContainerClassName="pb-10">
      <AppHeader
        title="Create a hostel"
        subtitle="A private workspace for your flatmates"
        onBack={() => router.back()}
      />
      <View className="mt-3 gap-5 px-5">
        <View className="rounded-[24px] bg-primary-pale/70 p-4">
          <View className="flex-row items-center gap-2">
            <Ionicons name="shield-checkmark" size={17} color={palette.primary} />
            <AppText variant="captionStrong" tone="primary">
              You will be the hostel owner
            </AppText>
          </View>
          <AppText variant="caption" tone="muted" className="mt-1.5 leading-[18px]">
            The owner can never be removed, manages admins and keeps control of sensitive financial
            actions.
          </AppText>
        </View>

        {formError ? (
          <InfoBanner tone="danger" icon="alert-circle-outline" title="Could not create hostel" message={formError} />
        ) : null}

        <Controller
          control={control}
          name="name"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Hostel name"
              placeholder="e.g. Sunrise Residency"
              autoCapitalize="words"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.name?.message}
              leftIcon={<Ionicons name="home-outline" size={18} color={palette.inkFaint} />}
            />
          )}
        />

        <Controller
          control={control}
          name="description"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Description (optional)"
              placeholder="A short note about your hostel"
              multiline
              maxLength={240}
              value={value ?? ''}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.description?.message}
            />
          )}
        />

        <View>
          <AppText variant="captionStrong" tone="muted" className="mb-2">
            Currency
          </AppText>
          <Pressable
            onPress={() => setCurrencySheet(true)}
            className="flex-row items-center gap-3 rounded-[18px] border border-line bg-white px-4 py-3.5 active:opacity-70"
          >
            <View className="h-9 w-9 items-center justify-center rounded-[12px] bg-primary-pale">
              <AppText variant="captionStrong" tone="primary">
                {selectedCurrency.symbol}
              </AppText>
            </View>
            <View className="flex-1">
              <AppText variant="bodyStrong">{selectedCurrency.code}</AppText>
              <AppText variant="caption" tone="muted">
                {selectedCurrency.label}
              </AppText>
            </View>
            <Ionicons name="chevron-down" size={17} color={palette.inkFaint} />
          </Pressable>
          <AppText variant="caption" tone="faint" className="ml-1 mt-1.5">
            The wallet currency cannot be mixed once transactions begin.
          </AppText>
        </View>

        <View>
          <AmountInput
            value={monthly}
            onChangeText={(value) => setValue('monthlyContribution', value)}
            currency={currency}
            symbol={selectedCurrency.symbol}
            label="Default monthly contribution (optional)"
            error={errors.monthlyContribution?.message}
          />
          <AppText variant="caption" tone="faint" className="ml-1 mt-1.5">
            You can change this later in hostel settings. You can also create custom periods.
          </AppText>
        </View>

        <Controller
          control={control}
          name="deadlineDay"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Monthly contribution deadline"
              placeholder="5"
              keyboardType="number-pad"
              maxLength={2}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.deadlineDay?.message}
              hint="Day of the month, from 1 to 28."
              leftIcon={<Ionicons name="calendar-outline" size={18} color={palette.inkFaint} />}
            />
          )}
        />

        <View className="mt-2 flex-row items-center justify-center gap-1.5">
          <Ionicons name="lock-closed-outline" size={12} color={palette.inkFaint} />
          <AppText variant="caption" tone="faint" className="text-[10px]">
            Only invited members can see this workspace.
          </AppText>
        </View>

        <Button
          title="Create hostel"
          size="lg"
          loading={isSubmitting}
          onPress={() => void submit()}
          rightIcon={isSubmitting ? undefined : <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />}
        />
      </View>

      <Sheet
        visible={currencySheet}
        onClose={() => setCurrencySheet(false)}
        title="Wallet currency"
        subtitle="Choose the currency your hostel uses."
        scroll
      >
        <View className="gap-1 pb-2">
          {CURRENCIES.map((entry) => (
            <ListRow
              key={entry.code}
              title={`${entry.code} · ${entry.label}`}
              subtitle={entry.symbol}
              showChevron={false}
              onPress={() => {
                setCurrency(entry.code);
                setValue('monthlyContribution', '');
                setCurrencySheet(false);
              }}
              right={
                currency === entry.code ? (
                  <Ionicons name="checkmark-circle" size={21} color={palette.primary} />
                ) : undefined
              }
            />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
