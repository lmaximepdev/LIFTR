import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Text, toast, triggerHaptic } from '@/components/ui';
import { useActiveWorkout } from '@/features/training/active-workout-store';
import { formatDuration } from '@/features/training/calc';
import { useNow } from '@/hooks/useNow';
import { cancelRestEnd, scheduleRestEnd } from '@/services/notifications/local';
import { useTheme } from '@/theme/ThemeProvider';

/** Chronomètre de repos (basé sur un horodatage de fin : exact même après fermeture de l'app). */
export function RestTimerBar() {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const rest = useActiveWorkout((s) => s.rest);
  const now = useNow(250, !!rest);
  const notified = useRef<number | null>(null);
  const remaining = rest ? Math.max(0, (rest.endsAt - now) / 1000) : 0;

  useEffect(() => {
    if (!rest || remaining > 0 || notified.current === rest.endsAt) return;
    notified.current = rest.endsAt;
    triggerHaptic('success');
    toast.success(t('workout.restDone'));
    useActiveWorkout.getState().stopRest();
  }, [rest, remaining, t]);

  if (!rest) return null;
  const progress = Math.min(1, remaining / Math.max(1, rest.durationSeconds));

  const adjust = (delta: number) => {
    useActiveWorkout.getState().adjustRest(delta);
    const next = useActiveWorkout.getState().rest;
    if (next) void scheduleRestEnd((next.endsAt - Date.now()) / 1000, t('workout.restTimer'), t('workout.restDone'));
    else void cancelRestEnd();
  };

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.bar, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, paddingBottom: insets.bottom + 10, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }]}
    >
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: colors.accent }]} />
      </View>
      <View style={styles.row}>
        <Button title="−15 s" variant="secondary" size="sm" onPress={() => adjust(-15)} />
        <View style={styles.center}>
          <Text variant="caption" color="textSecondary">
            {t('workout.restTimer')}
          </Text>
          <Text variant="statLarge" tabular accessibilityLabel={`${t('workout.restTimer')} ${formatDuration(remaining)}`}>
            {formatDuration(Math.ceil(remaining))}
          </Text>
        </View>
        <Button title="+15 s" variant="secondary" size="sm" onPress={() => adjust(15)} />
      </View>
      <Button
        title={t('workout.skipRest')}
        variant="ghost"
        size="sm"
        onPress={() => {
          useActiveWorkout.getState().stopRest();
          void cancelRestEnd();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, paddingHorizontal: 16, gap: 8, borderWidth: StyleSheet.hairlineWidth },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  center: { alignItems: 'center' },
});
