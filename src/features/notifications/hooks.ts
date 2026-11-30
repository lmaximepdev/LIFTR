import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { unwrap } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';
import { supabase } from '@/services/supabase/client';

export const NOTIFICATION_SELECT =
  'id, type, entity_type, entity_id, data, read_at, created_at, actor:profiles!notifications_actor_id_fkey(id, username, display_name, avatar_path)';

export function useUnreadNotificationsCount(): number {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: queryKeys.unreadCount,
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async () => unwrap(await supabase.rpc('unread_notifications_count')) ?? 0,
  });
  return query.data ?? 0;
}

/**
 * Temps réel : nouvelle notification ⇒ le badge et la liste se mettent à jour
 * (la RLS garantit qu'on ne reçoit que ses propres notifications).
 */
export function useNotificationsRealtime() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${user.id}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, queryClient]);
}

export function useNotifications() {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: [...queryKeys.notifications, 'list'],
    enabled: !!user,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      let query = supabase.from('notifications').select(NOTIFICATION_SELECT).order('created_at', { ascending: false }).limit(30);
      if (pageParam) query = query.lt('created_at', pageParam);
      return unwrap(await query);
    },
    getNextPageParam: (lastPage) => (lastPage.length < 30 ? undefined : lastPage[lastPage.length - 1].created_at),
  });
}

export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids?: string[]) => unwrap(await supabase.rpc('mark_notifications_read', { p_ids: ids })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  });
}
