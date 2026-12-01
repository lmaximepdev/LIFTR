import { router } from 'expo-router';
import { CloudOff, Timer } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, Pill, Text } from '@/components/ui';
import { usePreferences } from '@/features/settings/preferences-store';
import { exerciseName, type WorkoutListItem } from '@/features/training/api';
import { formatDurationShort, formatVolume, formatWeight } from '@/features/training/calc';
import { useLanguage } from '@/features/training/hooks';
import { relativeTime } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';

/** Résumé compact d'une séance (historique, profil). */
export function WorkoutCard({ workout, pending }: { workout: WorkoutListItem; pending?: boolean }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const lang = useLanguage();
  const units = usePreferences((s) => s.units);
  const exercises = [...workout.workout_exercises].sort((a, b) => a.position - b.position).filter((we) => !we.is_warmup);
  return (
    <Card
      onPress={pending ? undefined : () => router.push(`/workout/${workout.id}`)}
      accessibilityLabel={workout.title}
      style={styles.card}
    >
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="title3" numberOfLines={1}>
            {workout.title}
          </Text>
          <Text variant="footnote" color="textSecondary">
            {relativeTime(workout.started_at, i18n.language)}
          </Text>
        </View>
        {pending ? <Pill label={t('workout.pending')} icon={CloudOff} /> : null}
      </View>
      <View style={styles.stats}>
        <View style={styles.stat}>
          <Timer size={14} color={colors.textSecondary} />
          <Text variant="subheadMedium" tabular>
            {formatDurationShort(workout.duration_seconds)}
          </Text>
        </View>
        <Text variant="subheadMedium" tabular>
          {formatVolume(workout.total_volume_kg, units, i18n.language)}
        </Text>
        <Text variant="subheadMedium" tabular>
          {t('units.sets', { count: workout.total_sets })}
        </Text>
      </View>
      {exercises.slice(0, 4).map((we) =>
        we.exercise ? (
          <View key={we.position} style={styles.exerciseRow}>
            <Text variant="subhead" style={styles.flex} numberOfLines={1}>
              {we.set_count} × {exerciseName(we.exercise, lang)}
            </Text>
            {we.best_set?.weight_kg ? (
              <Text variant="footnote" color="textSecondary" tabular>
                {formatWeight(we.best_set.weight_kg, units)} × {we.best_set.reps ?? 0}
              </Text>
            ) : null}
          </View>
        ) : null,
      )}
      {exercises.length > 4 ? (
        <Text variant="footnote" color="textTertiary">
          +{exercises.length - 4}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  stats: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  exerciseRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
