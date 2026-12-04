import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/lib/query-client';

import * as api from './api';

export const bodyKeys = { checkins: (userId: string) => ['body-checkins', userId] as const };

export function useCheckins(userId: string | undefined, enabled = true) {
  return useQuery({ queryKey: bodyKeys.checkins(userId ?? ''), enabled: !!userId && enabled, queryFn: () => api.fetchCheckins(userId!) });
}

export function useSaveCheckin() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ input, replacingId }: { input: api.CheckinInput; replacingId?: string }) => api.saveCheckin(user!.id, input, replacingId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: bodyKeys.checkins(user!.id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.bodyweight }),
      ]),
  });
}

export function useDeleteCheckin() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (checkin: Parameters<typeof api.deleteCheckin>[0]) => api.deleteCheckin(checkin),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: bodyKeys.checkins(user!.id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.bodyweight }),
      ]),
  });
}
