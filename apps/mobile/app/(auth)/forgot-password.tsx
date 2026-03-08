import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InfoBanner } from '@/components/ui/misc';
import { Screen } from '@/components/ui/layout';
import { authApi } from '@/api/auth';
import { getErrorMessage } from '@/lib/api';
import { palette } from '@/theme/palette';

const schema = z.object({
  email: z.string().trim().email('Enter the email you registered with'),
});
type FormValues = z.infer<typeof schema>;

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await authApi.forgotPassword(values.email);
      setDevToken(result.devResetToken ?? null);
      setSent(true);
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
        <AppText variant="subtitle">Reset password</AppText>
      </View>

      <View className="mt-8">
        <View className="mb-5 h-16 w-16 items-center justify-center rounded-[22px] bg-primary-pale">
          <Ionicons name="key-outline" size={28} color={palette.primary} />
        </View>
        <AppText variant="display">Forgot your password?</AppText>
        <AppText variant="body" tone="muted" className="mt-2 max-w-[320px]">
          Enter your account email and we will send a secure reset code. Your hostel data stays
          untouched.
        </AppText>
      </View>

      {sent ? (
        <View className="mt-8">
          <InfoBanner
            tone="success"
            icon="mail-open-outline"
            title="Check your inbox"
            message="If that email belongs to a HostelMate account, a reset code has been sent. The code expires shortly."
          />
          {devToken ? (
            <View className="mt-4 rounded-[22px] border border-warning/20 bg-warning-soft/40 p-4">
              <AppText variant="captionStrong" tone="warning">
                Development reset code
              </AppText>
              <AppText variant="heading" className="mt-1.5 tracking-[2px]">
                {devToken}
              </AppText>
              <AppText variant="caption" tone="muted" className="mt-2">
                Email delivery is not configured in this environment, so the code is shown here.
              </AppText>
            </View>
          ) : null}
          <Button
            title="Enter reset code"
            size="lg"
            className="mt-6"
            onPress={() =>
              router.push({
                pathname: '/(auth)/reset-password',
                params: devToken ? { token: devToken } : {},
              })
            }
          />
          <Pressable
            onPress={() => setSent(false)}
            className="mt-4 items-center py-2 active:opacity-60"
          >
            <AppText variant="captionStrong" tone="muted">
              Use a different email
            </AppText>
          </Pressable>
        </View>
      ) : (
        <View className="mt-8 gap-4">
          {formError ? (
            <InfoBanner tone="danger" icon="alert-circle-outline" title="Could not send a code" message={formError} />
          ) : null}
          <Controller
            control={control}
            name="email"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Email address"
                placeholder="you@hostel.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                autoComplete="email"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.email?.message}
                leftIcon={<Ionicons name="mail-outline" size={18} color={palette.inkFaint} />}
              />
            )}
          />
          <Button
            title="Send reset code"
            size="lg"
            loading={isSubmitting}
            onPress={() => void submit()}
            className="mt-1"
          />
          <View className="mt-2 flex-row items-center justify-center gap-1">
            <AppText variant="caption" tone="muted">
              Remembered it?
            </AppText>
            <Link href="/(auth)/login" asChild>
              <Pressable className="py-1 active:opacity-60">
                <AppText variant="captionStrong" tone="primary">
                  Back to sign in
                </AppText>
              </Pressable>
            </Link>
          </View>
        </View>
      )}
    </Screen>
  );
}
