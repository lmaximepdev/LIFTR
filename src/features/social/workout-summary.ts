/**
 * Résumé d'une séance publiée, façon Strava : date d'activité lisible et
 * records réellement battus pendant la séance (purs et testés).
 */
import type { RecordType } from '@/features/training/types';

export interface PostRecord {
  exercise_id: string;
  record_type: RecordType;
  value: number;
  previous_value: number | null;
}

/** Du plus parlant au moins parlant pour la carte mise en avant. */
const PRIORITY: RecordType[] = ['max_weight', 'estimated_1rm', 'max_reps', 'max_set_volume', 'max_duration'];

/**
 * Records battus pendant la séance. Une première fois sur un exercice n'est pas
 * un record (pas de valeur précédente) : elle n'est pas mise en avant.
 */
export function improvedRecords(records: PostRecord[] | null | undefined): PostRecord[] {
  return (records ?? [])
    .filter((r) => r.previous_value !== null && Number(r.value) > Number(r.previous_value))
    .sort((a, b) => PRIORITY.indexOf(a.record_type) - PRIORITY.indexOf(b.record_type));
}

/** Progression par rapport au record précédent (même unité que la valeur). */
export function recordDelta(record: PostRecord): number {
  return Math.round((Number(record.value) - Number(record.previous_value ?? 0)) * 100) / 100;
}

/** Les records de charge s'expriment en kg (convertis à l'affichage), les autres en répétitions ou secondes. */
export function recordUnit(type: RecordType): 'kg' | 'reps' | 'seconds' {
  if (type === 'max_reps') return 'reps';
  if (type === 'max_duration') return 'seconds';
  return 'kg';
}

/** « Aujourd'hui », « Hier » ou date complète, selon le jour LOCAL de l'activité. */
export function activityDay(iso: string, now = new Date()): 'today' | 'yesterday' | 'date' {
  const date = new Date(iso);
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (diffDays === 0) return 'today';
  if (diffDays === 1) return 'yesterday';
  return 'date';
}
