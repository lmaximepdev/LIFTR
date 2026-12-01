/**
 * Calculs d'entraînement (purs et testés). Les charges sont toujours en kg en
 * interne ; la conversion vers l'unité de l'utilisateur se fait à l'affichage.
 */
import type { ActiveSet, ActiveWorkout, TrackingType } from './types';

export const KG_PER_LB = 0.45359237;

export function kgToLb(kg: number): number {
  return kg / KG_PER_LB;
}

export function lbToKg(lb: number): number {
  return lb * KG_PER_LB;
}

/** Valeur affichée dans l'unité de l'utilisateur, arrondie au dixième. */
export function toDisplayWeight(kg: number | null | undefined, units: 'kg' | 'lb'): number | null {
  if (kg === null || kg === undefined || Number.isNaN(kg)) return null;
  const value = units === 'lb' ? kgToLb(kg) : kg;
  return Math.round(value * 10) / 10;
}

/** Valeur saisie (unité utilisateur) → kg stockés (2 décimales). */
export function fromDisplayWeight(value: number | null | undefined, units: 'kg' | 'lb'): number | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const kg = units === 'lb' ? lbToKg(value) : value;
  return Math.round(kg * 100) / 100;
}

export function formatWeight(kg: number | null | undefined, units: 'kg' | 'lb', withUnit = true): string {
  const value = toDisplayWeight(kg, units);
  if (value === null) return '–';
  const text = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return withUnit ? `${text} ${units}` : text;
}

/** Volume lisible : 12 450 kg → « 12,5 t » au-delà de 10 tonnes. */
/** Formatage localisé ; l'espace fine insécable (U+202F) absente des polices est remplacée. */
export function formatNumber(value: number, locale: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(locale, options).format(value).replace(/\u202F/g, '\u00A0');
}

export function formatVolume(kg: number | null | undefined, units: 'kg' | 'lb', locale = 'fr'): string {
  const value = toDisplayWeight(kg ?? 0, units) ?? 0;
  if (units === 'kg' && value >= 10_000) {
    return `${formatNumber(value / 1000, locale, { maximumFractionDigits: 1 })} t`;
  }
  return `${formatNumber(Math.round(value), locale)} ${units}`;
}

export function formatDuration(totalSeconds: number | null | undefined): string {
  const s = Math.max(0, Math.round(totalSeconds ?? 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

/** Durée « humaine » : 1 h 05 / 45 min. */
export function formatDurationShort(totalSeconds: number | null | undefined): string {
  const minutes = Math.round((totalSeconds ?? 0) / 60);
  if (minutes >= 60) return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
  return `${minutes} min`;
}

/**
 * 1RM ESTIMÉ (Epley) — identique au calcul serveur `private.estimate_1rm`.
 * Uniquement de 1 à 12 répétitions ; au-delà, l'estimation n'est pas fiable.
 */
export function estimateOneRepMax(weightKg: number | null | undefined, reps: number | null | undefined): number | null {
  if (!weightKg || !reps || weightKg <= 0 || reps < 1 || reps > 12) return null;
  if (reps === 1) return Math.round(weightKg * 100) / 100;
  return Math.round(weightKg * (1 + reps / 30) * 100) / 100;
}

export function setVolume(set: Pick<ActiveSet, 'weightKg' | 'reps' | 'setType'>): number {
  if (set.setType === 'warmup') return 0;
  return (set.weightKg ?? 0) * (set.reps ?? 0);
}

export interface WorkoutTotals {
  completedSets: number;
  totalSets: number;
  volumeKg: number;
  reps: number;
}

export function workoutTotals(workout: Pick<ActiveWorkout, 'exercises'>): WorkoutTotals {
  let completedSets = 0;
  let totalSets = 0;
  let volumeKg = 0;
  let reps = 0;
  for (const exercise of workout.exercises) {
    // L'échauffement ne compte ni dans l'avancement ni dans le volume (retour n°19).
    if (exercise.isWarmup) continue;
    for (const set of exercise.sets) {
      totalSets += 1;
      if (!set.completed) continue;
      completedSets += 1;
      volumeKg += setVolume(set);
      reps += set.reps ?? 0;
    }
  }
  return { completedSets, totalSets, volumeKg: Math.round(volumeKg * 100) / 100, reps };
}

/** Temps passé en pause jusqu'à `now` (pauses terminées + pause en cours), en ms. */
export function pausedMsAt(workout: Pick<ActiveWorkout, 'pausedAt' | 'pausedMs'>, now: number): number {
  const current = workout.pausedAt ? Math.max(0, now - Date.parse(workout.pausedAt)) : 0;
  return Math.max(0, workout.pausedMs ?? 0) + current;
}

/** Durée active de la séance (hors pauses), en secondes (retour n°24). */
export function activeElapsedSeconds(workout: Pick<ActiveWorkout, 'startedAt' | 'pausedAt' | 'pausedMs'>, now: number): number {
  return Math.max(0, (now - Date.parse(workout.startedAt) - pausedMsAt(workout, now)) / 1000);
}

/** Avancement de la séance en pourcentage entier (séries validées / séries prévues), 0 si aucune série. */
export function workoutProgressPercent(totals: Pick<WorkoutTotals, 'completedSets' | 'totalSets'>): number {
  if (totals.totalSets <= 0) return 0;
  return Math.min(100, Math.round((totals.completedSets / totals.totalSets) * 100));
}

/** Une série est-elle exploitable (valeurs minimales selon le type de suivi) ? */
export function isSetLoggable(set: Pick<ActiveSet, 'weightKg' | 'reps' | 'durationSeconds'>, tracking: TrackingType): boolean {
  if (tracking === 'duration') return (set.durationSeconds ?? 0) > 0;
  if (tracking === 'weight_reps') return (set.reps ?? 0) > 0 && set.weightKg !== null;
  return (set.reps ?? 0) > 0;
}

export interface KnownBests {
  maxWeightKg?: number | null;
  maxEstimated1rmKg?: number | null;
  maxReps?: number | null;
  maxDurationSeconds?: number | null;
}

/**
 * Indique en direct si une série validée bat un record connu (avant la
 * confirmation serveur). Une première fois sur un exercice n'est pas un record.
 */
export function isLivePersonalRecord(
  set: Pick<ActiveSet, 'weightKg' | 'reps' | 'durationSeconds' | 'setType'>,
  tracking: TrackingType,
  bests: KnownBests | undefined,
): boolean {
  if (!bests || set.setType === 'warmup') return false;
  if (tracking === 'duration') {
    return bests.maxDurationSeconds != null && (set.durationSeconds ?? 0) > bests.maxDurationSeconds;
  }
  if (tracking === 'weight_reps' || tracking === 'weighted_bodyweight') {
    if (bests.maxWeightKg != null && (set.reps ?? 0) >= 1 && (set.weightKg ?? 0) > bests.maxWeightKg) return true;
    if (tracking === 'weight_reps') {
      const e1rm = estimateOneRepMax(set.weightKg, set.reps);
      if (e1rm !== null && bests.maxEstimated1rmKg != null && e1rm > bests.maxEstimated1rmKg) return true;
    }
  }
  return bests.maxReps != null && (set.reps ?? 0) > bests.maxReps;
}

/** Titre par défaut selon l'heure locale. */
export function defaultWorkoutTitleKey(date = new Date()): 'workout.titleMorning' | 'workout.titleAfternoon' | 'workout.titleEvening' {
  const hour = date.getHours();
  if (hour < 12) return 'workout.titleMorning';
  if (hour < 18) return 'workout.titleAfternoon';
  return 'workout.titleEvening';
}

/** Lundi = 1 … dimanche = 7 (ISO), comme `program_days.weekday`. */
export function isoWeekday(date = new Date()): number {
  const day = date.getDay();
  return day === 0 ? 7 : day;
}

export function parseDecimal(input: string): number | null {
  const normalized = input.replace(',', '.').replace(/[^0-9.]/g, '');
  if (normalized === '' || normalized === '.') return null;
  const value = Number.parseFloat(normalized);
  return Number.isFinite(value) ? value : null;
}

export function parseInteger(input: string): number | null {
  const digits = input.replace(/[^0-9]/g, '');
  if (digits === '') return null;
  const value = Number.parseInt(digits, 10);
  return Number.isFinite(value) ? value : null;
}
