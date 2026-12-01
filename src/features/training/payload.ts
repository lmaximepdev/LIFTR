import { isSetLoggable, pausedMsAt } from './calc';
import type { ActiveWorkout } from './types';

export interface SaveWorkoutPayload {
  id: string;
  title: string;
  notes: string | null;
  started_at: string;
  ended_at: string;
  timezone: string;
  template_id: string | null;
  program_id: string | null;
  program_day_id: string | null;
  client_created_at: string;
  /** Temps passé en pause (s), exclu de la durée par le serveur (retour n°24). */
  paused_seconds?: number;
  exercises: {
    id: string;
    exercise_id: string;
    notes: string | null;
    rest_seconds: number | null;
    /** Exercice d'échauffement (séries forcées en « warmup » par le serveur). */
    is_warmup?: boolean;
    sets: {
      id: string;
      set_type: string;
      weight_kg: number | null;
      reps: number | null;
      duration_seconds: number | null;
      rpe: number | null;
      completed_at: string | null;
    }[];
  }[];
}

const SIX_HOURS = 6 * 60 * 60 * 1000;
const MAX_DURATION = 24 * 60 * 60 * 1000 - 1000;

/**
 * Heure de fin : maintenant, sauf si la séance est restée ouverte très
 * longtemps (oubli) — on prend alors l'heure de la dernière série validée.
 */
export function resolveEndTime(workout: ActiveWorkout, now = new Date()): Date {
  const start = Date.parse(workout.startedAt);
  let end = now.getTime();
  if (end - start > SIX_HOURS) {
    const lastSet = workout.exercises
      .flatMap((e) => e.sets)
      .filter((s) => s.completed && s.completedAt)
      .map((s) => Date.parse(s.completedAt as string))
      .reduce((max, t) => Math.max(max, t), start);
    end = lastSet + 60_000;
  }
  return new Date(Math.min(Math.max(end, start), start + MAX_DURATION));
}

/** Construit l'envoi pour `save_workout` : uniquement les séries validées et exploitables. */
export function buildSaveWorkoutPayload(workout: ActiveWorkout, fallbackTitle: string, now = new Date()): SaveWorkoutPayload {
  const endedAt = resolveEndTime(workout, now);
  const exercises = workout.exercises
    .map((exercise) => ({
      ...exercise,
      // Échauffement : la charge est facultative (élastique, poids du corps…), des répétitions ou une durée suffisent.
      sets: exercise.sets.filter(
        (s) =>
          s.completed &&
          (exercise.isWarmup ? (s.reps ?? 0) > 0 || (s.durationSeconds ?? 0) > 0 || s.weightKg !== null : isSetLoggable(s, exercise.trackingType)),
      ),
    }))
    .filter((exercise) => exercise.sets.length > 0);

  return {
    id: workout.id,
    title: workout.title.trim() || fallbackTitle,
    notes: workout.notes.trim() || null,
    started_at: workout.startedAt,
    ended_at: endedAt.toISOString(),
    timezone: workout.timezone,
    template_id: workout.templateId,
    program_id: workout.programId,
    program_day_id: workout.programDayId,
    client_created_at: now.toISOString(),
    paused_seconds: Math.round(pausedMsAt(workout, endedAt.getTime()) / 1000),
    exercises: exercises.map((exercise) => ({
      id: exercise.id,
      exercise_id: exercise.exerciseId,
      notes: exercise.notes.trim() || null,
      rest_seconds: exercise.restSeconds,
      is_warmup: !!exercise.isWarmup,
      sets: exercise.sets.map((s) => ({
        id: s.id,
        set_type: exercise.isWarmup ? 'warmup' : s.setType,
        weight_kg: s.weightKg,
        reps: s.reps,
        duration_seconds: s.durationSeconds,
        rpe: s.rpe,
        completed_at: s.completedAt,
      })),
    })),
  };
}

export function countCompletedSets(workout: ActiveWorkout): number {
  return workout.exercises.reduce(
    (sum, e) => sum + e.sets.filter((s) => s.completed && isSetLoggable(s, e.trackingType)).length,
    0,
  );
}

export function hasIncompleteSets(workout: ActiveWorkout): boolean {
  return workout.exercises.some((e) => e.sets.some((s) => !s.completed));
}
