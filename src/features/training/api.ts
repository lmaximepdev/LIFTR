import AsyncStorage from '@react-native-async-storage/async-storage';

import { unwrap } from '@/lib/errors';
import { supabase } from '@/services/supabase/client';
import type { Json, Tables } from '@/types/database';

import type { Exercise, MuscleGroup, PreviousSet, RecordType } from './types';
import type { WeekWorkout } from './week';

type ExerciseRow = Tables<'exercises'>;
type Translations = Record<string, { name?: string; description?: string; instructions?: string[] } | undefined>;

export function toExercise(row: ExerciseRow, lang: string): Exercise {
  const t = (row.translations as Translations | null)?.[lang];
  return {
    id: row.id,
    slug: row.slug,
    ownerId: row.owner_id,
    name: t?.name ?? row.name,
    description: t?.description ?? row.description,
    instructions: t?.instructions ?? row.instructions ?? [],
    primaryMuscle: row.primary_muscle,
    secondaryMuscles: row.secondary_muscles ?? [],
    equipment: row.equipment,
    trackingType: row.tracking_type,
    mechanics: (row.mechanics as Exercise['mechanics']) ?? null,
    discipline: (row.discipline as Exercise['discipline']) ?? null,
    mediaPath: row.media_path,
    isArchived: row.is_archived,
  };
}

/** Nom localisé d'un exercice à partir de ses colonnes brutes. */
export function exerciseName(row: { name: string; translations?: Json | null }, lang: string): string {
  const t = (row.translations as Translations | null)?.[lang];
  return t?.name ?? row.name;
}

const LIBRARY_CACHE_KEY = 'liftr.exercise-library.v1';

/**
 * Bibliothèque : exercices système + exercices personnels de l'utilisateur.
 * Copie locale conservée pour démarrer une séance même sans réseau.
 */
export async function fetchExerciseLibrary(userId: string): Promise<ExerciseRow[]> {
  try {
    const rows = unwrap(
      await supabase
        .from('exercises')
        .select('*')
        .or(`owner_id.is.null,owner_id.eq.${userId}`)
        .order('name')
        .limit(1000),
    );
    void AsyncStorage.setItem(`${LIBRARY_CACHE_KEY}.${userId}`, JSON.stringify(rows));
    return rows;
  } catch (error) {
    const cached = await AsyncStorage.getItem(`${LIBRARY_CACHE_KEY}.${userId}`);
    if (cached) return JSON.parse(cached) as ExerciseRow[];
    throw error;
  }
}

export interface CustomExerciseInput {
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: Exercise['equipment'];
  trackingType: Exercise['trackingType'];
  description?: string | null;
}

export async function createCustomExercise(userId: string, input: CustomExerciseInput) {
  return unwrap(
    await supabase
      .from('exercises')
      .insert({
        owner_id: userId,
        name: input.name.trim(),
        primary_muscle: input.primaryMuscle,
        secondary_muscles: input.secondaryMuscles,
        equipment: input.equipment,
        tracking_type: input.trackingType,
        description: input.description?.trim() || null,
      })
      .select('*')
      .single(),
  );
}

export async function archiveCustomExercise(id: string) {
  unwrap(await supabase.from('exercises').update({ is_archived: true }).eq('id', id).select('id'));
}

export async function fetchLastPerformance(exerciseIds: string[]) {
  if (exerciseIds.length === 0) return {} as Record<string, PreviousSet[]>;
  const rows = unwrap(await supabase.rpc('get_last_performance', { p_exercise_ids: exerciseIds }));
  const map: Record<string, PreviousSet[]> = {};
  for (const row of rows ?? []) map[row.exercise_id] = (row.sets as unknown as PreviousSet[]) ?? [];
  return map;
}

export interface CurrentRecord {
  exercise_id: string;
  record_type: RecordType;
  value: number;
  weight_kg: number | null;
  reps: number | null;
  duration_seconds: number | null;
  achieved_at: string;
  workout_id: string;
}

export async function fetchCurrentRecords(userId: string): Promise<CurrentRecord[]> {
  return unwrap(
    await supabase
      .from('personal_records')
      .select('exercise_id, record_type, value, weight_kg, reps, duration_seconds, achieved_at, workout_id')
      .eq('user_id', userId)
      .eq('is_current', true)
      .limit(2000),
  ) as CurrentRecord[];
}

export async function fetchExerciseRecordHistory(userId: string, exerciseId: string) {
  return unwrap(
    await supabase
      .from('personal_records')
      .select('id, record_type, value, previous_value, weight_kg, reps, duration_seconds, achieved_at, workout_id')
      .eq('user_id', userId)
      .eq('exercise_id', exerciseId)
      .not('previous_value', 'is', null)
      .order('achieved_at', { ascending: false })
      .limit(100),
  );
}

export const WORKOUT_LIST_SELECT =
  'id, title, started_at, ended_at, duration_seconds, total_volume_kg, total_sets, total_reps, exercise_count, muscle_groups, program_id, workout_exercises(position, set_count, best_set, is_warmup, exercise:exercises(id, name, translations, tracking_type))';

export interface HistoryFilters {
  since?: string | null;
  muscle?: MuscleGroup | null;
  exerciseId?: string | null;
  programId?: string | null;
}

export async function fetchWorkoutHistory(userId: string, filters: HistoryFilters, cursor: string | null, pageSize = 20) {
  // Filtre par exercice : second embarquement « inner » dédié au filtrage.
  let query = supabase
    .from('workouts')
    .select(filters.exerciseId ? `${WORKOUT_LIST_SELECT}, filter:workout_exercises!inner(exercise_id)` : WORKOUT_LIST_SELECT)
    .eq('user_id', userId)
    .order('started_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(pageSize);
  if (cursor) query = query.lt('started_at', cursor);
  if (filters.since) query = query.gte('started_at', filters.since);
  if (filters.muscle) query = query.contains('muscle_groups', [filters.muscle]);
  if (filters.programId) query = query.eq('program_id', filters.programId);
  if (filters.exerciseId) query = query.eq('filter.exercise_id', filters.exerciseId);
  return unwrap(await query) as unknown as WorkoutListItem[];
}

export interface WorkoutListItem {
  id: string;
  title: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  total_volume_kg: number;
  total_sets: number;
  total_reps: number;
  exercise_count: number;
  muscle_groups: MuscleGroup[];
  program_id: string | null;
  workout_exercises: {
    position: number;
    set_count: number;
    best_set: { weight_kg: number | null; reps: number | null; duration_seconds: number | null } | null;
    /** Exercice d'échauffement (exclu des résumés). */
    is_warmup?: boolean;
    exercise: { id: string; name: string; translations: Json; tracking_type: Exercise['trackingType'] } | null;
  }[];
}

export async function fetchWorkoutDetail(workoutId: string) {
  return unwrap(
    await supabase
      .from('workouts')
      .select(
        '*, author:profiles!workouts_user_id_fkey(id, username, display_name, avatar_path), workout_exercises(id, position, notes, rest_seconds, is_warmup, exercise:exercises(id, name, translations, tracking_type, primary_muscle), workout_sets(id, position, set_type, weight_kg, reps, duration_seconds, rpe, completed_at)), personal_records(exercise_id, record_type, value, previous_value)',
      )
      .eq('id', workoutId)
      .order('position', { referencedTable: 'workout_exercises' })
      .single(),
  );
}

export async function deleteWorkout(workoutId: string) {
  unwrap(await supabase.from('workouts').delete().eq('id', workoutId).select('id'));
}

export async function fetchExerciseProgress(exerciseId: string, since: string | null, userId?: string) {
  return unwrap(
    await supabase.rpc('get_exercise_progress', {
      p_exercise_id: exerciseId,
      p_since: since ?? undefined,
      p_user_id: userId,
    }),
  );
}

export async function fetchExerciseHistory(userId: string, exerciseId: string, cursor: string | null) {
  let query = supabase
    .from('workout_exercises')
    .select('id, notes, workout:workouts!inner(id, title, started_at), workout_sets(position, set_type, weight_kg, reps, duration_seconds)')
    .eq('user_id', userId)
    .eq('exercise_id', exerciseId)
    .order('workout(started_at)', { ascending: false })
    .limit(20);
  if (cursor) query = query.lt('workout.started_at', cursor);
  const rows = unwrap(await query);
  return rows.sort((a, b) => Date.parse(b.workout.started_at) - Date.parse(a.workout.started_at));
}

export interface TrainingStats {
  weeks: { week_start: string; workouts: number; volume_kg: number; sets: number; duration_seconds: number }[];
  muscles: { muscle: MuscleGroup; sets: number }[];
  totals: { workouts: number; volume_kg: number; sets: number; duration_seconds: number };
}

export async function fetchTrainingStats(weeks: number, timezone: string): Promise<TrainingStats> {
  return unwrap(await supabase.rpc('get_training_stats', { p_weeks: weeks, p_timezone: timezone })) as unknown as TrainingStats;
}

// ------------------------------------------------------------------ Routines
export interface TemplateSetPlan {
  type?: string;
  reps?: number | null;
  weight_kg?: number | null;
  duration_seconds?: number | null;
}

export async function fetchTemplates() {
  return unwrap(
    await supabase
      .from('workout_templates')
      .select('id, name, notes, last_used_at, updated_at, template_exercises(id, position, rest_seconds, notes, sets, is_warmup, exercise:exercises(id, name, translations, tracking_type, primary_muscle))')
      .order('position')
      .order('created_at')
      .order('position', { referencedTable: 'template_exercises' }),
  );
}

export async function saveTemplate(template: {
  id?: string;
  name: string;
  notes?: string | null;
  exercises: { exercise_id: string; rest_seconds: number | null; notes?: string | null; is_warmup?: boolean; sets: TemplateSetPlan[] }[];
}) {
  return unwrap(await supabase.rpc('save_template', { p_template: template as unknown as Json })) as string;
}

export async function deleteTemplate(id: string) {
  unwrap(await supabase.from('workout_templates').delete().eq('id', id).select('id'));
}

// ----------------------------------------------------------------- Programmes
export const PROGRAM_SELECT =
  '*, owner:profiles!training_programs_owner_id_fkey(id, username, display_name, avatar_path), student:profiles!training_programs_assigned_to_fkey(id, username, display_name), program_days(id, weekday, title, notes, program_exercises(id, position, target_sets, target_reps_min, target_reps_max, target_weight_kg, target_rpe, target_duration_seconds, set_targets, rest_seconds, instructions, is_warmup, exercise:exercises(id, name, translations, tracking_type, primary_muscle)))';

export async function fetchPrograms() {
  return unwrap(
    await supabase
      .from('training_programs')
      .select(PROGRAM_SELECT)
      .order('updated_at', { ascending: false })
      .order('weekday', { referencedTable: 'program_days' }),
  );
}

export async function fetchProgram(id: string) {
  return unwrap(
    await supabase
      .from('training_programs')
      .select(PROGRAM_SELECT)
      .eq('id', id)
      .order('weekday', { referencedTable: 'program_days' })
      .single(),
  );
}

export interface ProgramInput {
  id?: string;
  name: string;
  description?: string | null;
  duration_weeks?: number | null;
  status?: 'draft' | 'active' | 'completed' | 'archived';
  start_date?: string | null;
  days: {
    weekday: number;
    title: string;
    notes?: string | null;
    exercises: {
      exercise_id: string;
      target_sets: number;
      target_reps_min?: number | null;
      target_reps_max?: number | null;
      target_weight_kg?: number | null;
      rest_seconds?: number | null;
      instructions?: string | null;
    }[];
  }[];
}

export async function saveProgram(program: ProgramInput) {
  return unwrap(await supabase.rpc('save_program', { p_program: program as unknown as Json })) as string;
}

export async function setProgramStatus(id: string, status: ProgramInput['status']) {
  unwrap(await supabase.rpc('set_program_status', { p_program_id: id, p_status: status! }));
}

export async function deleteProgram(id: string) {
  unwrap(await supabase.from('training_programs').delete().eq('id', id).select('id'));
}

// ------------------------------------------------------------ Poids de corps
export async function fetchBodyweight(userId: string) {
  return unwrap(
    await supabase.from('body_measurements').select('id, measured_on, bodyweight_kg').eq('user_id', userId).not('bodyweight_kg', 'is', null).order('measured_on', { ascending: false }).limit(60),
  );
}

export async function upsertBodyweight(userId: string, measuredOn: string, kg: number) {
  unwrap(
    await supabase
      .from('body_measurements')
      .upsert({ user_id: userId, measured_on: measuredOn, bodyweight_kg: kg }, { onConflict: 'user_id,measured_on' })
      .select('id'),
  );
}

/** Séances de l'utilisateur depuis `since` (début de semaine) : pour cocher les jours réalisés. */
export async function fetchWeekWorkouts(userId: string, since: string): Promise<WeekWorkout[]> {
  return unwrap(
    await supabase
      .from('workouts')
      .select('id, started_at, program_id, program_day_id')
      .eq('user_id', userId)
      .gte('started_at', since)
      .order('started_at'),
  );
}
