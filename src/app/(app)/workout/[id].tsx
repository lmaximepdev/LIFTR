import { format } from 'date-fns';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Copy, Ellipsis, Pencil, Trash2, Trophy } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ActionSheet, Avatar, Card, ErrorState, IconButton, LoadingView, Pill, Screen, StatTile, Text, confirm, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { usePreferences } from '@/features/settings/preferences-store';
import { useActiveWorkout } from '@/features/training/active-workout-store';
import { exerciseName, saveTemplate } from '@/features/training/api';
import { formatDuration, formatDurationShort, formatVolume, formatWeight } from '@/features/training/calc';
import { setLabels } from '@/features/training/components/ExerciseCard';
import { useDeleteWorkout, useLanguage, useWorkoutDetail } from '@/features/training/hooks';
import type { ActiveWorkout, SetType, TrackingType } from '@/features/training/types';
import { dateLocale } from '@/lib/dates';
import { errorKey } from '@/lib/errors';
import { useTheme } from '@/theme/ThemeProvider';

export default function WorkoutDetailScreen() {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const lang = useLanguage();
  const units = usePreferences((s) => s.units);
  const { user } = useAuth();
  const { id, celebrate } = useLocalSearchParams<{ id: string; celebrate?: string }>();
  const detail = useWorkoutDetail(id);
  const deleteWorkout = useDeleteWorkout();
  const [menu, setMenu] = useState(false);

  const workout = detail.data;
  const records = useMemo(
    () => (workout?.personal_records ?? []).filter((r) => r.previous_value !== null),
    [workout?.personal_records],
  );

  if (detail.isLoading) return <LoadingView />;
  if (detail.error || !workout) return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;

  const isOwner = workout.user_id === user?.id;
  const author = workout.author as { username: string; display_name: string; avatar_path: string | null } | null;
  const exercises = [...workout.workout_exercises].sort((a, b) => a.position - b.position);

  const toActive = (): ActiveWorkout => ({
    id: workout.id,
    title: workout.title,
    notes: workout.notes ?? '',
    startedAt: workout.started_at,
    timezone: workout.timezone,
    templateId: workout.template_id,
    programId: workout.program_id,
    programDayId: workout.program_day_id,
    exercises: exercises.map((we) => ({
      id: we.id,
      exerciseId: we.exercise!.id,
      name: exerciseName(we.exercise!, lang),
      trackingType: we.exercise!.tracking_type,
      primaryMuscle: we.exercise!.primary_muscle,
      restSeconds: we.rest_seconds,
      notes: we.notes ?? '',
      instructions: null,
      sets: [...we.workout_sets]
        .sort((a, b) => a.position - b.position)
        .map((s) => ({
          id: s.id,
          setType: s.set_type,
          weightKg: s.weight_kg,
          reps: s.reps,
          durationSeconds: s.duration_seconds,
          rpe: s.rpe,
          completed: true,
          completedAt: s.completed_at,
        })),
    })),
  });

  const edit = () => {
    if (!useActiveWorkout.getState().loadForEdit(toActive())) {
      toast.error(t('workout.alreadyActiveBody'));
      return;
    }
    router.push('/workout/active');
  };

  const saveAsRoutine = async () => {
    try {
      await saveTemplate({
        name: workout.title,
        exercises: exercises.map((we) => ({
          exercise_id: we.exercise!.id,
          rest_seconds: we.rest_seconds,
          sets: we.workout_sets
            .filter((s) => s.set_type !== 'warmup')
            .map((s) => ({ type: s.set_type, reps: s.reps, weight_kg: s.weight_kg })),
        })),
      });
      toast.success(t('common.saved'));
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: t('workout.deleteWorkout'),
      message: t('workout.deleteWorkoutConfirm'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteWorkout.mutateAsync(workout.id);
      router.back();
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const setText = (s: { weight_kg: number | null; reps: number | null; duration_seconds: number | null }, tracking: TrackingType) => {
    if (tracking === 'duration') return formatDuration(s.duration_seconds ?? 0);
    if (tracking === 'reps_only') return `${s.reps ?? 0} ${t('units.reps')}`;
    if (tracking !== 'weight_reps' && !s.weight_kg) return `${s.reps ?? 0} ${t('units.reps')}`;
    const prefix = tracking === 'weighted_bodyweight' ? '+' : tracking === 'assisted_bodyweight' ? '−' : '';
    return `${prefix}${formatWeight(s.weight_kg, units)} × ${s.reps ?? 0}`;
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen
        options={{
          title: '',
          headerRight: isOwner ? () => <IconButton icon={Ellipsis} accessibilityLabel={t('common.more')} onPress={() => setMenu(true)} /> : undefined,
        }}
      />
      {celebrate && records.length > 0 ? (
        <Card style={[styles.celebrate, { backgroundColor: colors.recordMuted, borderColor: colors.record }]}>
          <Trophy size={28} color={colors.record} />
          <View style={styles.flex}>
            <Text variant="title3">{t('workout.congrats')}</Text>
            <Text variant="subhead" color="textSecondary">
              {t('records.newRecords', { count: records.length })}
            </Text>
          </View>
        </Card>
      ) : null}

      {!isOwner && author ? (
        <View style={styles.author}>
          <Avatar path={author.avatar_path} name={author.display_name} size={36} />
          <Text variant="bodySemibold">{author.display_name}</Text>
        </View>
      ) : null}
      <View>
        <Text variant="title1">{workout.title}</Text>
        <Text variant="subhead" color="textSecondary">
          {format(new Date(workout.started_at), 'PPPp', { locale: dateLocale(i18n.language) })}
        </Text>
      </View>
      <Card style={styles.stats}>
        <StatTile label={t('workout.duration')} value={formatDurationShort(workout.duration_seconds)} />
        <StatTile label={t('workout.volume')} value={formatVolume(workout.total_volume_kg, units, i18n.language)} />
        <StatTile label={t('workout.sets')} value={String(workout.total_sets)} />
      </Card>
      {workout.notes ? (
        <Text variant="body" color="textSecondary">
          {workout.notes}
        </Text>
      ) : null}

      {exercises.map((we) => {
        if (!we.exercise) return null;
        const sets = [...we.workout_sets].sort((a, b) => a.position - b.position);
        const labels = setLabels(sets.map((s) => ({ setType: s.set_type as SetType })), t);
        const exerciseRecords = records.filter((r) => r.exercise_id === we.exercise!.id);
        return (
          <Card key={we.id} style={styles.exercise} onPress={() => router.push(`/exercise/${we.exercise!.id}`)} accessibilityLabel={exerciseName(we.exercise, lang)}>
            <View style={styles.exerciseHeader}>
              <Text variant="title3" color="accentText" style={styles.flex} numberOfLines={2}>
                {exerciseName(we.exercise, lang)}
              </Text>
              {exerciseRecords.length > 0 ? <Pill label={t('records.newRecord')} tone="record" icon={Trophy} /> : null}
            </View>
            {we.notes ? (
              <Text variant="footnote" color="textSecondary">
                {we.notes}
              </Text>
            ) : null}
            {sets.map((s, i) => (
              <View key={s.id} style={[styles.setRow, { borderRadius: radius.xs }]}>
                <Text variant="subheadMedium" color={s.set_type === 'warmup' ? 'warning' : 'textSecondary'} style={styles.setLabel} tabular>
                  {labels[i]}
                </Text>
                <Text variant="bodyMedium" tabular>
                  {setText(s, we.exercise!.tracking_type)}
                </Text>
              </View>
            ))}
          </Card>
        );
      })}

      <ActionSheet
        visible={menu}
        onClose={() => setMenu(false)}
        actions={[
          { label: t('workout.editWorkout'), icon: Pencil, onPress: edit },
          { label: t('workout.saveAsRoutine'), icon: Copy, onPress: () => void saveAsRoutine() },
          { label: t('workout.deleteWorkout'), icon: Trash2, destructive: true, onPress: () => void remove() },
        ]}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 8, gap: 16 },
  flex: { flex: 1 },
  celebrate: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stats: { flexDirection: 'row', gap: 12 },
  exercise: { gap: 6 },
  exerciseHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  setLabel: { width: 28, textAlign: 'center' },
});
