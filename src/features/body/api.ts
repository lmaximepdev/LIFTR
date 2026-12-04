import { unwrap } from '@/lib/errors';
import { uuid } from '@/lib/uuid';
import { readAllBytes } from '@/services/media/local-file';
import { prepareImage, validateMedia } from '@/services/media/media-service';
import type { LocalMediaFile } from '@/services/media/types';
import { supabase } from '@/services/supabase/client';

import type { BodyCheckin, BodyMetricKey, CheckinPhoto } from './metrics';

export const CHECKIN_PHOTOS_BUCKET = 'checkin-photos';
export const MAX_CHECKIN_PHOTOS = 4;

/** Bilans d'un utilisateur (les miens, ou ceux d'un élève qui les partage : la RLS décide). */
export async function fetchCheckins(userId: string): Promise<BodyCheckin[]> {
  return unwrap(
    await supabase
      .from('body_measurements')
      .select('*, photos:body_measurement_photos(id, object_path, created_at)')
      .eq('user_id', userId)
      .order('measured_on', { ascending: true })
      .limit(400),
  ) as unknown as BodyCheckin[];
}

export type CheckinInput = { measured_on: string; notes: string | null } & Record<BodyMetricKey, number | null>;

/** Un bilan par jour : enregistrer à une date déjà utilisée met à jour ce bilan. Renvoie son identifiant. */
export async function saveCheckin(userId: string, input: CheckinInput, replacingId?: string): Promise<string> {
  if (replacingId) {
    return unwrap(await supabase.from('body_measurements').update(input).eq('id', replacingId).eq('user_id', userId).select('id').single()).id;
  }
  return unwrap(await supabase.from('body_measurements').upsert({ user_id: userId, ...input }, { onConflict: 'user_id,measured_on' }).select('id').single()).id;
}

/** Supprime un bilan et ses photos (fichiers d'abord : ils ne partent pas en cascade). */
export async function deleteCheckin(checkin: Pick<BodyCheckin, 'id' | 'photos'>) {
  const paths = (checkin.photos ?? []).map((p) => p.object_path);
  if (paths.length > 0) unwrap(await supabase.storage.from(CHECKIN_PHOTOS_BUCKET).remove(paths));
  unwrap(await supabase.from('body_measurements').delete().eq('id', checkin.id).select('id'));
}

/**
 * Ajoute une photo à un bilan (retour n°30) : image recompressée en JPEG (métadonnées et position
 * GPS supprimées), envoyée dans le dossier privé de la personne, puis enregistrée — le serveur
 * vérifie le bilan, l'emplacement, l'existence du fichier et le maximum de 4 photos.
 */
export async function addCheckinPhoto(userId: string, checkinId: string, file: LocalMediaFile): Promise<CheckinPhoto> {
  validateMedia(file, 'checkin');
  const prepared = await prepareImage(file, 'checkin');
  const path = `${userId}/${checkinId}/${uuid()}.jpg`;
  unwrap(await supabase.storage.from(CHECKIN_PHOTOS_BUCKET).upload(path, await readAllBytes(prepared.uri), { contentType: 'image/jpeg' }));
  const { data, error } = await supabase
    .from('body_measurement_photos')
    .insert({ measurement_id: checkinId, user_id: userId, object_path: path })
    .select('id, object_path, created_at')
    .single();
  if (error) {
    await supabase.storage.from(CHECKIN_PHOTOS_BUCKET).remove([path]);
    throw error;
  }
  return data;
}

export async function deleteCheckinPhoto(photo: CheckinPhoto) {
  unwrap(await supabase.storage.from(CHECKIN_PHOTOS_BUCKET).remove([photo.object_path]));
  unwrap(await supabase.from('body_measurement_photos').delete().eq('id', photo.id).select('id'));
}
