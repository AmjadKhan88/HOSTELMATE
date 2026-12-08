import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/text';
import { shadows, palette } from '@/theme/palette';

export function AdminFab({
  onPress,
  label = 'Add',
  visible = true,
}: {
  onPress: () => void;
  label?: string;
  visible?: boolean;
}) {
  const insets = useSafeAreaInsets();
  if (!visible) return null;

  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', right: 18, bottom: insets.bottom + 86, zIndex: 20 }}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Add a transaction"
        className="flex-row items-center gap-2 active:opacity-90"
        style={shadows.float}
      >
        <LinearGradient
          colors={['#7B5DFF', '#5A3BE0']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          className="h-[58px] w-[58px] flex items-center justify-center rounded-full p-4"
        >
          <Ionicons name="add" size={26} color="#FFFFFF" />
          {/* <AppText variant="captionStrong" tone="white" className="pr-1 text-[12px]">
            {label}
          </AppText> */}
        </LinearGradient>
      </Pressable>
    </View>
  );
}

export function FloatingIconButton({
  icon = 'notifications-outline',
  badge,
  onPress,
}: {
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  badge?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="h-11 w-11 items-center justify-center rounded-full border border-line bg-white active:opacity-70"
    >
      <Ionicons name={icon} size={21} color={palette.ink} />
      {badge && badge > 0 ? (
        <View className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-white bg-danger" />
      ) : null}
    </Pressable>
  );
}
