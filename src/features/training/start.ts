import { router } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { confirm } from '@/components/ui/feedback';

import { useActiveWorkout, type StartOptions } from './active-workout-store';
import { exerciseName } from './api';
import { defaultWorkoutTitleKey } from './calc';
import type { MuscleGroup, PlannedExercise, SetType, TrackingType } from './types';

interface ExerciseRef {
  id: string;
  name: string;
  translations: unknown;
  tracking_type: TrackingType;
  primary_muscle: MuscleGroup;
}

export interface TemplateLike {
  id: string;
  name: string;
  template_exercises: {
    rest_seconds: number | null;
    notes: string | null;
    is_warmup?: boolean | null;
    sets: unknown;
    exercise: ExerciseRef | null;
  }[];
}

export interface ProgramDayLike {
  id: string;
  title: string;
  program_exercises: {
    is_warmup?: boolean | null;
    target_sets: number;
    target_reps_min: number | null;
    target_reps_max: number | null;
    target_weight_kg: number | null;
    rest_seconds: number | null;
    instructions: string | null;
    exercise: ExerciseRef | null;
  }[];
}

const asExercise = (e: ExerciseRef, lang: string) => ({
  id: e.id,
  name: exerciseName({ name: e.name, translations: e.translations as never }, lang),
  trackingType: e.tracking_type,
  primaryMuscle: e.primary_muscle,
});

export function planFromTemplate(template: TemplateLike, lang: string): PlannedExercise[] {
  return template.template_exercises
    .filter((te) => te.exercise)
    .map((te) => {
      const sets = Array.isArray(te.sets) ? (te.sets as { type?: SetType; reps?: number | null; weight_kg?: number | null }[]) : [];
      return {
        exercise: asExercise(te.exercise!, lang),
        restSeconds: te.rest_seconds,
        notes: te.notes,
        isWarmup: !!te.is_warmup,
        sets: sets.map((s) => ({ setType: s.type ?? 'normal', reps: s.reps ?? null, weightKg: s.weight_kg ?? null })),
      };
    });
}

export function planFromProgramDay(day: ProgramDayLike, lang: string): PlannedExercise[] {
  return day.program_exercises
    .filter((pe) => pe.exercise)
    .map((pe) => ({
      exercise: asExercise(pe.exercise!, lang),
      restSeconds: pe.rest_seconds,
      instructions: pe.instructions,
      isWarmup: !!pe.is_warmup,
      sets: Array.from({ length: pe.target_sets }, () => ({
        reps: pe.target_reps_min,
        repsMax: pe.target_reps_max,
        weightKg: pe.target_weight_kg,
      })),
    }));
}

/** Démarre une séance ; si une séance est déjà en cours, propose de la reprendre. */
export function useStartWorkout() {
  const { t } = useTranslation();
  return useCallback(
    async (options: Partial<StartOptions> = {}) => {
      const store = useActiveWorkout.getState();
      if (store.workout) {
        const resume = await confirm({
          title: t('workout.alreadyActive'),
          message: t('workout.alreadyActiveBody'),
          confirmLabel: t('training.resume'),
          cancelLabel: t('common.cancel'),
        });
        if (resume) router.push('/workout/active');
        return false;
      }
      const started = store.start({ title: options.title ?? t(defaultWorkoutTitleKey()), ...options });
      if (started) router.push('/workout/active');
      return started;
    },
    [t],
  );
}
