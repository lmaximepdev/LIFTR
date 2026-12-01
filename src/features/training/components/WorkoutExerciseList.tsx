/**
 * Détail des exercices d'une séance enregistrée : chaque série (charge ×
 * répétitions, durée…), échauffements signalés, records battus mis en avant.
 * Utilisé par l'écran de séance et par le détail d'une publication de séance.
 */
import { router } from 'expo-router';
import { Flame, Trophy } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, Pill, Text } from '@/components/ui';
import { usePreferences } from '@/features/settings/preferences-store';
import { useTheme } from '@/theme/ThemeProvider';

import type { fetchWorkoutDetail } from '../api';
import { exerciseName } from '../api';
import { formatDuration, formatWeight } from '../calc';
import { formatRpe } from '../rpe';
import { useLanguage } from '../hooks';
import type { SetType, TrackingType } from '../types';
import { setLabels } from './ExerciseCard';

export type WorkoutDetailData = Awaited<ReturnType<typeof fetchWorkoutDetail>>;

interface Props {
  workout: WorkoutDetailData;
  /** Notes personnelles des exercices : affichées seulement à l'auteur. */
  showNotes?: boolean;
}

export function WorkoutExerciseList({ workout, showNotes = true }: Props) {
  const { t } = useTranslation();
  const { radius } = useTheme();
  const lang = useLanguage();
  const units = usePreferences((s) => s.units);
  const records = useMemo(() => (workout.personal_records ?? []).filter((r) => r.previous_value !== null), [workout.personal_records]);
  const exercises = useMemo(() => [...workout.workout_exercises].sort((a, b) => a.position - b.position), [workout.workout_exercises]);

  const setText = (s: { weight_kg: number | null; reps: number | null; duration_seconds: number | null }, tracking: TrackingType) => {
    if (tracking === 'duration') return formatDuration(s.duration_seconds ?? 0);
    if (tracking === 'reps_only') return `${s.reps ?? 0} ${t('units.reps')}`;
    if (tracking !== 'weight_reps' && !s.weight_kg) return `${s.reps ?? 0} ${t('units.reps')}`;
    const prefix = tracking === 'weighted_bodyweight' ? '+' : tracking === 'assisted_bodyweight' ? '−' : '';
    return `${prefix}${formatWeight(s.weight_kg, units)} × ${s.reps ?? 0}`;
  };

  // Retour n°19 : l'échauffement s'affiche à part, avant la séance.
  const warmups = exercises.filter((we) => we.is_warmup);
  const mains = exercises.filter((we) => !we.is_warmup);

  const renderExercise = (we: (typeof exercises)[number]) => {
    if (!we.exercise) return null;
    const sets = [...we.workout_sets].sort((a, b) => a.position - b.position);
    const labels = we.is_warmup ? sets.map((_, i) => String(i + 1)) : setLabels(sets.map((s) => ({ setType: s.set_type as SetType })), t);
    const exerciseRecords = records.filter((r) => r.exercise_id === we.exercise!.id);
    return (
      <Card key={we.id} style={styles.exercise} onPress={() => router.push(`/exercise/${we.exercise!.id}`)} accessibilityLabel={exerciseName(we.exercise, lang)}>
        <View style={styles.exerciseHeader}>
          <Text variant="title3" color="accentText" style={styles.flex} numberOfLines={2}>
            {exerciseName(we.exercise, lang)}
          </Text>
          {exerciseRecords.length > 0 ? <Pill label={t('records.newRecord')} tone="record" icon={Trophy} /> : null}
          {we.is_warmup ? <Pill label={t('workout.warmup')} icon={Flame} /> : null}
        </View>
        {showNotes && we.notes ? (
          <Text variant="footnote" color="textSecondary">
            {we.notes}
          </Text>
        ) : null}
        {sets.map((s, i) => (
          <View key={s.id} style={[styles.setRow, { borderRadius: radius.xs }]}>
            <Text variant="subheadMedium" color={s.set_type === 'warmup' && !we.is_warmup ? 'warning' : 'textSecondary'} style={styles.setLabel} tabular>
              {labels[i]}
            </Text>
            <Text variant="bodyMedium" tabular style={styles.flex}>
              {setText(s, we.exercise!.tracking_type)}
            </Text>
            {formatRpe(s.rpe) ? (
              <Text variant="caption" color="textSecondary" tabular accessibilityLabel={`RPE ${formatRpe(s.rpe)}`}>
                RPE {formatRpe(s.rpe)}
              </Text>
            ) : null}
          </View>
        ))}
      </Card>
    );
  };

  return (
    <>
      {warmups.length > 0 ? (
        <Text variant="overline" color="textSecondary">
          {t('workout.warmup')}
        </Text>
      ) : null}
      {warmups.map(renderExercise)}
      {warmups.length > 0 && mains.length > 0 ? (
        <Text variant="overline" color="textSecondary">
          {t('workout.mainBlock')}
        </Text>
      ) : null}
      {mains.map(renderExercise)}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  exercise: { gap: 6 },
  exerciseHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  setLabel: { width: 28, textAlign: 'center' },
});
