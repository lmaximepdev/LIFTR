/** Suivi de la semaine en cours : quels jours ont déjà une séance réalisée (retour n°18). */
import { isoWeekday } from './calc';

export interface WeekWorkout {
  id: string;
  started_at: string;
  program_id: string | null;
  program_day_id: string | null;
}

/** Lundi 00:00 (heure locale) de la semaine qui contient `now`. */
export function startOfIsoWeek(now = new Date()): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - (isoWeekday(now) - 1));
  return start;
}

/**
 * Séances de la semaine en cours regroupées par jour ISO (1 = lundi … 7 = dimanche).
 * Fusionne les séances du serveur et celles encore en attente d'envoi (hors-ligne), sans doublon.
 */
export function workoutsByWeekday(workouts: WeekWorkout[], now = new Date()): Map<number, WeekWorkout[]> {
  const start = startOfIsoWeek(now).getTime();
  const end = start + 7 * 86_400_000;
  const seen = new Set<string>();
  const byDay = new Map<number, WeekWorkout[]>();
  for (const workout of workouts) {
    if (seen.has(workout.id)) continue;
    seen.add(workout.id);
    const date = new Date(workout.started_at);
    const time = date.getTime();
    if (Number.isNaN(time) || time < start || time >= end) continue;
    const day = isoWeekday(date);
    byDay.set(day, [...(byDay.get(day) ?? []), workout]);
  }
  return byDay;
}
