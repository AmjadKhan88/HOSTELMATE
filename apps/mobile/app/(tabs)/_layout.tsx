import { Pressable, View } from 'react-native';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/text';
import { AdminFab } from '@/components/admin-fab';
import { useActiveGroup } from '@/hooks/useGroup';
import { tapFeedback } from '@/lib/haptics';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

const icons: Record<
  string,
  {
    active: React.ComponentProps<typeof Ionicons>['name'];
    inactive: React.ComponentProps<typeof Ionicons>['name'];
    label: string;
  }
> = {
  index: { active: 'home', inactive: 'home-outline', label: 'Home' },
  wallet: { active: 'wallet', inactive: 'wallet-outline', label: 'Wallet' },
  transactions: { active: 'receipt', inactive: 'receipt-outline', label: 'Ledger' },
  members: { active: 'people', inactive: 'people-outline', label: 'Members' },
  settings: { active: 'settings', inactive: 'settings-outline', label: 'Settings' },
};

type TabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0];

function HostelTabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      className="border-t border-line/80 bg-white"
      style={{
        paddingBottom: Math.max(insets.bottom, 8),
        shadowColor: '#2F2360',
        shadowOffset: { width: 0, height: -6 },
        shadowOpacity: 0.05,
        shadowRadius: 16,
        elevation: 12,
      }}
    >
      <View className="h-[62px] flex-row items-center px-2">
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const options = descriptors[route.key]?.options;
          const icon = icons[route.name];
          if (!icon) return null;

          const onPress = () => {
            tapFeedback();
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          const onLongPress = () => {
            emitter.emit({ type: 'tabLongPress', target: route.key });
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              accessibilityLabel={options?.tabBarAccessibilityLabel ?? icon.label}
              onPress={onPress}
              onLongPress={onLongPress}
              className="flex-1 items-center justify-center active:opacity-60"
            >
              <View
                className={cn(
                  'h-8 w-12 items-center justify-center rounded-[12px]',
                  focused && 'bg-primary-pale',
                )}
              >
                <Ionicons
                  name={focused ? icon.active : icon.inactive}
                  size={21}
                  color={focused ? palette.primary : palette.inkFaint}
                />
              </View>
              <AppText
                variant="caption"
                className={cn(
                  'mt-0.5 text-[10px] leading-[13px]',
                  focused ? 'font-sans-bold text-primary' : 'text-ink-faint',
                )}
              >
                {icon.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function TabsOverlay() {
  const pathname = usePathname();
  const router = useRouter();
  const { can, isAdmin } = useActiveGroup();
  const canRecord = can('recordExpense') || can('recordContribution');
  const visible =
    isAdmin &&
    canRecord &&
    (pathname === '/' || pathname === '/wallet' || pathname === '/transactions');

  return (
    <AdminFab
      visible={visible}
      onPress={() => router.push('/add')}
      label="Add"
    />
  );
}

export default function TabsLayout() {
  return (
    <View className="flex-1 bg-canvas">
      <Tabs
        tabBar={(props) => <HostelTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: '#F7F5FF' },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="wallet" options={{ title: 'Wallet' }} />
        <Tabs.Screen name="transactions" options={{ title: 'Transactions' }} />
        <Tabs.Screen name="members" options={{ title: 'Members' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
      <TabsOverlay />
    </View>
  );
}
