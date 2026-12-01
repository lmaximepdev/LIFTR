import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { usePreferences } from '@/features/settings/preferences-store';
import { useActiveWorkout } from '@/features/training/active-workout-store';
import { ExerciseList } from '@/features/training/components/ExerciseList';
import { useEditorStore } from '@/features/training/editor-store';
import { useExerciseLibrary } from '@/features/training/hooks';
import type { Exercise } from '@/features/training/types';
import { useTheme } from '@/theme/ThemeProvider';

type Mode = 'add' | 'warmup' | 'replace' | 'routine' | 'program';

/** Sélection d'exercices pour : la séance en cours, un remplacement, une routine ou un jour de programme. */
export default function ExercisePickerScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ mode?: Mode; target?: string; day?: string; warmup?: string }>();
  const mode: Mode = params.mode ?? 'add';
  const single = mode === 'replace';
  const library = useExerciseLibrary();
  const defaultRest = usePreferences((s) => s.defaultRestSeconds);
  const [selected, setSelected] = useState<string[]>([]);

  const commit = (ids: string[]) => {
    const exercises = ids.map((id) => library.byId.get(id)).filter((e): e is Exercise => !!e);
    if (mode === 'add') useActiveWorkout.getState().addExercises(exercises, defaultRest);
    // Retour n°19 : exercices d'échauffement, affichés à part et exclus des statistiques.
    if (mode === 'warmup') useActiveWorkout.getState().addExercises(exercises, Math.min(defaultRest ?? 60, 60), { warmup: true });
    if (mode === 'replace' && params.target && exercises[0]) useActiveWorkout.getState().replaceExercise(params.target, exercises[0]);
    if (mode === 'routine') useEditorStore.getState().addToRoutine(exercises, { warmup: params.warmup === '1' });
    if (mode === 'program' && params.day) useEditorStore.getState().addToProgramDay(Number(params.day), exercises, { warmup: params.warmup === '1' });
    router.back();
  };

  const onPress = (exercise: Exercise) => {
    if (single) {
      commit([exercise.id]);
      return;
    }
    setSelected((s) => (s.includes(exercise.id) ? s.filter((id) => id !== exercise.id) : [...s, exercise.id]));
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: mode === 'replace' ? t('workout.replaceExercise') : mode === 'warmup' || params.warmup === '1' ? t('workout.addWarmup') : t('workout.addExercises'),
          headerRight: () => (
            <Button title={t('exercises.createCustom')} icon={Plus} variant="ghost" size="sm" onPress={() => router.push('/exercises/new')} />
          ),
        }}
      />
      <ExerciseList selectable={!single} selected={new Set(selected)} onPress={onPress} />
      {!single && selected.length > 0 ? (
        <View style={[styles.footer, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
          <Button title={t('exercises.addSelected', { count: selected.length })} size="lg" fullWidth onPress={() => commit(selected)} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footer: { padding: 16, borderTopWidth: StyleSheet.hairlineWidth },
});
