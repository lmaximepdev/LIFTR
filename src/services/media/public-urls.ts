import { supabase } from '@/services/supabase/client';

/**
 * URL publiques (buckets publics uniquement : avatars, bannières, illustrations
 * d'exercices). Les médias privés passent par MediaStorageService (URL signées).
 */
export function publicAvatarUrl(path?: string | null): string | null {
  if (!path) return null;
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

export function publicExerciseMediaUrl(path?: string | null): string | null {
  if (!path) return null;
  return supabase.storage.from('exercise-media').getPublicUrl(path).data.publicUrl;
}
