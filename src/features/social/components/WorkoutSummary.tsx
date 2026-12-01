/**
 * Séance publiée, façon Strava (retour de test n°5) : titre en grand, légende,
 * chiffres clés (durée, volume, records ou séries), record le plus marquant mis
 * en avant, exercices sur une ligne. Le détail complet (séries, charges) est
 * affiché en ouvrant la publication.
 */
import { Dumbbell, Trophy } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { usePreferences } from '@/features/settings/preferences-store';
import { exerciseName } from '@/features/training/api';
import { formatDurationShort, formatVolume, formatWeight } from '@/features/training/calc';
import { useLanguage } from '@/features/training/hooks';
import { useTheme } from '@/theme/ThemeProvider';

import type { FeedPost } from '../api';
import { improvedRecords, recordDelta, recordUnit, type PostRecord } from '../workout-summary';

interface Props {
  workout: NonNullable<FeedPost['workout']>;
  caption: string | null;
  /** Écran de détail : légende complète. */
  detail?: boolean;
}

export function WorkoutSummary({ workout, caption, detail }: Props) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const lang = useLanguage();
  const units = usePreferences((s) => s.units);

  const exercises = useMemo(
    // L'échauffement n'apparaît pas dans le résumé publié (retour n°19).
    () => [...workout.workout_exercises].sort((a, b) => a.position - b.position).filter((we) => we.exercise && !we.is_warmup),
    [workout.workout_exercises],
  );
  const names = useMemo(() => new Map(exercises.map((we) => [we.exercise!.id, exerciseName(we.exercise!, lang)])), [exercises, lang]);
  const records = useMemo(() => improvedRecords(workout.personal_records), [workout.personal_records]);
  const top = records[0];

  const deltaText = (record: PostRecord) => {
    const delta = recordDelta(record);
    const unit = recordUnit(record.record_type);
    if (unit === 'reps') return t('post.recordDeltaReps', { count: delta });
    if (unit === 'seconds') return t('post.recordDeltaSeconds', { count: delta });
    return `+${formatWeight(delta, units)}`;
  };

  const shownExercises = exercises.slice(0, 3).map((we) => names.get(we.exercise!.id));
  const hiddenExercises = exercises.length - shownExercises.length;

  return (
    <View style={styles.root}>
      <Text variant="title2" numberOfLines={detail ? undefined : 2}>
        {workout.title}
      </Text>
      {caption ? (
        <Text variant="body" numberOfLines={detail ? undefined : 6}>
          {caption}
        </Text>
      ) : null}

      <View style={styles.stats}>
        <Stat label={t('workout.duration')} value={formatDurationShort(workout.duration_seconds)} />
        <Stat label={t('workout.volume')} value={formatVolume(workout.total_volume_kg, units, i18n.language)} />
        {records.length > 0 ? (
          <Stat label={t('post.records')} value={String(records.length)} icon={<Trophy size={18} color={colors.record} />} />
        ) : (
          <Stat label={t('workout.sets')} value={String(workout.total_sets)} />
        )}
      </View>

      {top ? (
        <View style={[styles.highlight, { backgroundColor: colors.surfaceElevated, borderRadius: radius.md }]}>
          <View style={[styles.medal, { backgroundColor: colors.recordMuted }]}>
            <Trophy size={22} color={colors.record} />
          </View>
          <View style={styles.flex}>
            <Text variant="bodySemibold" numberOfLines={2}>
              {t('post.recordHighlight', { exercise: names.get(top.exercise_id) ?? '' })}
            </Text>
            <View style={styles.deltaRow}>
              <View style={[styles.delta, { backgroundColor: `${colors.success}26`, borderRadius: radius.xs }]}>
                <Text variant="caption" color="success" tabular>
                  ▲ {deltaText(top)}
                </Text>
              </View>
              <Text variant="caption" color="textSecondary">
                {t(`records.${top.record_type}`)}
              </Text>
              {records.length > 1 ? (
                <Text variant="caption" color="textSecondary">
                  {t('post.otherRecords', { count: records.length - 1 })}
                </Text>
              ) : null}
            </View>
          </View>
        </View>
      ) : null}

      {shownExercises.length > 0 ? (
        <View style={styles.exercises}>
          <Dumbbell size={15} color={colors.textSecondary} />
          <Text variant="subhead" color="textSecondary" numberOfLines={2} style={styles.flex}>
            {shownExercises.join(' · ')}
            {hiddenExercises > 0 ? ` · ${t('post.moreExercises', { count: hiddenExercises })}` : ''}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <View style={styles.stat}>
      <Text variant="footnote" color="textSecondary" numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.statValue}>
        {icon}
        <Text variant="stat" tabular numberOfLines={1}>
          {value}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  flex: { flex: 1 },
  stats: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, gap: 2 },
  statValue: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  highlight: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  medal: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  deltaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  delta: { paddingHorizontal: 6, paddingVertical: 2 },
  exercises: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
});
