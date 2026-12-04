/**
 * Brouillons d'édition (routine et programme) partagés entre l'éditeur et le
 * sélecteur d'exercices. Non persistés : un brouillon vit le temps de l'édition.
 */
import { create } from 'zustand';

import { uuid } from '@/lib/uuid';

import { durationInMinutes, setTargetPayload, targetFields, type SetTarget } from './program-targets';
import type { Exercise } from './types';

type ExerciseRef = Pick<Exercise, 'id' | 'name' | 'trackingType' | 'primaryMuscle'>;

export interface DraftRoutineExercise {
  key: string;
  exercise: ExerciseRef;
  restSeconds: number | null;
  notes: string;
  /** Exercice d'échauffement (retour n°19). */
  isWarmup?: boolean;
  sets: { reps: number | null; weightKg: number | null; durationSeconds?: number | null }[];
}

export interface DraftProgramExercise {
  key: string;
  exercise: ExerciseRef;
  targetSets: number;
  /** Répétitions visées : une valeur unique (repsMin) ou une fourchette si `repsRange`. */
  repsMin: number | null;
  repsMax: number | null;
  repsRange: boolean;
  weightKg: number | null;
  restSeconds: number | null;
  instructions: string;
  /** Exercice d'échauffement prescrit (retour n°19). */
  isWarmup?: boolean;
  /** Durée visée (exercices en durée : rameur, course, gainage…) — retour n°27. */
  durationSeconds?: number | null;
  /** Séries détaillées une par une (retour n°28). */
  perSet?: boolean;
  setTargets?: SetTarget[];
}

/** Valeurs par défaut d'un nouvel exercice de programme selon son type de suivi. */
export function defaultProgramTargets(exercise: ExerciseRef, warmup: boolean) {
  const fields = targetFields(exercise.trackingType);
  const minutes = durationInMinutes(exercise.primaryMuscle, exercise.trackingType);
  return {
    targetSets: warmup || minutes ? 1 : 3,
    repsMin: fields.reps ? (warmup ? 15 : 10) : null,
    durationSeconds: fields.duration ? (minutes ? (warmup ? 300 : 600) : 30) : null,
  };
}

/** Envoi d'un exercice de programme : uniquement les champs pertinents, uniformes ou série par série. */
export function programExercisePayload(e: DraftProgramExercise) {
  const fields = targetFields(e.exercise.trackingType);
  if (e.perSet && e.setTargets && e.setTargets.length > 0) {
    const first = e.setTargets[0];
    return {
      target_sets: e.setTargets.length,
      set_targets: e.setTargets.map((s) => setTargetPayload(s, e.exercise.trackingType)),
      // Repli lisible par les anciennes versions de l'app : la première série.
      target_reps_min: fields.reps ? first.reps : null,
      target_reps_max: null,
      target_weight_kg: fields.load ? first.weightKg : null,
      target_duration_seconds: fields.duration ? first.durationSeconds : null,
    };
  }
  return {
    target_sets: e.targetSets,
    set_targets: null,
    ...(fields.reps ? repsPayload(e) : { target_reps_min: null, target_reps_max: null }),
    target_weight_kg: fields.load ? e.weightKg : null,
    target_duration_seconds: fields.duration ? (e.durationSeconds ?? null) : null,
  };
}

/** Passe en mode « série par série » en partant des valeurs uniformes. */
export function expandToSetTargets(e: DraftProgramExercise): SetTarget[] {
  return Array.from({ length: Math.max(1, e.targetSets) }, () => ({
    reps: e.repsMin,
    repsMax: e.repsRange ? e.repsMax : null,
    weightKg: e.weightKg,
    durationSeconds: e.durationSeconds ?? null,
  }));
}

/** Répétitions envoyées au serveur : valeur unique ⇒ pas de maximum (retour de test n°11). */
export function repsPayload(e: Pick<DraftProgramExercise, 'repsMin' | 'repsMax' | 'repsRange'>) {
  return { target_reps_min: e.repsMin, target_reps_max: e.repsRange ? e.repsMax : null };
}

/** Une fourchette est valide si le maximum (s'il est saisi) est ≥ au minimum. */
export function isRepsRangeValid(e: Pick<DraftProgramExercise, 'repsMin' | 'repsMax' | 'repsRange'>) {
  return !e.repsRange || e.repsMin === null || e.repsMax === null || e.repsMax >= e.repsMin;
}

export interface DraftProgramDay {
  weekday: number;
  title: string;
  notes: string;
  exercises: DraftProgramExercise[];
}

interface EditorState {
  routine: DraftRoutineExercise[];
  programDays: DraftProgramDay[];
  setRoutine: (items: DraftRoutineExercise[]) => void;
  addToRoutine: (exercises: ExerciseRef[], options?: { warmup?: boolean }) => void;
  updateRoutineItem: (key: string, patch: Partial<DraftRoutineExercise>) => void;
  removeRoutineItem: (key: string) => void;
  moveRoutineItem: (key: string, direction: -1 | 1) => void;
  setProgramDays: (days: DraftProgramDay[]) => void;
  addToProgramDay: (weekday: number, exercises: ExerciseRef[], options?: { warmup?: boolean }) => void;
}

export const useEditorStore = create<EditorState>((set) => ({
  routine: [],
  programDays: [],
  setRoutine: (routine) => set({ routine }),
  addToRoutine: (exercises, options = {}) =>
    set((s) => {
      const added = exercises.map((exercise) => {
        // Retour n°27 : une durée (minutes pour le cardio) pour les exercices en durée, sinon des répétitions.
        const d = defaultProgramTargets(exercise, !!options.warmup);
        const set = { reps: d.repsMin, weightKg: null, durationSeconds: d.durationSeconds };
        return {
          key: uuid(),
          exercise,
          restSeconds: options.warmup ? 30 : 90,
          notes: '',
          isWarmup: !!options.warmup,
          sets: Array.from({ length: d.targetSets }, () => ({ ...set })),
        };
      });
      // L'échauffement se place avant les exercices de la séance.
      const warmups = s.routine.filter((r) => r.isWarmup);
      const others = s.routine.filter((r) => !r.isWarmup);
      return { routine: options.warmup ? [...warmups, ...added, ...others] : [...s.routine, ...added] };
    }),
  updateRoutineItem: (key, patch) => set((s) => ({ routine: s.routine.map((r) => (r.key === key ? { ...r, ...patch } : r)) })),
  removeRoutineItem: (key) => set((s) => ({ routine: s.routine.filter((r) => r.key !== key) })),
  moveRoutineItem: (key, direction) =>
    set((s) => {
      const list = [...s.routine];
      const i = list.findIndex((r) => r.key === key);
      const j = i + direction;
      if (i < 0 || j < 0 || j >= list.length) return s;
      [list[i], list[j]] = [list[j], list[i]];
      return { routine: list };
    }),
  setProgramDays: (programDays) => set({ programDays }),
  addToProgramDay: (weekday, exercises, options = {}) =>
    set((s) => ({
      programDays: s.programDays.map((d) => {
        if (d.weekday !== weekday) return d;
        const added: DraftProgramExercise[] = exercises.map((exercise) => ({
          key: uuid(),
          exercise,
          ...defaultProgramTargets(exercise, !!options.warmup),
          repsMax: null,
          repsRange: false,
          weightKg: null,
          restSeconds: options.warmup ? 30 : 90,
          instructions: '',
          isWarmup: !!options.warmup,
          perSet: false,
          setTargets: [],
        }));
        const warmups = d.exercises.filter((e) => e.isWarmup);
        const others = d.exercises.filter((e) => !e.isWarmup);
        return { ...d, exercises: options.warmup ? [...warmups, ...added, ...others] : [...d.exercises, ...added] };
      }),
    })),
}));
