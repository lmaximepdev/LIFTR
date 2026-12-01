import { router, usePathname } from 'expo-router';
import { ChevronUp, Timer } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { activeElapsedSeconds, formatDuration } from '@/features/training/calc';
import { useActiveWorkout } from '@/features/training/active-workout-store';
import { useNow } from '@/hooks/useNow';
import { useTheme } from '@/theme/ThemeProvider';

/** Rappel permanent de la séance en cours, avec accès direct en un geste. */
export function ActiveWorkoutBar() {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const workout = useActiveWorkout((s) => s.workout);
  const rest = useActiveWorkout((s) => s.rest);
  const pathname = usePathname();
  const now = useNow(1000, !!workout && !workout.pausedAt);
  if (!workout || pathname.startsWith('/workout')) return null;

  const elapsed = activeElapsedSeconds(workout, now);
  const paused = !!workout.pausedAt;
  const restLeft = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('training.resume')}, ${workout.title}`}
      onPress={() => router.push('/workout/active')}
      style={({ pressed }) => [
        styles.bar,
        { backgroundColor: pressed ? colors.surfacePressed : colors.surfaceElevated, borderColor: colors.border, borderRadius: radius.lg },
      ]}
    >
      <View style={[styles.pulse, { backgroundColor: paused ? colors.textTertiary : colors.accent }]} />
      <View style={styles.text}>
        <Text variant="subheadMedium" numberOfLines={1}>
          {workout.title}
        </Text>
        <Text variant="caption" color="textSecondary" tabular>
          {formatDuration(elapsed)}
          {paused ? ` · ${t('workout.paused')}` : ''}
          {restLeft > 0 ? ` · ${t('workout.rest', { time: formatDuration(restLeft) })}` : ''}
        </Text>
      </View>
      {restLeft > 0 ? <Timer size={18} color={colors.accentText} /> : null}
      <ChevronUp size={20} color={colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 10, marginBottom: 8, paddingHorizontal: 14, paddingVertical: 10, borderWidth: StyleSheet.hairlineWidth },
  pulse: { width: 10, height: 10, borderRadius: 5 },
  text: { flex: 1 },
});
