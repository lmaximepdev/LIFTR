/**
 * Brouillons d'édition (routine et programme) partagés entre l'éditeur et le
 * sélecteur d'exercices. Non persistés : un brouillon vit le temps de l'édition.
 */
import { create } from 'zustand';

import { uuid } from '@/lib/uuid';

import type { Exercise } from './types';

type ExerciseRef = Pick<Exercise, 'id' | 'name' | 'trackingType' | 'primaryMuscle'>;

export interface DraftRoutineExercise {
  key: string;
  exercise: ExerciseRef;
  restSeconds: number | null;
  notes: string;
  sets: { reps: number | null; weightKg: number | null }[];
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
  addToRoutine: (exercises: ExerciseRef[]) => void;
  updateRoutineItem: (key: string, patch: Partial<DraftRoutineExercise>) => void;
  removeRoutineItem: (key: string) => void;
  moveRoutineItem: (key: string, direction: -1 | 1) => void;
  setProgramDays: (days: DraftProgramDay[]) => void;
  addToProgramDay: (weekday: number, exercises: ExerciseRef[]) => void;
}

export const useEditorStore = create<EditorState>((set) => ({
  routine: [],
  programDays: [],
  setRoutine: (routine) => set({ routine }),
  addToRoutine: (exercises) =>
    set((s) => ({
      routine: [
        ...s.routine,
        ...exercises.map((exercise) => ({
          key: uuid(),
          exercise,
          restSeconds: 90,
          notes: '',
          sets: [
            { reps: 10, weightKg: null },
            { reps: 10, weightKg: null },
            { reps: 10, weightKg: null },
          ],
        })),
      ],
    })),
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
  addToProgramDay: (weekday, exercises) =>
    set((s) => ({
      programDays: s.programDays.map((d) =>
        d.weekday === weekday
          ? {
              ...d,
              exercises: [
                ...d.exercises,
                ...exercises.map((exercise) => ({
                  key: uuid(),
                  exercise,
                  targetSets: 3,
                  repsMin: 10,
                  repsMax: null,
                  repsRange: false,
                  weightKg: null,
                  restSeconds: 90,
                  instructions: '',
                })),
              ],
            }
          : d,
      ),
    })),
}));
