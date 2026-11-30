import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/lib/query-client';
import { supabase } from '@/services/supabase/client';
import type { TablesUpdate } from '@/types/database';

type SettingsPatch = Omit<TablesUpdate<'user_settings'>, 'user_id' | 'created_at' | 'updated_at'>;
type ProfilePatch = Pick<TablesUpdate<'profiles'>, 'is_private'>;

/** Mise à jour optimiste des réglages du compte (stockés côté serveur). */
export function useUpdateSettings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: SettingsPatch) => {
      const { error } = await supabase.from('user_settings').update(patch).eq('user_id', user!.id);
      if (error) throw error;
    },
    onMutate: (patch) => {
      queryClient.setQueryData(queryKeys.mySettings(user!.id), (old: Record<string, unknown> | undefined) => (old ? { ...old, ...patch } : old));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.mySettings(user!.id) }),
  });
}

export function useUpdateProfilePrivacy() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: ProfilePatch) => {
      const { error } = await supabase.from('profiles').update(patch).eq('id', user!.id);
      if (error) throw error;
    },
    onSettled: () =>
      Promise.all([queryClient.invalidateQueries({ queryKey: queryKeys.myProfile(user!.id) }), queryClient.invalidateQueries({ queryKey: ['profile'] })]),
  });
}
