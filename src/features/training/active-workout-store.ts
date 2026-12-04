/**
 * Séance en cours. Persistée sur l'appareil à CHAQUE modification : fermer
 * l'app, redémarrer le téléphone ou perdre le réseau ne fait jamais perdre une
 * séance. Le chronomètre de repos est stocké sous forme d'horodatage de fin,
 * donc il reste exact même après une fermeture de l'app.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { STORAGE_KEYS, zustandStorage } from '@/lib/storage';
import { uuid } from '@/lib/uuid';

import type { ActiveExercise, ActiveSet, ActiveWorkout, Exercise, PlannedExercise, RestTimerState } from './types';

export interface StartOptions {
  title: string;
  templateId?: string | null;
  programId?: string | null;
  programDayId?: string | null;
  plan?: PlannedExercise[];
  timezone?: string;
}

type ExerciseInput = Pick<Exercise, 'id' | 'name' | 'trackingType' | 'primaryMuscle'>;

interface ActiveWorkoutState {
  workout: ActiveWorkout | null;
  rest: RestTimerState | null;
  start: (options: StartOptions) => boolean;
  /** Charge une séance enregistrée pour la modifier (si aucune séance en cours). */
  loadForEdit: (workout: ActiveWorkout) => boolean;
  /** Met la séance en pause (chrono figé, repos arrêté) / la reprend (retour n°24). */
  pause: () => void;
  resume: () => void;
  discard: () => void;
  setTitle: (title: string) => void;
  setNotes: (notes: string) => void;
  addExercises: (exercises: ExerciseInput[], defaultRestSeconds?: number | null, options?: { warmup?: boolean }) => void;
  /** Déplace un exercice dans l'échauffement ou dans la séance (types de séries ajustés). */
  setExerciseWarmup: (workoutExerciseId: string, warmup: boolean) => void;
  replaceExercise: (workoutExerciseId: string, exercise: ExerciseInput) => void;
  removeExercise: (workoutExerciseId: string) => void;
  moveExercise: (workoutExerciseId: string, direction: -1 | 1) => void;
  setExerciseNotes: (workoutExerciseId: string, notes: string) => void;
  setExerciseRest: (workoutExerciseId: string, seconds: number | null) => void;
  addSet: (workoutExerciseId: string) => void;
  removeSet: (workoutExerciseId: string, setId: string) => void;
  updateSet: (workoutExerciseId: string, setId: string, patch: Partial<Omit<ActiveSet, 'id'>>) => void;
  /** Valide / invalide une série. Les champs vides sont complétés avec `fallback`. */
  toggleSetComplete: (
    workoutExerciseId: string,
    setId: string,
    fallback?: Partial<Pick<ActiveSet, 'weightKg' | 'reps' | 'durationSeconds'>>,
  ) => boolean;
  startRest: (seconds: number, workoutExerciseId: string) => void;
  adjustRest: (deltaSeconds: number) => void;
  stopRest: () => void;
  /** Retire la séance une fois confiée à la file de synchronisation. */
  clearAfterFinish: () => void;
}

export function emptySet(overrides: Partial<ActiveSet> = {}): ActiveSet {
  return {
    id: uuid(),
    setType: 'normal',
    weightKg: null,
    reps: null,
    durationSeconds: null,
    rpe: null,
    completed: false,
    completedAt: null,
    ...overrides,
  };
}

function exerciseFromPlan(plan: PlannedExercise): ActiveExercise {
  const sets = plan.sets.length > 0 ? plan.sets : [{}];
  return {
    id: uuid(),
    exerciseId: plan.exercise.id,
    name: plan.exercise.name,
    trackingType: plan.exercise.trackingType,
    primaryMuscle: plan.exercise.primaryMuscle,
    restSeconds: plan.restSeconds ?? null,
    notes: plan.notes ?? '',
    instructions: plan.instructions ?? null,
    isWarmup: plan.isWarmup ?? false,
    sets: sets.map((s) =>
      emptySet({
        setType: plan.isWarmup ? 'warmup' : s.setType ?? 'normal',
        targetRepsMin: s.reps ?? null,
        targetRepsMax: s.repsMax ?? s.reps ?? null,
        targetWeightKg: s.weightKg ?? null,
        targetDurationSeconds: s.durationSeconds ?? null,
        durationSeconds: null,
      }),
    ),
  };
}

function updateExercise(
  workout: ActiveWorkout,
  workoutExerciseId: string,
  updater: (exercise: ActiveExercise) => ActiveExercise,
): ActiveWorkout {
  return {
    ...workout,
    exercises: workout.exercises.map((e) => (e.id === workoutExerciseId ? updater(e) : e)),
  };
}

function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export const useActiveWorkout = create<ActiveWorkoutState>()(
  persist(
    (set, get) => ({
      workout: null,
      rest: null,

      start: (options) => {
        if (get().workout) return false;
        set({
          rest: null,
          workout: {
            id: uuid(),
            title: options.title,
            notes: '',
            startedAt: new Date().toISOString(),
            timezone: options.timezone ?? deviceTimezone(),
            templateId: options.templateId ?? null,
            programId: options.programId ?? null,
            programDayId: options.programDayId ?? null,
            exercises: (options.plan ?? []).map(exerciseFromPlan),
          },
        });
        return true;
      },

      loadForEdit: (workout) => {
        if (get().workout) return false;
        set({ workout: { ...workout, isEdit: true }, rest: null });
        return true;
      },

      discard: () => set({ workout: null, rest: null }),
      clearAfterFinish: () => set({ workout: null, rest: null }),

      pause: () =>
        set((s) => (s.workout && !s.workout.pausedAt ? { workout: { ...s.workout, pausedAt: new Date().toISOString() }, rest: null } : s)),
      resume: () =>
        set((s) => {
          if (!s.workout?.pausedAt) return s;
          const pausedMs = (s.workout.pausedMs ?? 0) + Math.max(0, Date.now() - Date.parse(s.workout.pausedAt));
          return { workout: { ...s.workout, pausedAt: null, pausedMs } };
        }),

      setTitle: (title) => set((s) => (s.workout ? { workout: { ...s.workout, title } } : s)),
      setNotes: (notes) => set((s) => (s.workout ? { workout: { ...s.workout, notes } } : s)),

      addExercises: (exercises, defaultRestSeconds = null, options = {}) =>
        set((s) => {
          if (!s.workout) return s;
          const warmup = !!options.warmup;
          const added: ActiveExercise[] = exercises.map((exercise) => ({
            id: uuid(),
            exerciseId: exercise.id,
            name: exercise.name,
            trackingType: exercise.trackingType,
            primaryMuscle: exercise.primaryMuscle,
            restSeconds: defaultRestSeconds,
            notes: '',
            instructions: null,
            isWarmup: warmup,
            sets: [emptySet(warmup ? { setType: 'warmup' } : {})],
          }));
          return { workout: { ...s.workout, exercises: [...s.workout.exercises, ...added] } };
        }),

      replaceExercise: (workoutExerciseId, exercise) =>
        set((s) =>
          s.workout
            ? {
                workout: updateExercise(s.workout, workoutExerciseId, (e) => ({
                  ...e,
                  exerciseId: exercise.id,
                  name: exercise.name,
                  trackingType: exercise.trackingType,
                  primaryMuscle: exercise.primaryMuscle,
                  sets: e.sets.map((st) => ({ ...st, weightKg: null, reps: null, durationSeconds: null, completed: false, completedAt: null })),
                })),
              }
            : s,
        ),

      removeExercise: (workoutExerciseId) =>
        set((s) =>
          s.workout
            ? {
                workout: { ...s.workout, exercises: s.workout.exercises.filter((e) => e.id !== workoutExerciseId) },
                rest: s.rest?.exerciseId === workoutExerciseId ? null : s.rest,
              }
            : s,
        ),

      moveExercise: (workoutExerciseId, direction) =>
        set((s) => {
          if (!s.workout) return s;
          const list = [...s.workout.exercises];
          const index = list.findIndex((e) => e.id === workoutExerciseId);
          if (index < 0) return s;
          // On ne permute qu'avec un exercice du même bloc (échauffement ou séance).
          const warmup = !!list[index].isWarmup;
          let target = index + direction;
          while (target >= 0 && target < list.length && !!list[target].isWarmup !== warmup) target += direction;
          if (target < 0 || target >= list.length) return s;
          [list[index], list[target]] = [list[target], list[index]];
          return { workout: { ...s.workout, exercises: list } };
        }),

      setExerciseWarmup: (workoutExerciseId, warmup) =>
        set((s) =>
          s.workout
            ? {
                workout: updateExercise(s.workout, workoutExerciseId, (e) => ({
                  ...e,
                  isWarmup: warmup,
                  sets: e.sets.map((set) => ({ ...set, setType: warmup ? 'warmup' : set.setType === 'warmup' ? 'normal' : set.setType })),
                })),
              }
            : s,
        ),

      setExerciseNotes: (workoutExerciseId, notes) =>
        set((s) => (s.workout ? { workout: updateExercise(s.workout, workoutExerciseId, (e) => ({ ...e, notes })) } : s)),

      setExerciseRest: (workoutExerciseId, seconds) =>
        set((s) =>
          s.workout ? { workout: updateExercise(s.workout, workoutExerciseId, (e) => ({ ...e, restSeconds: seconds })) } : s,
        ),

      addSet: (workoutExerciseId) =>
        set((s) => {
          if (!s.workout) return s;
          return {
            workout: updateExercise(s.workout, workoutExerciseId, (e) => {
              const last = e.sets[e.sets.length - 1];
              // La nouvelle série reprend les valeurs de la précédente (saisie plus rapide).
              const next = emptySet({
                setType: e.isWarmup ? 'warmup' : last?.setType === 'warmup' ? 'normal' : last?.setType ?? 'normal',
                weightKg: last?.weightKg ?? null,
                reps: last?.reps ?? null,
                durationSeconds: last?.durationSeconds ?? null,
                targetRepsMin: last?.targetRepsMin ?? null,
                targetRepsMax: last?.targetRepsMax ?? null,
                targetWeightKg: last?.targetWeightKg ?? null,
                targetDurationSeconds: last?.targetDurationSeconds ?? null,
              });
              return { ...e, sets: [...e.sets, next] };
            }),
          };
        }),

      removeSet: (workoutExerciseId, setId) =>
        set((s) =>
          s.workout
            ? { workout: updateExercise(s.workout, workoutExerciseId, (e) => ({ ...e, sets: e.sets.filter((st) => st.id !== setId) })) }
            : s,
        ),

      updateSet: (workoutExerciseId, setId, patch) =>
        set((s) =>
          s.workout
            ? {
                workout: updateExercise(s.workout, workoutExerciseId, (e) => ({
                  ...e,
                  sets: e.sets.map((st) => (st.id === setId ? { ...st, ...patch } : st)),
                })),
              }
            : s,
        ),

      toggleSetComplete: (workoutExerciseId, setId, fallback) => {
        const workout = get().workout;
        if (!workout) return false;
        const exercise = workout.exercises.find((e) => e.id === workoutExerciseId);
        const current = exercise?.sets.find((st) => st.id === setId);
        if (!exercise || !current) return false;

        if (current.completed) {
          get().updateSet(workoutExerciseId, setId, { completed: false, completedAt: null });
          return false;
        }
        // Consigne du programme/de la routine d'abord, puis la dernière performance (retour n°28).
        const filled = {
          weightKg: current.weightKg ?? current.targetWeightKg ?? fallback?.weightKg ?? null,
          reps: current.reps ?? current.targetRepsMin ?? fallback?.reps ?? null,
          durationSeconds: current.durationSeconds ?? current.targetDurationSeconds ?? fallback?.durationSeconds ?? null,
        };
        const tracking = exercise.trackingType;
        // Échauffement : charge facultative (élastique, poids du corps…) — répétitions ou durée suffisent.
        const valid = exercise.isWarmup
          ? (filled.reps ?? 0) > 0 || (filled.durationSeconds ?? 0) > 0
          : tracking === 'duration'
            ? (filled.durationSeconds ?? 0) > 0
            : (filled.reps ?? 0) > 0 && (tracking !== 'weight_reps' || filled.weightKg !== null);
        if (!valid) return false;
        get().updateSet(workoutExerciseId, setId, {
          ...filled,
          weightKg: tracking === 'reps_only' || tracking === 'duration' ? null : filled.weightKg ?? (tracking === 'weight_reps' ? null : 0),
          completed: true,
          completedAt: new Date().toISOString(),
        });
        return true;
      },

      startRest: (seconds, workoutExerciseId) => {
        if (seconds <= 0) {
          set({ rest: null });
          return;
        }
        set({ rest: { endsAt: Date.now() + seconds * 1000, durationSeconds: seconds, exerciseId: workoutExerciseId } });
      },

      adjustRest: (deltaSeconds) =>
        set((s) => {
          if (!s.rest) return s;
          const endsAt = s.rest.endsAt + deltaSeconds * 1000;
          if (endsAt <= Date.now()) return { rest: null };
          return { rest: { ...s.rest, endsAt, durationSeconds: Math.max(1, s.rest.durationSeconds + deltaSeconds) } };
        }),

      stopRest: () => set({ rest: null }),
    }),
    {
      name: STORAGE_KEYS.activeWorkout,
      storage: zustandStorage,
      version: 1,
      partialize: (s) => ({ workout: s.workout, rest: s.rest }),
    },
  ),
);
