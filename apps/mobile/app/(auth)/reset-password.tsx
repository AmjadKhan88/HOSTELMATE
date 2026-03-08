import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { passwordSchema } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InfoBanner, toast } from '@/components/ui/misc';
import { Screen } from '@/components/ui/layout';
import { authApi } from '@/api/auth';
import { getErrorMessage } from '@/lib/api';
import { palette } from '@/theme/palette';

const schema = z
  .object({
    token: z.string().trim().min(6, 'Enter the reset code from your email').max(100),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type FormValues = z.infer<typeof schema>;

export default function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      token: typeof params.token === 'string' ? params.token : '',
      password: '',
      confirmPassword: '',
    },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await authApi.resetPassword({ token: values.token, password: values.password });
      toast.success('Password updated. Sign in with your new password.');
      router.replace('/(auth)/login');
    } catch (error) {
      setFormError(getErrorMessage(error));
    }
  });

  return (
    <Screen scroll keyboard contentContainerClassName="px-6 pb-10">
      <View className="flex-row items-center gap-2 pt-2">
        <Link href="/(auth)/login" asChild>
          <Pressable className="h-10 w-10 items-center justify-center rounded-full bg-white active:opacity-60">
            <Ionicons name="chevron-back" size={20} color={palette.ink} />
          </Pressable>
        </Link>
        <AppText variant="subtitle">New password</AppText>
      </View>

      <View className="mt-8">
        <View className="mb-5 h-16 w-16 items-center justify-center rounded-[22px] bg-primary-pale">
          <Ionicons name="lock-open-outline" size={28} color={palette.primary} />
        </View>
        <AppText variant="display">Choose a new password</AppText>
        <AppText variant="body" tone="muted" className="mt-2 max-w-[320px]">
          Use at least 8 characters with a letter and a number. Other active sessions will be signed
          out.
        </AppText>
      </View>

      <View className="mt-8 gap-4">
        {formError ? (
          <InfoBanner
            tone="danger"
            icon="alert-circle-outline"
            title="Could not reset your password"
            message={formError}
          />
        ) : null}

        <Controller
          control={control}
          name="token"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Reset code"
              placeholder="Paste the code from your email"
              autoCapitalize="none"
              autoCorrect={false}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.token?.message}
              leftIcon={<Ionicons name="key-outline" size={18} color={palette.inkFaint} />}
            />
          )}
        />

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="New password"
              placeholder="Enter a new password"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="new-password"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.password?.message}
              leftIcon={<Ionicons name="lock-closed-outline" size={18} color={palette.inkFaint} />}
              rightElement={
                <Pressable
                  onPress={() => setShowPassword((current) => !current)}
                  className="h-8 w-8 items-center justify-center active:opacity-60"
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={19}
                    color={palette.inkMuted}
                  />
                </Pressable>
              }
            />
          )}
        />

        <Controller
          control={control}
          name="confirmPassword"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Confirm new password"
              placeholder="Re-enter the new password"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="new-password"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.confirmPassword?.message}
              leftIcon={<Ionicons name="shield-checkmark-outline" size={18} color={palette.inkFaint} />}
            />
          )}
        />

        <Button
          title="Update password"
          size="lg"
          loading={isSubmitting}
          onPress={() => void submit()}
          className="mt-2"
        />
      </View>
    </Screen>
  );
}
