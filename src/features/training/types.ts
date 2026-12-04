import type { Database } from '@/types/database';

export type MuscleGroup = Database['public']['Enums']['muscle_group'];
export type Equipment = Database['public']['Enums']['equipment_type'];
export type TrackingType = Database['public']['Enums']['tracking_type'];
export type SetType = Database['public']['Enums']['set_type'];
export type RecordType = Database['public']['Enums']['record_type'];

/** Exercice tel qu'utilisé dans l'app (bibliothèque + traductions résolues). */
export interface Exercise {
  id: string;
  slug: string | null;
  ownerId: string | null;
  name: string;
  description: string | null;
  instructions: string[];
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment;
  trackingType: TrackingType;
  mechanics: 'compound' | 'isolation' | null;
  /** Discipline (bibliothèque système) : musculation, cardio, mobilité… (retour n°21). */
  discipline: Discipline | null;
  mediaPath: string | null;
  isArchived: boolean;
}

export const DISCIPLINES = ['strength', 'cardio', 'bodyweight', 'functional', 'olympic', 'kettlebell', 'plyometrics', 'core', 'mobility'] as const;
export type Discipline = (typeof DISCIPLINES)[number];

export interface ActiveSet {
  id: string;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  rpe: number | null;
  completed: boolean;
  completedAt: string | null;
  /** Objectifs issus d'une routine / d'un programme (affichés en indication). */
  targetRepsMin?: number | null;
  targetRepsMax?: number | null;
  targetWeightKg?: number | null;
  /** Durée visée par le programme (retour n°27). */
  targetDurationSeconds?: number | null;
}

export interface ActiveExercise {
  id: string;
  exerciseId: string;
  name: string;
  trackingType: TrackingType;
  primaryMuscle: MuscleGroup;
  restSeconds: number | null;
  notes: string;
  /** Consignes du coach (programme attribué). */
  instructions: string | null;
  /** Exercice d'échauffement : affiché à part, exclu du volume, des records et de l'avancement (retour n°19). */
  isWarmup?: boolean;
  sets: ActiveSet[];
}

export interface ActiveWorkout {
  id: string;
  title: string;
  notes: string;
  startedAt: string;
  timezone: string;
  templateId: string | null;
  programId: string | null;
  programDayId: string | null;
  exercises: ActiveExercise[];
  /** Modification d'une séance déjà enregistrée (même identifiant ⇒ remplacement). */
  isEdit?: boolean;
  /** Pause en cours depuis cette date (retour n°24). */
  pausedAt?: string | null;
  /** Temps total déjà passé en pause (ms), hors pause en cours. */
  pausedMs?: number;
}

export interface RestTimerState {
  endsAt: number;
  durationSeconds: number;
  exerciseId: string;
}

/** Séries planifiées (routine ou programme) servant à pré-remplir une séance. */
export interface PlannedExercise {
  exercise: Pick<Exercise, 'id' | 'name' | 'trackingType' | 'primaryMuscle'>;
  restSeconds?: number | null;
  notes?: string | null;
  instructions?: string | null;
  isWarmup?: boolean;
  sets: { setType?: SetType; reps?: number | null; repsMax?: number | null; weightKg?: number | null; durationSeconds?: number | null }[];
}

/** Performances précédentes d'un exercice (dernière séance). */
export interface PreviousSet {
  position: number;
  set_type: SetType;
  weight_kg: number | null;
  reps: number | null;
  duration_seconds: number | null;
}

export interface NewRecord {
  exercise_id: string;
  record_type: RecordType;
  value: number;
  previous_value: number | null;
  weight_kg: number | null;
  reps: number | null;
  duration_seconds: number | null;
}

export interface SaveWorkoutResult {
  workout_id: string;
  new_records: NewRecord[];
}
