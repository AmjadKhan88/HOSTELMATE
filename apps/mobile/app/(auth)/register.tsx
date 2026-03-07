import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { passwordSchema, type RegisterInput } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InfoBanner } from '@/components/ui/misc';
import { Screen } from '@/components/ui/layout';
import { getErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { palette } from '@/theme/palette';

const registerFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name').max(80),
    username: z
      .string()
      .trim()
      .min(3, 'Username must be at least 3 characters')
      .max(24, 'Use 24 characters or fewer')
      .regex(/^[a-zA-Z0-9_]+$/, 'Use letters, numbers and underscores only'),
    email: z.string().trim().toLowerCase().email('Enter a valid email address').max(160),
    phone: z.string().trim().max(24).optional().or(z.literal('')),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterForm = z.infer<typeof registerFormSchema>;

export default function RegisterScreen() {
  const router = useRouter();
  const signUp = useAuthStore((state) => state.signUp);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      name: '',
      username: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
    },
  });

  const password = watch('password');
  const checks = [
    { label: '8+ characters', ok: password.length >= 8 },
    { label: 'A number', ok: /\d/.test(password) },
    { label: 'A letter', ok: /[A-Za-z]/.test(password) },
  ];

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const payload: RegisterInput = {
      name: values.name.trim(),
      username: values.username.trim().toLowerCase(),
      email: values.email.trim().toLowerCase(),
      phone: values.phone?.trim() || undefined,
      password: values.password,
    };
    try {
      await signUp(payload);
      router.replace('/');
    } catch (error) {
      setFormError(getErrorMessage(error));
    }
  });

  return (
    <Screen scroll keyboard contentContainerClassName="px-6 pb-10">
      <View className="pt-2">
        <View className="mb-8 flex-row items-center gap-2">
          <Link href="/(auth)/login" asChild>
            <Pressable className="h-10 w-10 items-center justify-center rounded-full bg-white active:opacity-60">
              <Ionicons name="chevron-back" size={20} color={palette.ink} />
            </Pressable>
          </Link>
          <AppText variant="subtitle">Create your account</AppText>
        </View>

        <AppText variant="display">A fairer way to share the hostel.</AppText>
        <AppText variant="body" tone="muted" className="mt-2 max-w-[320px]">
          Set up your profile first. You can create a hostel or join one with an invite code next.
        </AppText>
      </View>

      <View className="mt-7 gap-4">
        {formError ? (
          <InfoBanner
            tone="danger"
            icon="alert-circle-outline"
            title="Could not create your account"
            message={formError}
          />
        ) : null}

        <Controller
          control={control}
          name="name"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Full name"
              placeholder="Your name"
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.name?.message}
              leftIcon={<Ionicons name="person-outline" size={18} color={palette.inkFaint} />}
            />
          )}
        />

        <Controller
          control={control}
          name="username"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Username"
              placeholder="e.g. hamza_t"
              autoCapitalize="none"
              autoCorrect={false}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.username?.message}
              hint="Your flatmates can use this to find you."
              leftIcon={<Ionicons name="at-outline" size={18} color={palette.inkFaint} />}
            />
          )}
        />

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Email"
              placeholder="you@hostel.com"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.email?.message}
              leftIcon={<Ionicons name="mail-outline" size={18} color={palette.inkFaint} />}
            />
          )}
        />

        <Controller
          control={control}
          name="phone"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Phone (optional)"
              placeholder="+92 300 0000000"
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.phone?.message}
              leftIcon={<Ionicons name="call-outline" size={18} color={palette.inkFaint} />}
            />
          )}
        />

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Password"
              placeholder="Create a secure password"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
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

        {password.length > 0 ? (
          <View className="-mt-1 flex-row gap-2">
            {checks.map((check) => (
              <View key={check.label} className="flex-row items-center gap-1">
                <Ionicons
                  name={check.ok ? 'checkmark-circle' : 'ellipse-outline'}
                  size={13}
                  color={check.ok ? palette.success : palette.inkFaint}
                />
                <AppText variant="caption" tone={check.ok ? 'success' : 'faint'} className="text-[10px]">
                  {check.label}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}

        <Controller
          control={control}
          name="confirmPassword"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Confirm password"
              placeholder="Re-enter your password"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.confirmPassword?.message}
              leftIcon={<Ionicons name="shield-checkmark-outline" size={18} color={palette.inkFaint} />}
            />
          )}
        />

        <Button
          title="Create account"
          size="lg"
          loading={isSubmitting}
          onPress={() => void submit()}
          className="mt-2"
          rightIcon={isSubmitting ? undefined : <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />}
        />

        <AppText variant="caption" tone="faint" align="center" className="px-3 text-[10px] leading-[16px]">
          By creating an account you agree to keep hostel records accurate and to use HostelMate
          responsibly. Your data is visible only to members of hostels you join.
        </AppText>

        <View className="mt-2 flex-row items-center justify-center gap-1">
          <AppText variant="caption" tone="muted">
            Already have an account?
          </AppText>
          <Link href="/(auth)/login" asChild>
            <Pressable className="py-1 active:opacity-60">
              <AppText variant="captionStrong" tone="primary">
                Sign in
              </AppText>
            </Pressable>
          </Link>
        </View>
      </View>
    </Screen>
  );
}
