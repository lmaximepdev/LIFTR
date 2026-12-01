import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { ChevronDown, Dumbbell, Flame, Pause, Play, Plus } from 'lucide-react-native';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EmptyState, IconButton, Text, confirm, toast } from '@/components/ui';
import { usePreferences } from '@/features/settings/preferences-store';
import { useActiveWorkout } from '@/features/training/active-workout-store';
import { activeElapsedSeconds, formatDuration, formatVolume, workoutTotals } from '@/features/training/calc';
import { ExerciseCard } from '@/features/training/components/ExerciseCard';
import { RestTimerBar } from '@/features/training/components/RestTimerBar';
import { RpeSheet } from '@/features/training/components/RpeSheet';
import { WorkoutProgressBar } from '@/features/training/components/WorkoutProgressBar';
import { useKnownBests, useLastPerformance } from '@/features/training/hooks';
import { countCompletedSets, hasIncompleteSets } from '@/features/training/payload';
import { useNow } from '@/hooks/useNow';
import { cancelRestEnd } from '@/services/notifications/local';
import { useTheme } from '@/theme/ThemeProvider';
import { layout } from '@/theme/tokens';

export default function ActiveWorkoutScreen() {
  const { t, i18n } = useTranslation();
  const { colors, typography } = useTheme();
  const workout = useActiveWorkout((s) => s.workout);
  const rest = useActiveWorkout((s) => s.rest);
  const units = usePreferences((s) => s.units);
  const keepAwake = usePreferences((s) => s.keepScreenAwake);
  const now = useNow(1000, !!workout && !workout.pausedAt);
  const exerciseIds = useMemo(() => [...new Set((workout?.exercises ?? []).map((e) => e.exerciseId))], [workout?.exercises]);
  const lastPerformance = useLastPerformance(exerciseIds);
  const bests = useKnownBests();

  useEffect(() => {
    if (!keepAwake || Platform.OS === 'web') return;
    void activateKeepAwakeAsync('liftr-workout').catch(() => undefined);
    return () => {
      void deactivateKeepAwake('liftr-workout').catch(() => undefined);
    };
  }, [keepAwake]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/training'));

  if (!workout) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]}>
        <EmptyState icon={Dumbbell} title={t('errors.notFound')} actionLabel={t('common.back')} onAction={close} />
      </SafeAreaView>
    );
  }

  const totals = workoutTotals(workout);
  const warmups = workout.exercises.filter((e) => e.isWarmup);
  const main = workout.exercises.filter((e) => !e.isWarmup);
  // Chrono hors pauses (retour n°24).
  const elapsed = activeElapsedSeconds(workout, now);
  const paused = !!workout.pausedAt;

  const togglePause = () => {
    if (paused) {
      useActiveWorkout.getState().resume();
      return;
    }
    // La pause arrête aussi le repos en cours et sa notification.
    void cancelRestEnd();
    useActiveWorkout.getState().pause();
  };

  const finish = async () => {
    if (countCompletedSets(workout) === 0) {
      toast.error(t('workout.noCompletedSets'));
      return;
    }
    if (hasIncompleteSets(workout)) {
      const ok = await confirm({
        title: t('workout.incompleteSetsTitle'),
        message: t('workout.incompleteSetsBody'),
        confirmLabel: t('workout.finish'),
        cancelLabel: t('common.cancel'),
      });
      if (!ok) return;
    }
    router.push('/workout/finish');
  };

  const discard = async () => {
    const ok = await confirm({
      title: t('workout.discard'),
      message: t('workout.discardConfirm'),
      confirmLabel: t('common.discard'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    void cancelRestEnd();
    useActiveWorkout.getState().discard();
    router.replace('/training');
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={styles.topBar}>
          <IconButton icon={ChevronDown} accessibilityLabel={t('workout.minimize')} onPress={close} />
          <View style={styles.timer}>
            <Text variant="stat" tabular color={paused ? 'textTertiary' : 'text'} accessibilityLabel={`${t('workout.elapsed')} ${formatDuration(elapsed)}`}>
              {formatDuration(elapsed)}
            </Text>
            <Text variant="caption" color="textSecondary" tabular>
              {t('workout.progress', { done: totals.completedSets, total: totals.totalSets })} · {formatVolume(totals.volumeKg, units, i18n.language)}
            </Text>
          </View>
          <IconButton
            icon={paused ? Play : Pause}
            accessibilityLabel={paused ? t('workout.resumeWorkout') : t('workout.pause')}
            onPress={togglePause}
            testID="workout-pause"
          />
          <Button title={t('workout.finish')} size="sm" onPress={() => void finish()} />
        </View>
        <WorkoutProgressBar completedSets={totals.completedSets} totalSets={totals.totalSets} />
      </View>
      {paused ? (
        <View style={[styles.pausedBanner, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]} testID="workout-paused">
          <Pause size={18} color={colors.textSecondary} />
          <View style={styles.flex}>
            <Text variant="subheadMedium">{t('workout.pausedTitle')}</Text>
            <Text variant="caption" color="textSecondary">
              {t('workout.pausedHint')}
            </Text>
          </View>
          <Button title={t('workout.resumeWorkout')} icon={Play} size="sm" onPress={togglePause} />
        </View>
      ) : null}

      <KeyboardAwareScrollView
          // Les champs charge/répétitions restent visibles au-dessus du clavier.
          bottomOffset={rest ? 140 : 32}
          style={styles.flex}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.content, { paddingBottom: rest ? 240 : 48 }]}
        >
          <TextInput
            value={workout.title}
            onChangeText={(title) => useActiveWorkout.getState().setTitle(title)}
            maxLength={100}
            accessibilityLabel={t('workout.defaultTitle')}
            style={[typography.title1, styles.title, { color: colors.text }]}
          />
          <TextInput
            value={workout.notes}
            onChangeText={(notes) => useActiveWorkout.getState().setNotes(notes)}
            placeholder={t('workout.notesPlaceholder')}
            placeholderTextColor={colors.textTertiary}
            multiline
            maxLength={2000}
            accessibilityLabel={t('workout.notes')}
            style={[typography.subhead, styles.workoutNotes, { color: colors.textSecondary }]}
          />

          {/* Retour n°19 : échauffement à part, exclu du volume, des records et de l'avancement. */}
          <View style={styles.block} testID="warmup-section">
            <View style={styles.blockHeader}>
              <Flame size={18} color={colors.warning} />
              <Text variant="title3" style={styles.flex}>
                {t('workout.warmup')}
              </Text>
              <Text variant="caption" color="textTertiary">
                {t('workout.warmupHint')}
              </Text>
            </View>
            {warmups.map((exercise, index) => (
              <ExerciseCard
                key={exercise.id}
                exercise={exercise}
                index={index}
                count={warmups.length}
                previous={lastPerformance.data?.[exercise.exerciseId]}
                bests={bests.get(exercise.exerciseId)}
              />
            ))}
            <Button title={t('workout.addWarmup')} icon={Flame} variant="secondary" fullWidth onPress={() => router.push('/exercises/picker?mode=warmup')} testID="add-warmup" />
          </View>

          <View style={styles.block}>
            <View style={styles.blockHeader}>
              <Dumbbell size={18} color={colors.accentText} />
              <Text variant="title3" style={styles.flex}>
                {t('workout.mainBlock')}
              </Text>
            </View>
            {main.length === 0 ? (
              <EmptyState compact icon={Dumbbell} title={t('workout.emptyTitle')} message={t('workout.emptyBody')} />
            ) : (
              main.map((exercise, index) => (
                <ExerciseCard
                  key={exercise.id}
                  exercise={exercise}
                  index={index}
                  count={main.length}
                  previous={lastPerformance.data?.[exercise.exerciseId]}
                  bests={bests.get(exercise.exerciseId)}
                />
              ))
            )}
          </View>

          <Button title={t('workout.addExercises')} icon={Plus} size="lg" fullWidth onPress={() => router.push('/exercises/picker?mode=add')} />
          <Button title={t('workout.discard')} variant="danger" fullWidth onPress={() => void discard()} />
      </KeyboardAwareScrollView>
      <RestTimerBar />
      <RpeSheet />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  timer: { flex: 1, alignItems: 'center' },
  content: { padding: 12, gap: 14, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  title: { paddingHorizontal: 4, paddingVertical: 4 },
  workoutNotes: { paddingHorizontal: 4, minHeight: 24 },
  block: { gap: 12 },
  blockHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  pausedBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
});
