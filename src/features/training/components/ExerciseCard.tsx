import { router } from 'expo-router';
import { ArrowDown, ArrowUp, Dumbbell, Ellipsis, Flame, MessageSquareText, Plus, RefreshCw, Timer, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ActionSheet, Button, Card, IconButton, Sheet, Text, confirm, triggerHaptic } from '@/components/ui';
import { usePreferences } from '@/features/settings/preferences-store';
import { useActiveWorkout } from '@/features/training/active-workout-store';
import { formatDuration, type KnownBests } from '@/features/training/calc';
import type { ActiveExercise, PreviousSet, SetType } from '@/features/training/types';
import { cancelRestEnd, scheduleRestEnd } from '@/services/notifications/local';
import { useTheme } from '@/theme/ThemeProvider';

import { SetRow } from './SetRow';
import { useRpePrompt } from '../rpe';

const REST_PRESETS = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];

export function setLabels(sets: { setType: SetType }[], t: (key: string) => string): string[] {
  let n = 0;
  return sets.map((s) => {
    if (s.setType === 'warmup') return t('setTypes.warmupShort');
    n += 1;
    if (s.setType === 'dropset') return `${n}${t('setTypes.dropsetShort')}`;
    if (s.setType === 'failure') return `${n}${t('setTypes.failureShort')}`;
    return String(n);
  });
}

interface ExerciseCardProps {
  exercise: ActiveExercise;
  index: number;
  count: number;
  previous?: PreviousSet[];
  bests?: KnownBests;
}

export function ExerciseCard({ exercise, index, count, previous, bests }: ExerciseCardProps) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const units = usePreferences((s) => s.units);
  const defaultRest = usePreferences((s) => s.defaultRestSeconds);
  const autoRest = usePreferences((s) => s.autoStartRestTimer);
  const store = useActiveWorkout.getState;
  const [menuOpen, setMenuOpen] = useState(false);
  const [restOpen, setRestOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(exercise.notes.length > 0);
  const [setMenu, setSetMenu] = useState<string | null>(null);
  // Échauffement : séries simplement numérotées (elles sont toutes des séries d'échauffement).
  const labels = exercise.isWarmup ? exercise.sets.map((_, i) => String(i + 1)) : setLabels(exercise.sets, t);
  // Cardio (course, vélo, rameur…) : durée saisie en minutes (retour n°21).
  const cardio = exercise.trackingType === 'duration' && exercise.primaryMuscle === 'cardio';
  const rest = exercise.restSeconds ?? defaultRest;
  const showWeight = exercise.trackingType !== 'reps_only' && exercise.trackingType !== 'duration';
  const weightHeader =
    exercise.trackingType === 'weighted_bodyweight'
      ? `+${units}`
      : exercise.trackingType === 'assisted_bodyweight'
        ? `-${units}`
        : units;

  const askRpe = (setId: string) => {
    const index = exercise.sets.findIndex((s) => s.id === setId);
    useRpePrompt.getState().open({
      exerciseId: exercise.id,
      setId,
      exerciseName: exercise.name,
      setLabel: labels[index] ?? String(index + 1),
      current: exercise.sets[index]?.rpe ?? null,
    });
  };

  const onToggle = (setId: string, fallback: Parameters<ReturnType<typeof store>['toggleSetComplete']>[2]) => {
    const completed = store().toggleSetComplete(exercise.id, setId, fallback);
    // Valider une série pendant une pause relance la séance (retour n°24).
    if (completed && store().workout?.pausedAt) store().resume();
    // Pas de ressenti RPE demandé pendant l'échauffement (retour n°19).
    if (completed && !exercise.isWarmup && usePreferences.getState().askRpe) askRpe(setId);
    if (completed && autoRest && rest > 0) {
      store().startRest(rest, exercise.id);
      void scheduleRestEnd(rest, t('workout.restTimer'), t('workout.restDone'));
    } else if (!completed) {
      void cancelRestEnd();
    }
  };

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={exercise.name}
          onPress={() => router.push(`/exercise/${exercise.exerciseId}`)}
          style={styles.titleWrap}
        >
          <Text variant="title3" color="accentText" numberOfLines={2}>
            {exercise.name}
          </Text>
        </Pressable>
        <IconButton icon={Ellipsis} accessibilityLabel={t('common.more')} onPress={() => setMenuOpen(true)} />
      </View>

      {exercise.instructions ? (
        <View style={[styles.instructions, { backgroundColor: colors.surfaceElevated, borderRadius: radius.sm }]}>
          <Text variant="footnote" color="textSecondary">
            {exercise.instructions}
          </Text>
        </View>
      ) : null}

      {notesOpen ? (
        <TextInput
          value={exercise.notes}
          onChangeText={(text) => store().setExerciseNotes(exercise.id, text)}
          placeholder={t('workout.notesPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          multiline
          maxLength={1000}
          accessibilityLabel={t('workout.notes')}
          style={[styles.notes, { color: colors.text, backgroundColor: colors.surfaceElevated, borderRadius: radius.sm }]}
        />
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('workout.restTime')} ${rest > 0 ? formatDuration(rest) : t('workout.restOff')}`}
        onPress={() => setRestOpen(true)}
        style={styles.restChip}
      >
        <Timer size={14} color={colors.accentText} />
        <Text variant="caption" color="accentText">
          {rest > 0 ? t('workout.rest', { time: formatDuration(rest) }) : t('workout.restOff')}
        </Text>
      </Pressable>

      <View style={styles.columns}>
        <Text variant="caption" color="textTertiary" style={styles.colSet} numberOfLines={1}>
          {t('workout.setShort')}
        </Text>
        <Text variant="caption" color="textTertiary" style={styles.colPrev} numberOfLines={1}>
          {t('workout.previousShort')}
        </Text>
        {showWeight ? (
          <Text variant="caption" color="textTertiary" style={styles.colInput} numberOfLines={1}>
            {weightHeader}
          </Text>
        ) : null}
        <Text variant="caption" color="textTertiary" style={styles.colInput} numberOfLines={1}>
          {exercise.trackingType === 'duration' ? `${t('workout.time')} (${cardio ? 'min' : 's'})` : t('workout.reps')}
        </Text>
        <View style={styles.colCheck} />
      </View>

      {exercise.sets.map((set, i) => (
        <SetRow
          key={set.id}
          set={set}
          label={labels[i]}
          tracking={exercise.trackingType}
          units={units}
          previous={previous?.[i]}
          bests={bests}
          onChange={(patch) => store().updateSet(exercise.id, set.id, patch)}
          onToggle={(fallback) => onToggle(set.id, fallback)}
          onEditRpe={exercise.isWarmup ? undefined : () => askRpe(set.id)}
          onOpenMenu={() => setSetMenu(set.id)}
          durationInMinutes={cardio}
        />
      ))}

      <Button
        title={t('workout.addSet')}
        icon={Plus}
        variant="secondary"
        size="sm"
        onPress={() => store().addSet(exercise.id)}
        style={styles.addSet}
      />

      <ActionSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={exercise.name}
        actions={[
          { label: t('workout.notes'), icon: MessageSquareText, onPress: () => setNotesOpen(true) },
          { label: t('workout.restTime'), icon: Timer, onPress: () => setRestOpen(true) },
          ...(index > 0 ? [{ label: t('workout.moveUp'), icon: ArrowUp, onPress: () => store().moveExercise(exercise.id, -1) }] : []),
          ...(index < count - 1 ? [{ label: t('workout.moveDown'), icon: ArrowDown, onPress: () => store().moveExercise(exercise.id, 1) }] : []),
          exercise.isWarmup
            ? { label: t('workout.moveToWorkout'), icon: Dumbbell, onPress: () => store().setExerciseWarmup(exercise.id, false) }
            : { label: t('workout.moveToWarmup'), icon: Flame, onPress: () => store().setExerciseWarmup(exercise.id, true) },
          {
            label: t('workout.replaceExercise'),
            icon: RefreshCw,
            onPress: () => router.push(`/exercises/picker?mode=replace&target=${exercise.id}`),
          },
          {
            label: t('workout.removeExercise'),
            icon: Trash2,
            destructive: true,
            onPress: async () => {
              const ok = await confirm({
                title: t('workout.removeExercise'),
                message: exercise.name,
                confirmLabel: t('common.remove'),
                cancelLabel: t('common.cancel'),
                destructive: true,
              });
              if (ok) store().removeExercise(exercise.id);
            },
          },
        ]}
      />

      <Sheet visible={restOpen} onClose={() => setRestOpen(false)} title={t('workout.restTime')}>
        <View style={styles.presets}>
          {REST_PRESETS.map((seconds) => {
            const selected = (exercise.restSeconds ?? defaultRest) === seconds;
            return (
              <Pressable
                key={seconds}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => {
                  triggerHaptic('light');
                  store().setExerciseRest(exercise.id, seconds);
                  setRestOpen(false);
                }}
                style={[
                  styles.preset,
                  { borderRadius: radius.md, backgroundColor: selected ? colors.accent : colors.surfaceElevated },
                ]}
              >
                <Text variant="bodySemibold" style={{ color: selected ? colors.onAccent : colors.text }} tabular>
                  {seconds === 0 ? t('workout.restOff') : formatDuration(seconds)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Sheet>

      <ActionSheet
        visible={setMenu !== null}
        onClose={() => setSetMenu(null)}
        title={t('workout.setType')}
        actions={[
          ...(['normal', 'warmup', 'dropset', 'failure'] as SetType[]).map((type) => ({
            label: t(`setTypes.${type}`),
            onPress: () => setMenu && store().updateSet(exercise.id, setMenu, { setType: type }),
          })),
          {
            label: t('workout.deleteSet'),
            icon: Trash2,
            destructive: true,
            onPress: () => setMenu && store().removeSet(exercise.id, setMenu),
          },
        ]}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, paddingHorizontal: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titleWrap: { flex: 1 },
  instructions: { padding: 10 },
  notes: { minHeight: 44, padding: 10, fontSize: 15 },
  restChip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 2 },
  columns: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, marginTop: 4 },
  colSet: { width: 34, textAlign: 'center' },
  colPrev: { width: 64, textAlign: 'center' },
  colInput: { flex: 1, minWidth: 52, textAlign: 'center' },
  colCheck: { width: 44 },
  addSet: { marginTop: 4 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 20, paddingBottom: 12 },
  preset: { width: '30%', flexGrow: 1, height: 52, alignItems: 'center', justifyContent: 'center' },
});
