import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/lib/query-client';

import * as api from './api';
import type { KnownBests } from './calc';
import type { Exercise } from './types';
import { startOfIsoWeek } from './week';

export function useLanguage(): string {
  const { i18n } = useTranslation();
  return i18n.language === 'fr' ? 'fr' : 'en';
}

export function useExerciseLibrary() {
  const { user } = useAuth();
  const lang = useLanguage();
  const query = useQuery({
    queryKey: [...queryKeys.exercises, user?.id],
    enabled: !!user,
    staleTime: 60 * 60_000,
    queryFn: () => api.fetchExerciseLibrary(user!.id),
  });
  const exercises = useMemo<Exercise[]>(
    () => (query.data ?? []).map((row) => api.toExercise(row, lang)).sort((a, b) => a.name.localeCompare(b.name, lang)),
    [query.data, lang],
  );
  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  return { ...query, exercises, byId };
}

export function useExercise(id: string | undefined) {
  const library = useExerciseLibrary();
  return { ...library, exercise: id ? library.byId.get(id) : undefined };
}

export function useCreateCustomExercise() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: api.CustomExerciseInput) => api.createCustomExercise(user!.id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.exercises }),
  });
}

export function useLastPerformance(exerciseIds: string[]) {
  return useQuery({
    queryKey: queryKeys.lastPerformance(exerciseIds),
    enabled: exerciseIds.length > 0,
    staleTime: 5 * 60_000,
    queryFn: () => api.fetchLastPerformance(exerciseIds),
  });
}

export function useCurrentRecords(userId?: string) {
  const { user } = useAuth();
  const target = userId ?? user?.id;
  return useQuery({
    queryKey: queryKeys.records(target ?? 'none'),
    enabled: !!target,
    queryFn: () => api.fetchCurrentRecords(target!),
  });
}

/** Meilleures valeurs connues par exercice (détection des records en direct). */
export function useKnownBests() {
  const records = useCurrentRecords();
  return useMemo(() => {
    const map = new Map<string, KnownBests>();
    for (const r of records.data ?? []) {
      const entry = map.get(r.exercise_id) ?? {};
      if (r.record_type === 'max_weight') entry.maxWeightKg = Number(r.value);
      if (r.record_type === 'estimated_1rm') entry.maxEstimated1rmKg = Number(r.value);
      if (r.record_type === 'max_reps') entry.maxReps = Number(r.value);
      if (r.record_type === 'max_duration') entry.maxDurationSeconds = Number(r.value);
      map.set(r.exercise_id, entry);
    }
    return map;
  }, [records.data]);
}

export function useWorkoutHistory(filters: api.HistoryFilters) {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: queryKeys.workouts({ userId: user?.id, ...filters }),
    enabled: !!user,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.fetchWorkoutHistory(user!.id, filters, pageParam),
    getNextPageParam: (lastPage) => (lastPage.length < 20 ? undefined : lastPage[lastPage.length - 1].started_at),
  });
}

export function useWorkoutDetail(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.workout(id ?? 'none'),
    enabled: !!id,
    queryFn: () => api.fetchWorkoutDetail(id!),
  });
}

export function useDeleteWorkout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.deleteWorkout,
    onSuccess: () =>
      Promise.all(
        [['workouts'], ['records'], ['stats'], ['exercise-progress'], ['feed'], ['profile']].map((key) =>
          queryClient.invalidateQueries({ queryKey: key }),
        ),
      ),
  });
}

export function useExerciseProgress(exerciseId: string | undefined, since: string | null, userId?: string) {
  return useQuery({
    queryKey: [...queryKeys.exerciseProgress(exerciseId ?? 'none', userId), since],
    enabled: !!exerciseId,
    queryFn: () => api.fetchExerciseProgress(exerciseId!, since, userId),
  });
}

export function useExerciseHistory(exerciseId: string | undefined) {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: queryKeys.exerciseHistory(exerciseId ?? 'none'),
    enabled: !!exerciseId && !!user,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.fetchExerciseHistory(user!.id, exerciseId!, pageParam),
    getNextPageParam: (lastPage) => (lastPage.length < 20 ? undefined : lastPage[lastPage.length - 1].workout.started_at),
  });
}

export function useExerciseRecordHistory(exerciseId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['record-history', exerciseId],
    enabled: !!exerciseId && !!user,
    queryFn: () => api.fetchExerciseRecordHistory(user!.id, exerciseId!),
  });
}

export function useTrainingStats(weeks = 12) {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  return useQuery({
    queryKey: queryKeys.stats(weeks),
    queryFn: () => api.fetchTrainingStats(weeks, timezone),
  });
}

export function useTemplates() {
  return useQuery({ queryKey: queryKeys.templates, queryFn: api.fetchTemplates });
}

export function useSaveTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.saveTemplate,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.templates }),
  });
}

export function useDeleteTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.deleteTemplate,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.templates }),
  });
}

export function usePrograms() {
  return useQuery({ queryKey: queryKeys.programs, queryFn: api.fetchPrograms });
}

export function useProgram(id: string | undefined) {
  return useQuery({ queryKey: queryKeys.program(id ?? 'none'), enabled: !!id, queryFn: () => api.fetchProgram(id!) });
}

export function useSaveProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.saveProgram,
    onSuccess: (id) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.programs }),
        queryClient.invalidateQueries({ queryKey: queryKeys.program(id) }),
      ]),
  });
}

export function useBodyweight() {
  const { user } = useAuth();
  return useQuery({ queryKey: queryKeys.bodyweight, enabled: !!user, queryFn: () => api.fetchBodyweight(user!.id) });
}

/** Séances de la semaine en cours (clé sous « workouts » : rafraîchie après chaque synchronisation). */
export function useWeekWorkouts() {
  const { user } = useAuth();
  const since = startOfIsoWeek().toISOString();
  return useQuery({
    queryKey: ['workouts', 'week', user?.id, since],
    enabled: !!user,
    queryFn: () => api.fetchWeekWorkouts(user!.id, since),
  });
}
