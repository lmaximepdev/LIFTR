import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/lib/query-client';
import { supabase } from '@/services/supabase/client';

import * as api from './api';

export function useCoachProfile(userId?: string) {
  const { user } = useAuth();
  const id = userId ?? user?.id;
  return useQuery({ queryKey: queryKeys.coachProfile(id ?? 'none'), enabled: !!id, queryFn: () => api.fetchCoachProfile(id!) });
}

export function useRelationships() {
  const { user } = useAuth();
  return useQuery({ queryKey: queryKeys.coaching, enabled: !!user, queryFn: api.fetchRelationships });
}

/** Partition des relations selon mon rôle. */
export function useCoachingOverview() {
  const { user } = useAuth();
  const relationships = useRelationships();
  const all = relationships.data ?? [];
  return {
    ...relationships,
    asCoach: all.filter((r) => r.coach_id === user?.id),
    asStudent: all.filter((r) => r.student_id === user?.id),
    activeCoach: all.find((r) => r.student_id === user?.id && r.status === 'active') ?? null,
  };
}

export function useInvalidateCoaching() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [queryKeys.coaching, ['profile'], ['submissions'], ['notifications'], ['coach-profile']].map((key) => queryClient.invalidateQueries({ queryKey: key })),
    );
}

export function useSubmissions(scope: 'student' | 'coach') {
  const { user } = useAuth();
  return useQuery({ queryKey: queryKeys.submissions(scope), enabled: !!user, queryFn: () => api.fetchSubmissions(scope, user!.id) });
}

export function useSubmission(id: string | undefined) {
  return useQuery({ queryKey: queryKeys.submission(id ?? 'none'), enabled: !!id, queryFn: () => api.fetchSubmission(id!) });
}

/** Commentaires horodatés, mis à jour en temps réel (Realtime + RLS). */
export function useVideoComments(submissionId: string | undefined) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.videoComments(submissionId ?? 'none'),
    enabled: !!submissionId,
    queryFn: () => api.fetchVideoComments(submissionId!),
  });
  useEffect(() => {
    if (!submissionId) return;
    const channel = supabase
      .channel(`video-comments:${submissionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'video_comments', filter: `submission_id=eq.${submissionId}` }, () => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.videoComments(submissionId) });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [submissionId, queryClient]);
  return query;
}

export function useReviewSubmission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, summary }: { id: string; status: api.SubmissionStatus; summary?: string }) => api.reviewSubmission(id, status, summary),
    onSuccess: (_d, { id }) =>
      Promise.all([queryClient.invalidateQueries({ queryKey: queryKeys.submission(id) }), queryClient.invalidateQueries({ queryKey: ['submissions'] })]),
  });
}
