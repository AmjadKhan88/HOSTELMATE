import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InfoBanner } from '@/components/ui/misc';
import { getErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { palette } from '@/theme/palette';
import logo from '../../assets/logo-mark.png';

export default function LoginScreen() {
  const router = useRouter();
  const signIn = useAuthStore((state) => state.signIn);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await signIn({
        ...values,
        platform: Platform.OS,
        deviceName: Platform.OS === 'web' ? 'Web browser' : 'HostelMate mobile',
      });
      router.replace('/');
    } catch (error) {
      setFormError(getErrorMessage(error));
    }
  });

  return (
    <SafeAreaView className="flex-1 bg-white" edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <View className="flex-1 px-6">
        <View className="pt-2">
          <View className="flex-row items-center gap-2">
            <Image source={logo} style={{ width: 34, height: 34 }} contentFit="contain" />
            <AppText variant="subtitle">HostelMate</AppText>
          </View>

          <View className="mt-10">
            <AppText variant="display">Welcome back</AppText>
            <AppText variant="body" tone="muted" className="mt-2 max-w-[290px]">
              Sign in to check the wallet, split expenses and keep your hostel on the same page.
            </AppText>
          </View>
        </View>

        <View className="mt-8 gap-4">
          {formError ? (
            <InfoBanner
              tone="danger"
              icon="alert-circle-outline"
              title="Could not sign in"
              message={formError}
            />
          ) : null}

          <Controller
            control={control}
            name="identifier"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Email or username"
                placeholder="you@hostel.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                autoComplete="username"
                textContentType="username"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.identifier?.message}
                leftIcon={<Ionicons name="at-outline" size={18} color={palette.inkFaint} />}
              />
            )}
          />

          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Password"
                placeholder="Enter your password"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="password"
                textContentType="password"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.password?.message}
                leftIcon={<Ionicons name="lock-closed-outline" size={18} color={palette.inkFaint} />}
                rightElement={
                  <Pressable
                    onPress={() => setShowPassword((current) => !current)}
                    className="h-8 w-8 items-center justify-center active:opacity-60"
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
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

          <Link href="/(auth)/forgot-password" asChild>
            <Pressable className="-mt-1 self-end py-1 active:opacity-60">
              <AppText variant="captionStrong" tone="primary">
                Forgot password?
              </AppText>
            </Pressable>
          </Link>

          <Button
            title="Sign in"
            size="lg"
            loading={isSubmitting}
            onPress={() => void submit()}
            className="mt-2"
            rightIcon={
              isSubmitting ? undefined : <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            }
          />
        </View>

        <View className="mt-auto pb-4 pt-8">
          <View className="flex-row items-center justify-center gap-1">
            <AppText variant="caption" tone="muted">
              New to HostelMate?
            </AppText>
            <Link href="/(auth)/register" asChild>
              <Pressable className="py-1 active:opacity-60">
                <AppText variant="captionStrong" tone="primary">
                  Create an account
                </AppText>
              </Pressable>
            </Link>
          </View>
          <View className="mt-5 flex-row items-center justify-center gap-1.5">
            <Ionicons name="shield-checkmark-outline" size={13} color={palette.inkFaint} />
            <AppText variant="caption" tone="faint" className="text-[10px]">
              Bank-level encrypted sessions · Your hostel stays private
            </AppText>
          </View>
        </View>
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
