import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { LucideIcon } from 'lucide-react-native';
import { Bell, Compass, Dumbbell, House, User } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, Text, triggerHaptic } from '@/components/ui';
import { useUnreadNotificationsCount } from '@/features/notifications/hooks';
import { useActiveWorkout } from '@/features/training/active-workout-store';
import { useTheme } from '@/theme/ThemeProvider';

import { ActiveWorkoutBar } from './ActiveWorkoutBar';

const ICONS: Record<string, LucideIcon> = {
  index: House,
  explore: Compass,
  training: Dumbbell,
  activity: Bell,
  profile: User,
};

const LABEL_KEYS: Record<string, string> = {
  index: 'tabs.home',
  explore: 'tabs.explore',
  training: 'tabs.training',
  activity: 'tabs.activity',
  profile: 'tabs.profile',
};

export function LiftrTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const unread = useUnreadNotificationsCount();
  const workoutActive = useActiveWorkout((s) => s.workout !== null);

  return (
    <View>
      <ActiveWorkoutBar />
      <View
        accessibilityRole="tablist"
        style={[styles.bar, { backgroundColor: colors.tabBar, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 8) }]}
      >
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const Icon = ICONS[route.name] ?? House;
          const label = t(LABEL_KEYS[route.name] ?? route.name);
          const isCenter = route.name === 'training';
          const tint = focused ? colors.accentText : colors.textTertiary;

          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              triggerHaptic('light');
              navigateToTab(route.key);
            }
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={route.name === 'activity' && unread > 0 ? `${label}, ${unread}` : label}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              style={styles.item}
            >
              {isCenter ? (
                <View style={[styles.center, { backgroundColor: colors.accent }]}>
                  <Icon size={24} color={colors.onAccent} strokeWidth={2.4} />
                  {workoutActive ? <View style={[styles.liveDot, { backgroundColor: colors.danger, borderColor: colors.tabBar }]} /> : null}
                </View>
              ) : (
                <View>
                  <Icon size={24} color={tint} strokeWidth={focused ? 2.4 : 2} />
                  {route.name === 'activity' ? <Badge count={unread} style={styles.badge} /> : null}
                </View>
              )}
              <Text variant="caption" style={[styles.label, { color: isCenter ? colors.text : tint }]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, minHeight: 48 },
  center: { width: 48, height: 36, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: -4 },
  liveDot: { position: 'absolute', top: -3, right: -3, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  badge: { position: 'absolute', top: -6, right: -12 },
  label: { fontSize: 11 },
});
