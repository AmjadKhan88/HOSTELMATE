import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { formatDateShort } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Avatar,
  Badge,
  Card,
  InfoBanner,
  Sheet,
  toast,
} from '@/components/ui/misc';
import {
  AppHeader,
  Screen,
  SectionHeader,
  refreshControlProps,
} from '@/components/ui/layout';
import { getErrorMessage } from '@/lib/api';
import { fileTooLarge, uploadFile } from '@/lib/files';
import { invalidateMe } from '@/lib/query';
import { useAuthStore } from '@/store/auth';
import { useWorkspaceStore } from '@/store/workspace';
import { palette } from '@/theme/palette';

export default function ProfileScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const deleteAccount = useAuthStore((state) => state.deleteAccount);
  const groups = useWorkspaceStore((state) => state.groups);
  const currentGroupId = useWorkspaceStore((state) => state.currentGroupId);
  const current = groups.find((entry) => entry.group.id === currentGroupId);
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl ?? null);
  const [uploading, setUploading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setName(user?.name ?? '');
    setPhone(user?.phone ?? '');
    setAvatarUrl(user?.avatarUrl ?? null);
  }, [user?.name, user?.phone, user?.avatarUrl]);

  const roleLabel =
    current?.membership.effectiveRole === 'OWNER'
      ? 'Owner'
      : current?.membership.effectiveRole === 'ADMIN'
        ? 'Admin'
        : 'Member';

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (name.trim().length < 2) {
        throw new Error('Your name must be at least 2 characters.');
      }
      return updateProfile({
        name: name.trim(),
        phone: phone.trim(),
      });
    },
    onSuccess: async () => {
      await invalidateMe();
      toast.success('Profile updated.');
    },
    onError: (error) => {
      const message = getErrorMessage(error);
      if (message.toLowerCase().includes('name')) setNameError(message);
      toast.error(message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAccount,
    onSuccess: () => {
      setDeleteOpen(false);
      toast.success('Your account was deleted.');
      router.replace('/(auth)/login');
    },
    onError: (error) => setDeleteError(getErrorMessage(error)),
  });

  const pickAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.error('Photo library access is needed to choose a profile picture.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.72,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    if (fileTooLarge(asset.fileSize, 4 * 1024 * 1024)) {
      toast.error('Profile pictures must be smaller than 4 MB.');
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadFile(
        {
          uri: asset.uri,
          name: asset.fileName ?? `avatar-${Date.now()}.jpg`,
          mimeType: asset.mimeType ?? 'image/jpeg',
          size: asset.fileSize,
        },
        'avatar',
      );
      await updateProfile({ avatarUrl: uploaded.url });
      await invalidateMe();
      setAvatarUrl(uploaded.url);
      toast.success('Profile picture updated.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setUploading(false);
    }
  };

  const removeAvatar = async () => {
    setUploading(true);
    try {
      await updateProfile({ avatarUrl: '' });
      await invalidateMe();
      setAvatarUrl(null);
      toast.success('Profile picture removed.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setUploading(false);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      await useAuthStore.getState().refreshUser();
    } finally {
      setRefreshing(false);
    }
  };

  const submitDelete = () => {
    setDeleteError(null);
    if (deleteConfirm.trim() !== 'DELETE') {
      setDeleteError('Type DELETE exactly to confirm.');
      return;
    }
    deleteMutation.mutate();
  };

  return (
    <Screen
      scroll
      keyboard
      edges={['top']}
      contentContainerClassName="px-5 pb-10"
      refreshControl={refreshControlProps(refreshing, () => void refresh())}
    >
      <AppHeader title="Your profile" subtitle="Personal details and account access" />

      <View className="mt-3 items-center rounded-[28px] border border-line/70 bg-white p-5">
        <Pressable
          onPress={() => void pickAvatar()}
          disabled={uploading}
          className="relative active:opacity-80"
        >
          <Avatar name={name || user?.name} uri={avatarUrl} size={92} />
          <View className="absolute -bottom-1 -right-1 h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-primary">
            {uploading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Ionicons name="camera" size={16} color="#FFFFFF" />
            )}
          </View>
        </Pressable>
        <AppText variant="title" className="mt-3 text-[22px]">
          {name || 'Your profile'}
        </AppText>
        <View className="mt-1.5 flex-row items-center gap-2">
          <Badge label={roleLabel} tone={roleLabel === 'Owner' ? 'dark' : roleLabel === 'Admin' ? 'primary' : 'neutral'} />
          <Badge label="Active account" tone="success" />
        </View>
        <AppText variant="caption" tone="faint" className="mt-2">
          @{user?.username} · joined {formatDateShort(user?.createdAt)}
        </AppText>
        <View className="mt-3 flex-row gap-2">
          <Pressable
            onPress={() => void pickAvatar()}
            disabled={uploading}
            className="rounded-full bg-primary-pale px-3.5 py-2 active:opacity-70"
          >
            <AppText variant="captionStrong" tone="primary" className="text-[10px]">
              Change photo
            </AppText>
          </Pressable>
          {avatarUrl ? (
            <Pressable
              onPress={() => void removeAvatar()}
              disabled={uploading}
              className="rounded-full border border-line px-3.5 py-2 active:opacity-70"
            >
              <AppText variant="captionStrong" tone="muted" className="text-[10px]">
                Remove photo
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View className="mt-5 gap-4">
        <Input
          label="Full name"
          value={name}
          maxLength={80}
          onChangeText={(value) => {
            setName(value);
            setNameError(null);
          }}
          error={nameError ?? undefined}
          leftIcon={<Ionicons name="person-outline" size={17} color={palette.inkFaint} />}
        />
        <Input
          label="Phone number"
          value={phone}
          keyboardType="phone-pad"
          maxLength={24}
          placeholder="Optional"
          onChangeText={setPhone}
          leftIcon={<Ionicons name="call-outline" size={17} color={palette.inkFaint} />}
          hint="Used only for your hostel account. Never shown publicly."
        />
        <Input
          label="Email address"
          value={user?.email ?? ''}
          editable={false}
          leftIcon={<Ionicons name="mail-outline" size={17} color={palette.inkFaint} />}
          hint="Email is your sign-in identity and cannot be changed here."
        />
        <Input
          label="Username"
          value={`@${user?.username ?? ''}`}
          editable={false}
          leftIcon={<Ionicons name="at-outline" size={17} color={palette.inkFaint} />}
        />

        <Button
          title="Save profile"
          loading={saveMutation.isPending}
          onPress={() => {
            setNameError(null);
            saveMutation.mutate();
          }}
        />
      </View>

      <View className="mt-6">
        <SectionHeader title="Account access" />
        <Card className="mt-2 px-4 py-1">
          <Pressable
            onPress={() => router.push('/change-password')}
            className="flex-row items-center gap-3 py-3.5 active:opacity-60"
          >
            <View className="h-9 w-9 items-center justify-center rounded-[12px] bg-primary-pale">
              <Ionicons name="key-outline" size={17} color={palette.primary} />
            </View>
            <View className="flex-1">
              <AppText variant="bodyStrong">Change password</AppText>
              <AppText variant="caption" tone="muted" className="mt-0.5">
                Keep your account protected
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={16} color={palette.inkFaint} />
          </Pressable>
          <View className="ml-12 h-px bg-line/80" />
          <Pressable
            onPress={() => router.push('/sessions')}
            className="flex-row items-center gap-3 py-3.5 active:opacity-60"
          >
            <View className="h-9 w-9 items-center justify-center rounded-[12px] bg-success-soft">
              <Ionicons name="phone-portrait-outline" size={17} color={palette.success} />
            </View>
            <View className="flex-1">
              <AppText variant="bodyStrong">Active devices</AppText>
              <AppText variant="caption" tone="muted" className="mt-0.5">
                Review where your account is signed in
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={16} color={palette.inkFaint} />
          </Pressable>
        </Card>
      </View>

      <View className="mt-5">
        <InfoBanner
          tone="primary"
          icon="shield-checkmark-outline"
          title="Your privacy matters"
          message="Your personal details are only visible to members of the hostels you join. They are never shared across workspaces."
        />
      </View>

      <View className="mt-6">
        <SectionHeader title="Danger zone" />
        <View className="mt-2">
          <Button
            title="Delete my account"
            variant="ghost"
            textClassName="text-danger"
            leftIcon={<Ionicons name="trash-outline" size={17} color={palette.danger} />}
            onPress={() => {
              setDeleteConfirm('');
              setDeleteError(null);
              setDeleteOpen(true);
            }}
          />
        </View>
        <AppText variant="caption" tone="faint" className="mt-2 text-center text-[10px]">
          Account deletion is permanent. If you own a hostel, transfer ownership first.
        </AppText>
      </View>

      <Sheet
        visible={deleteOpen}
        onClose={() => {
          if (!deleteMutation.isPending) setDeleteOpen(false);
        }}
        title="Delete your account?"
        subtitle="This cannot be undone."
        scroll
      >
        <View>
          {deleteError ? (
            <InfoBanner
              tone="danger"
              icon="alert-circle-outline"
              title="Account not deleted"
              message={deleteError}
              className="mb-4"
            />
          ) : null}
          <View className="rounded-[18px] bg-danger-soft/50 p-4">
            <AppText variant="caption" tone="danger" className="leading-[18px]">
              You will lose access to every hostel workspace, your profile and all signed-in
              devices. Financial records that belong to a hostel are retained for the group's
              audit trail and are not deleted with your account.
            </AppText>
          </View>
          <View className="mt-4">
            <Input
              label="Type DELETE to confirm"
              placeholder="DELETE"
              autoCapitalize="characters"
              value={deleteConfirm}
              onChangeText={(value) => {
                setDeleteConfirm(value);
                setDeleteError(null);
              }}
              error={deleteError ?? undefined}
            />
          </View>
          <Button
            title="Permanently delete account"
            variant="danger"
            className="mt-5"
            loading={deleteMutation.isPending}
            onPress={submitDelete}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
