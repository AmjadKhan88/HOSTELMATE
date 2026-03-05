import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/ui/text';
import { ListRow, Sheet, toast } from '@/components/ui/misc';
import { fileTooLarge, uploadFile, type UploadableAsset } from '@/lib/files';
import { getErrorMessage } from '@/lib/api';
import { palette } from '@/theme/palette';

export function ReceiptPicker({
  value,
  onChange,
  label = 'Receipt',
  hint = 'Attach a photo or PDF. Receipts are stored securely.',
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  label?: string;
  hint?: string;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);

  const uploadAsset = async (asset: UploadableAsset) => {
    if (fileTooLarge(asset.size)) {
      toast.error('That file is larger than 8 MB. Choose a smaller receipt.');
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadFile(asset, 'receipt');
      setFileName(asset.name);
      onChange(uploaded.url);
      toast.success('Receipt attached.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setUploading(false);
    }
  };

  const waitForSheet = async () => {
    setSheetOpen(false);
    await new Promise((resolve) => setTimeout(resolve, 260));
  };

  const pickFromLibrary = async () => {
    await waitForSheet();
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.error('Photo library access is needed to attach a receipt.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.72,
      allowsMultipleSelection: false,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    await uploadAsset({
      uri: asset.uri,
      name: asset.fileName ?? `receipt-${Date.now()}.jpg`,
      mimeType: asset.mimeType ?? 'image/jpeg',
      size: asset.fileSize,
    });
  };

  const capturePhoto = async () => {
    await waitForSheet();
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      toast.error('Camera access is needed to photograph a receipt.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.72,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    await uploadAsset({
      uri: asset.uri,
      name: asset.fileName ?? `receipt-${Date.now()}.jpg`,
      mimeType: asset.mimeType ?? 'image/jpeg',
      size: asset.fileSize,
    });
  };

  const pickDocument = async () => {
    await waitForSheet();
    const result = await DocumentPicker.getDocumentAsync({
      type: ['image/*', 'application/pdf'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    await uploadAsset({
      uri: asset.uri,
      name: asset.name || `receipt-${Date.now()}`,
      mimeType: asset.mimeType ?? 'application/octet-stream',
      size: asset.size,
    });
  };

  const isPdf = value ? /\.pdf($|\?)/i.test(value) : false;

  return (
    <View>
      <View className="mb-2 flex-row items-center justify-between">
        <AppText variant="captionStrong" tone="muted">
          {label}
        </AppText>
        <AppText variant="caption" tone="faint" className="text-[10px]">
          Optional
        </AppText>
      </View>

      {value ? (
        <View className="flex-row items-center gap-3 rounded-[18px] border border-success/20 bg-success-soft/30 p-3">
          <View className="h-14 w-14 overflow-hidden rounded-[14px] bg-white">
            {isPdf ? (
              <View className="h-full w-full items-center justify-center">
                <Ionicons name="document-text" size={25} color={palette.danger} />
              </View>
            ) : (
              <Image
                source={{ uri: value }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
              />
            )}
          </View>
          <View className="flex-1">
            <AppText variant="captionStrong" tone="success" numberOfLines={1}>
              {fileName ?? 'Receipt attached'}
            </AppText>
            <AppText variant="caption" tone="muted" className="mt-0.5 text-[10px]">
              Securely uploaded and linked to this entry.
            </AppText>
          </View>
          <Pressable
            onPress={() => {
              onChange(null);
              setFileName(null);
            }}
            className="h-9 w-9 items-center justify-center rounded-full bg-white active:opacity-60"
          >
            <Ionicons name="trash-outline" size={17} color={palette.danger} />
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={() => setSheetOpen(true)}
          disabled={uploading}
          className="h-[86px] items-center justify-center rounded-[18px] border border-dashed border-primary/30 bg-primary-wash/60 active:opacity-70"
        >
          {uploading ? (
            <View className="items-center gap-2">
              <ActivityIndicator color={palette.primary} size="small" />
              <AppText variant="caption" tone="muted">
                Uploading receipt…
              </AppText>
            </View>
          ) : (
            <View className="flex-row items-center gap-3">
              <View className="h-10 w-10 items-center justify-center rounded-[14px] bg-primary-pale">
                <Ionicons name="camera-outline" size={20} color={palette.primary} />
              </View>
              <View>
                <AppText variant="captionStrong">Attach receipt</AppText>
                <AppText variant="caption" tone="faint" className="mt-0.5 text-[10px]">
                  Photo, gallery or PDF · max 8 MB
                </AppText>
              </View>
            </View>
          )}
        </Pressable>
      )}

      <AppText variant="caption" tone="faint" className="ml-1 mt-1.5 text-[10px]">
        {hint}
      </AppText>

      <Sheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Attach a receipt"
        subtitle="Choose where the receipt comes from."
      >
        <View className="gap-1">
          <ListRow
            icon="camera-outline"
            title="Take a photo"
            subtitle="Capture the receipt with your camera"
            onPress={() => void capturePhoto()}
            className="py-3.5"
          />
          <ListRow
            icon="images-outline"
            title="Choose from gallery"
            subtitle="Select an existing photo"
            onPress={() => void pickFromLibrary()}
            className="py-3.5"
          />
          <ListRow
            icon="document-attach-outline"
            title="Upload a document"
            subtitle="Images and PDF files"
            onPress={() => void pickDocument()}
            className="py-3.5"
          />
        </View>
      </Sheet>
    </View>
  );
}
