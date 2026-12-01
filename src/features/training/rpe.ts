/**
 * Ressenti de l'effort (RPE, 0 à 10) d'une série (retour de test n°13).
 * Correspondance usuelle avec les répétitions en réserve (RIR) :
 * 10 = échec / effort maximal, 9 ≈ 1 en réserve, 8 ≈ 2 … 6 ≈ 4.
 */
import { create } from 'zustand';

export const RPE_VALUES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export type RpeDescription =
  | { key: 'rpe.max' }
  | { key: 'rpe.reserve'; count: number }
  | { key: 'rpe.moderate' }
  | { key: 'rpe.easy' }
  | { key: 'rpe.none' };

/** Explication d'une valeur de RPE (pure et testée). */
export function describeRpe(rpe: number): RpeDescription {
  if (rpe >= 10) return { key: 'rpe.max' };
  if (rpe >= 6) return { key: 'rpe.reserve', count: Math.round(10 - rpe) };
  if (rpe >= 4) return { key: 'rpe.moderate' };
  if (rpe >= 1) return { key: 'rpe.easy' };
  return { key: 'rpe.none' };
}

/** Affichage compact : « 8 », « 7.5 ». */
export function formatRpe(rpe: number | string | null | undefined): string | null {
  if (rpe === null || rpe === undefined || rpe === '') return null;
  const value = Number(rpe);
  if (!Number.isFinite(value)) return null;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** Niveau de couleur : facile → modéré → dur. */
export function rpeTone(rpe: number): 'success' | 'warning' | 'danger' {
  if (rpe >= 9) return 'danger';
  if (rpe >= 7) return 'warning';
  return 'success';
}

export interface RpeTarget {
  exerciseId: string;
  setId: string;
  exerciseName: string;
  setLabel: string;
  current: number | null;
}

/** Demande de ressenti en attente (une seule à la fois, affichée par l'écran de séance). */
export const useRpePrompt = create<{ target: RpeTarget | null; open: (target: RpeTarget) => void; close: () => void }>((set) => ({
  target: null,
  open: (target) => set({ target }),
  close: () => set({ target: null }),
}));
