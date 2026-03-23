import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/misc';
import { successFeedback } from '@/lib/haptics';
import { palette } from '@/theme/palette';

function extractCode(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (/^[A-Za-z0-9]{4,32}$/.test(value)) return value.toUpperCase();

  try {
    const url = new URL(value);
    const pathParts = url.pathname.split('/').filter(Boolean);
    const candidate =
      url.searchParams.get('code') ??
      pathParts[pathParts.length - 1] ??
      (url.protocol === 'hostelmate:' ? pathParts[0] : undefined);
    if (candidate && /^[A-Za-z0-9]{4,32}$/.test(candidate)) return candidate.toUpperCase();
  } catch {
    // Fall through to a loose deep-link match.
  }

  const match = value.match(/(?:join\/|code=)([A-Za-z0-9]{4,32})/i);
  return match?.[1]?.toUpperCase() ?? null;
}

export default function ScanScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ context?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const scanned = useRef(false);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [permission, requestPermission]);

  const handleScan = (result: BarcodeScanningResult) => {
    if (scanned.current) return;
    const code = extractCode(result.data);
    if (!code) {
      toast.error('That QR code is not a HostelMate invite.');
      return;
    }
    scanned.current = true;
    successFeedback();
    router.replace({
      pathname: params.context === 'join' ? '/join-hostel' : '/join-hostel',
      params: { code },
    });
  };

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };

  return (
    <View className="flex-1 bg-ink">
      <StatusBar style="light" />
      <SafeAreaView className="flex-1" edges={['top', 'bottom']}>
        <View className="flex-row items-center justify-between px-5 pb-2 pt-1">
          <Pressable
            onPress={close}
            className="h-10 w-10 items-center justify-center rounded-full bg-white/10 active:opacity-60"
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>
          <AppText variant="subtitle" tone="white">
            Scan invite
          </AppText>
          <Pressable
            onPress={() => setTorch((current) => !current)}
            className={`h-10 w-10 items-center justify-center rounded-full active:opacity-60 ${torch ? 'bg-warning' : 'bg-white/10'}`}
          >
            <Ionicons name={torch ? 'flash' : 'flash-outline'} size={20} color="#FFFFFF" />
          </Pressable>
        </View>

        {permission?.granted ? (
          <View className="flex-1">
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              enableTorch={torch}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={handleScan}
            />
            <View className="absolute inset-0 items-center justify-center">
              <View className="h-[248px] w-[248px] justify-between">
                <View className="flex-row justify-between">
                  <View className="h-10 w-10 rounded-tl-[20px] border-l-4 border-t-4 border-white" />
                  <View className="h-10 w-10 rounded-tr-[20px] border-r-4 border-t-4 border-white" />
                </View>
                <View className="flex-row justify-between">
                  <View className="h-10 w-10 rounded-bl-[20px] border-b-4 border-l-4 border-white" />
                  <View className="h-10 w-10 rounded-br-[20px] border-b-4 border-r-4 border-white" />
                </View>
              </View>
              <View className="mt-8 rounded-full bg-ink/70 px-4 py-2">
                <AppText variant="captionStrong" tone="white">
                  Align the QR inside the frame
                </AppText>
              </View>
            </View>

            <View className="absolute bottom-0 left-0 right-0 bg-ink/80 px-6 pb-4 pt-5">
              <View className="flex-row items-start gap-3">
                <View className="mt-0.5 h-9 w-9 items-center justify-center rounded-full bg-primary">
                  <Ionicons name="qr-code-outline" size={18} color="#FFFFFF" />
                </View>
                <View className="flex-1">
                  <AppText variant="bodyStrong" tone="white">
                    Invites only
                  </AppText>
                  <AppText variant="caption" className="mt-1 text-white/60">
                    HostelMate only reads invite QR codes. Photos and camera data never leave your
                    device.
                  </AppText>
                </View>
              </View>
            </View>
          </View>
        ) : (
          <View className="flex-1 items-center justify-center px-8">
            <View className="mb-5 h-20 w-20 items-center justify-center rounded-[28px] bg-white/10">
              <Ionicons name="camera-outline" size={34} color="#FFFFFF" />
            </View>
            <AppText variant="title" tone="white" align="center">
              Camera access needed
            </AppText>
            <AppText variant="body" align="center" className="mt-2 text-white/60">
              Allow camera access to scan a HostelMate invitation QR code.
            </AppText>
            <Button
              title="Allow camera"
              className="mt-6"
              onPress={() => void requestPermission()}
            />
            {permission && !permission.canAskAgain ? (
              <Pressable
                onPress={() => void Linking.openSettings()}
                className="mt-4 py-2 active:opacity-60"
              >
                <AppText variant="captionStrong" tone="primary" style={{ color: palette.primarySoft }}>
                  Open device settings
                </AppText>
              </Pressable>
            ) : null}
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}
