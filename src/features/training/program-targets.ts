/**
 * Cibles d'exercice dans les programmes et routines (retours n°27 et 28) :
 * champs selon le type de suivi (durée en minutes pour le cardio, charge seulement
 * quand elle a un sens) et séries détaillées une par une (ex. 1 × 5 puis 3 × 8).
 */
import { formatWeight } from './calc';
import type { MuscleGroup, TrackingType } from './types';

export interface SetTarget {
  reps: number | null;
  repsMax: number | null;
  weightKg: number | null;
  durationSeconds: number | null;
}

/** Champs à proposer selon le type de suivi de l'exercice. */
export function targetFields(tracking: TrackingType): { reps: boolean; load: 'load' | 'extra' | 'assist' | null; duration: boolean } {
  switch (tracking) {
    case 'duration':
      return { reps: false, load: null, duration: true };
    case 'reps_only':
      return { reps: true, load: null, duration: false };
    case 'weighted_bodyweight':
      return { reps: true, load: 'extra', duration: false };
    case 'assisted_bodyweight':
      return { reps: true, load: 'assist', duration: false };
    default:
      return { reps: true, load: 'load', duration: false };
  }
}

/** Le cardio (course, vélo, rameur…) se prescrit en minutes, le reste des durées en secondes. */
export function durationInMinutes(primaryMuscle: MuscleGroup, tracking: TrackingType): boolean {
  return tracking === 'duration' && primaryMuscle === 'cardio';
}

export interface ProgramTargetRow {
  target_sets: number;
  target_reps_min: number | null;
  target_reps_max: number | null;
  target_weight_kg: number | null;
  target_duration_seconds?: number | null;
  set_targets?: unknown;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Cibles série par série : détaillées si le coach les a saisies, sinon N séries identiques. */
export function setTargetsOf(row: ProgramTargetRow): SetTarget[] {
  if (Array.isArray(row.set_targets) && row.set_targets.length > 0) {
    return row.set_targets.map((raw) => {
      const s = (raw ?? {}) as Record<string, unknown>;
      return { reps: num(s.reps), repsMax: num(s.reps_max), weightKg: num(s.weight_kg), durationSeconds: num(s.duration_seconds) };
    });
  }
  return Array.from({ length: Math.max(1, row.target_sets) }, () => ({
    reps: row.target_reps_min,
    repsMax: row.target_reps_max,
    weightKg: row.target_weight_kg,
    durationSeconds: row.target_duration_seconds ?? null,
  }));
}

/** Format d'envoi d'une série détaillée (clés absentes quand vides). */
export function setTargetPayload(s: SetTarget, tracking: TrackingType) {
  const fields = targetFields(tracking);
  const out: Record<string, number> = {};
  if (fields.reps && s.reps !== null) out.reps = s.reps;
  if (fields.reps && s.repsMax !== null && s.reps !== null && s.repsMax > s.reps) out.reps_max = s.repsMax;
  if (fields.load && s.weightKg !== null) out.weight_kg = s.weightKg;
  if (fields.duration && s.durationSeconds !== null) out.duration_seconds = s.durationSeconds;
  return out;
}

export function formatTargetDuration(seconds: number, minutes: boolean): string {
  if (minutes) {
    const m = Math.round((seconds / 60) * 10) / 10;
    return `${Number.isInteger(m) ? m : m.toFixed(1).replace('.', ',')} min`;
  }
  return seconds >= 60 && seconds % 60 === 0 ? `${seconds / 60} min` : `${seconds} s`;
}

/** Une série en texte : « 8-10 reps · 85 kg », « 10 min », « 12 reps · +10 kg ». */
export function formatSetTarget(s: SetTarget, tracking: TrackingType, units: 'kg' | 'lb', minutes: boolean, repsLabel: string): string {
  const fields = targetFields(tracking);
  const parts: string[] = [];
  if (fields.duration && s.durationSeconds) parts.push(formatTargetDuration(s.durationSeconds, minutes));
  if (fields.reps && s.reps !== null) parts.push(`${s.reps}${s.repsMax && s.repsMax !== s.reps ? `-${s.repsMax}` : ''} ${repsLabel}`);
  if (fields.load && s.weightKg) parts.push(`${fields.load === 'extra' ? '+' : fields.load === 'assist' ? '−' : ''}${formatWeight(s.weightKg, units)}`);
  return parts.join(' · ');
}

/** Résumé groupé des séries consécutives identiques : « 1 × 5 reps · 100 kg, 3 × 8 reps · 85 kg ». */
export function summarizeTargets(row: ProgramTargetRow, tracking: TrackingType, units: 'kg' | 'lb', minutes: boolean, repsLabel: string): string {
  const groups: { count: number; text: string }[] = [];
  for (const target of setTargetsOf(row)) {
    const text = formatSetTarget(target, tracking, units, minutes, repsLabel);
    const last = groups[groups.length - 1];
    if (last && last.text === text) last.count += 1;
    else groups.push({ count: 1, text });
  }
  return groups.map((g) => `${g.count} × ${g.text || '—'}`).join(', ');
}
