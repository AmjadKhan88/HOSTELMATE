import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InfoBanner, ProgressBar, toast } from '@/components/ui/misc';
import { AppHeader, Screen } from '@/components/ui/layout';
import { authApi } from '@/api/auth';
import { getErrorMessage } from '@/lib/api';
import { invalidateMe } from '@/lib/query';
import { saveSession } from '@/lib/session';
import { palette } from '@/theme/palette';

function PasswordField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  hint,
  autoComplete,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  error?: string;
  hint?: string;
  autoComplete?: 'current-password' | 'new-password';
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      label={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      error={error}
      hint={hint}
      secureTextEntry={!visible}
      autoComplete={autoComplete}
      maxLength={72}
      leftIcon={<Ionicons name="lock-closed-outline" size={17} color={palette.inkFaint} />}
      rightElement={
        <Pressable
          onPress={() => setVisible((current) => !current)}
          hitSlop={10}
          className="active:opacity-60"
        >
          <Ionicons
            name={visible ? 'eye-off-outline' : 'eye-outline'}
            size={19}
            color={palette.inkFaint}
          />
        </Pressable>
      }
    />
  );
}

export default function ChangePasswordScreen() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);

  const checks = [
    { label: 'At least 8 characters', met: newPassword.length >= 8 },
    { label: 'Contains a letter', met: /[A-Za-z]/.test(newPassword) },
    { label: 'Contains a number', met: /\d/.test(newPassword) },
  ];
  const strength = checks.filter((check) => check.met).length / checks.length;

  const mutation = useMutation({
    mutationFn: () =>
      authApi.changePassword({
        currentPassword,
        newPassword,
      }),
    onSuccess: async (session) => {
      await saveSession(session);
      await invalidateMe();
      toast.success('Password changed. Other devices were signed out.');
      router.back();
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  });

  const submit = () => {
    setFormError(null);
    const nextErrors: typeof errors = {};
    if (!currentPassword) nextErrors.current = 'Enter your current password.';
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      nextErrors.next = 'Use at least 8 characters with a letter and a number.';
    }
    if (newPassword === currentPassword) {
      nextErrors.next = 'Choose a password different from your current one.';
    }
    if (confirmPassword !== newPassword) {
      nextErrors.confirm = 'The passwords do not match.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    mutation.mutate();
  };

  return (
    <Screen scroll keyboard edges={['top']} contentContainerClassName="px-5 pb-10">
      <AppHeader title="Change password" subtitle="Protect your HostelMate account" />

      <View className="mt-5 rounded-[24px] border border-primary/10 bg-primary-wash p-4">
        <View className="flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-[15px] bg-white">
            <Ionicons name="shield-checkmark-outline" size={22} color={palette.primary} />
          </View>
          <View className="flex-1">
            <AppText variant="bodyStrong">Choose a strong, unique password</AppText>
            <AppText variant="caption" tone="muted" className="mt-0.5">
              Changing your password signs out every other device for safety.
            </AppText>
          </View>
        </View>
      </View>

      <View className="mt-6 gap-4">
        {formError ? (
          <InfoBanner
            tone="danger"
            icon="alert-circle-outline"
            title="Password not changed"
            message={formError}
          />
        ) : null}
        <PasswordField
          label="Current password"
          value={currentPassword}
          onChangeText={(value) => {
            setCurrentPassword(value);
            setErrors((previous) => ({ ...previous, current: undefined }));
          }}
          placeholder="Enter your current password"
          error={errors.current}
          autoComplete="current-password"
        />
        <PasswordField
          label="New password"
          value={newPassword}
          onChangeText={(value) => {
            setNewPassword(value);
            setErrors((previous) => ({ ...previous, next: undefined }));
          }}
          placeholder="Create a new password"
          error={errors.next}
          autoComplete="new-password"
        />

        <View className="rounded-[18px] border border-line/70 bg-white p-4">
          <View className="flex-row items-center justify-between">
            <AppText variant="captionStrong" tone="muted">
              Password strength
            </AppText>
            <AppText
              variant="captionStrong"
              tone={strength === 1 ? 'success' : strength > 0 ? 'warning' : 'faint'}
              className="text-[10px]"
            >
              {strength === 1 ? 'Strong' : strength > 0 ? 'Keep going' : 'Too weak'}
            </AppText>
          </View>
          <ProgressBar
            value={strength}
            height={5}
            className="mt-2"
            barClassName={strength === 1 ? 'bg-success' : strength > 0 ? 'bg-warning' : 'bg-danger'}
          />
          <View className="mt-3 gap-1.5">
            {checks.map((check) => (
              <View key={check.label} className="flex-row items-center gap-2">
                <Ionicons
                  name={check.met ? 'checkmark-circle' : 'ellipse-outline'}
                  size={13}
                  color={check.met ? palette.success : palette.inkFaint}
                />
                <AppText variant="caption" tone={check.met ? 'success' : 'faint'} className="text-[11px]">
                  {check.label}
                </AppText>
              </View>
            ))}
          </View>
        </View>

        <PasswordField
          label="Confirm new password"
          value={confirmPassword}
          onChangeText={(value) => {
            setConfirmPassword(value);
            setErrors((previous) => ({ ...previous, confirm: undefined }));
          }}
          placeholder="Repeat your new password"
          error={errors.confirm}
          autoComplete="new-password"
        />

        <Button
          title="Update password"
          size="lg"
          loading={mutation.isPending}
          onPress={submit}
          leftIcon={
            mutation.isPending ? undefined : (
              <Ionicons name="lock-closed-outline" size={18} color="#FFFFFF" />
            )
          }
        />

        <InfoBanner
          tone="warning"
          icon="information-circle-outline"
          title="You will stay signed in here"
          message="This device keeps its new session. Other active sessions are revoked immediately and will need your new password."
        />
      </View>
    </Screen>
  );
}
