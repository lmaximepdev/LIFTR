import { unwrap } from '@/lib/errors';
import { supabase } from '@/services/supabase/client';

import type { BodyCheckin, BodyMetricKey } from './metrics';

/** Bilans d'un utilisateur (les miens, ou ceux d'un élève qui les partage : la RLS décide). */
export async function fetchCheckins(userId: string): Promise<BodyCheckin[]> {
  return unwrap(await supabase.from('body_measurements').select('*').eq('user_id', userId).order('measured_on', { ascending: true }).limit(400));
}

export type CheckinInput = { measured_on: string; notes: string | null } & Record<BodyMetricKey, number | null>;

/** Un bilan par jour : enregistrer à une date déjà utilisée met à jour ce bilan. */
export async function saveCheckin(userId: string, input: CheckinInput, replacingId?: string) {
  if (replacingId) {
    unwrap(await supabase.from('body_measurements').update(input).eq('id', replacingId).eq('user_id', userId).select('id'));
    return;
  }
  unwrap(await supabase.from('body_measurements').upsert({ user_id: userId, ...input }, { onConflict: 'user_id,measured_on' }).select('id'));
}

export async function deleteCheckin(id: string) {
  unwrap(await supabase.from('body_measurements').delete().eq('id', id).select('id'));
}
