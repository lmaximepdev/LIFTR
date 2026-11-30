/**
 * Implémentation Supabase Storage du MediaStorageProvider.
 * - < 6 Mo : upload standard ; au-delà : upload reprenable (TUS).
 * - Accès privé : URL signées à durée limitée, délivrées seulement si la RLS
 *   de storage.objects autorise l'utilisateur (propriétaire ou coach actif…).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { RESUMABLE_UPLOAD_THRESHOLD_BYTES } from '@/constants/media';
import { env } from '@/lib/env';
import { supabase } from '@/services/supabase/client';

import { createChunkReader, readAllBytes } from './local-file';
import { TusError, tusUpload, type ResumeStore } from './tus-upload';
import type { MediaRef, MediaStorageProvider, SignedAccess, UploadRequest } from './types';

const resumeStore: ResumeStore = {
  get: (key) => AsyncStorage.getItem(`liftr.tus.${key}`),
  set: (key, url) => AsyncStorage.setItem(`liftr.tus.${key}`, url),
  remove: (key) => AsyncStorage.removeItem(`liftr.tus.${key}`),
};

export class SupabaseStorageProvider implements MediaStorageProvider {
  readonly id = 'supabase' as const;

  async upload({ file, bucket, path, onProgress, signal, resumeKey }: UploadRequest): Promise<MediaRef> {
    const reader = await createChunkReader(file.uri);
    if (reader.size >= RESUMABLE_UPLOAD_THRESHOLD_BYTES) {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('not_authenticated');
      try {
        await tusUpload({
          endpoint: `${env.supabaseUrl}/storage/v1/upload/resumable`,
          headers: { authorization: `Bearer ${token}`, apikey: env.supabaseKey, 'x-upsert': 'false' },
          bucket,
          objectName: path,
          contentType: file.mimeType,
          reader,
          resumeKey,
          resumeStore,
          onProgress,
          signal,
        });
      } catch (error) {
        // 409 à la création : l'objet existe déjà (envoi terminé lors d'un essai
        // précédent, puis publication interrompue). Rejouer ne doit pas bloquer.
        if (!(error instanceof TusError && error.status === 409)) throw error;
        onProgress?.({ bytesSent: reader.size, totalBytes: reader.size });
      }
    } else {
      const body = await readAllBytes(file.uri);
      onProgress?.({ bytesSent: 0, totalBytes: body.byteLength });
      const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType: file.mimeType, upsert: false });
      // Objet déjà présent (envoi rejoué après une coupure) : considéré comme réussi.
      if (error && !/already exists|Duplicate/i.test(error.message)) throw error;
      onProgress?.({ bytesSent: body.byteLength, totalBytes: body.byteLength });
    }
    return { provider: this.id, bucket, path };
  }

  async getAccessUrls(refs: MediaRef[], ttlSeconds: number): Promise<(SignedAccess | null)[]> {
    const byBucket = new Map<string, string[]>();
    refs.forEach((r) => byBucket.set(r.bucket, [...(byBucket.get(r.bucket) ?? []), r.path]));
    const results = new Map<string, SignedAccess | null>();
    const expiresAt = Date.now() + ttlSeconds * 1000;
    await Promise.all(
      [...byBucket.entries()].map(async ([bucket, paths]) => {
        const { data, error } = await supabase.storage.from(bucket).createSignedUrls(paths, ttlSeconds);
        if (error) throw error;
        data.forEach((item) => {
          results.set(`${bucket}/${item.path}`, item.signedUrl && !item.error ? { url: item.signedUrl, expiresAt } : null);
        });
      }),
    );
    return refs.map((r) => results.get(`${r.bucket}/${r.path}`) ?? null);
  }

  getPublicUrl(ref: MediaRef): string {
    return supabase.storage.from(ref.bucket).getPublicUrl(ref.path).data.publicUrl;
  }

  async remove(refs: MediaRef[]): Promise<void> {
    const byBucket = new Map<string, string[]>();
    refs.forEach((r) => byBucket.set(r.bucket, [...(byBucket.get(r.bucket) ?? []), r.path]));
    for (const [bucket, paths] of byBucket) {
      const { error } = await supabase.storage.from(bucket).remove(paths);
      if (error) throw error;
    }
  }
}
