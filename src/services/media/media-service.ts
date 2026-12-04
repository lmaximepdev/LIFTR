/**
 * Façade média utilisée par la logique métier. Elle ne connaît que le contrat
 * MediaStorageProvider : changer de fournisseur = changer `providers`.
 * Responsabilités : validation (taille, durée, format), compression des images,
 * upload, enregistrement vérifié côté serveur (register_media), URL d'accès
 * temporaires avec cache, suppression.
 */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { MEDIA_LIMITS, PRIVATE_MEDIA_URL_TTL_SECONDS } from '@/constants/media';
import { AppError } from '@/lib/errors';
import { uuid } from '@/lib/uuid';
import { supabase } from '@/services/supabase/client';

import { fileSize } from './local-file';
import { SupabaseStorageProvider } from './supabase-provider';
import type { LocalMediaFile, MediaProviderId, MediaPurpose, MediaRef, MediaStorageProvider, SignedAccess, UploadProgress } from './types';

const providers: Record<string, MediaStorageProvider> = {
  supabase: new SupabaseStorageProvider(),
};
const DEFAULT_PROVIDER: MediaProviderId = 'supabase';

const BUCKETS: Record<MediaPurpose, string> = {
  post: 'post-media',
  coach_video: 'coach-videos',
  avatar: 'avatars',
  banner: 'avatars',
  checkin: 'checkin-photos',
};

const ALLOWED_MIME: Record<MediaPurpose, RegExp> = {
  post: /^(image\/(jpeg|png|webp|heic)|video\/(mp4|quicktime))$/,
  coach_video: /^video\/(mp4|quicktime)$/,
  avatar: /^image\/(jpeg|png|webp)$/,
  banner: /^image\/(jpeg|png|webp)$/,
  checkin: /^image\/(jpeg|png|webp|heic)$/,
};

function provider(id: string = DEFAULT_PROVIDER): MediaStorageProvider {
  const p = providers[id];
  if (!p) throw new AppError('unsupportedMedia', `Unknown media provider ${id}`);
  return p;
}

/** Valide un fichier avant envoi (les mêmes limites sont appliquées par le serveur). */
export function validateMedia(file: LocalMediaFile, purpose: MediaPurpose) {
  if (!ALLOWED_MIME[purpose].test(file.mimeType)) throw new AppError('unsupportedMedia');
  const size = file.sizeBytes ?? fileSize(file.uri);
  if (file.kind === 'video') {
    const limits = purpose === 'coach_video' ? MEDIA_LIMITS.coachVideo : MEDIA_LIMITS.postVideo;
    if (size && size > limits.maxBytes) throw new AppError('mediaTooLarge', String(Math.round(limits.maxBytes / 1048576)));
    if (file.durationMs && file.durationMs > limits.maxDurationSeconds * 1000) {
      throw new AppError('mediaTooLong', String(limits.maxDurationSeconds));
    }
  } else if (size && size > MEDIA_LIMITS.image.maxBytes) {
    throw new AppError('mediaTooLarge', String(Math.round(MEDIA_LIMITS.image.maxBytes / 1048576)));
  }
}

/** Redimensionne et compresse une image en JPEG (poids réduit, EXIF/GPS supprimés). */
export async function prepareImage(file: LocalMediaFile, purpose: MediaPurpose): Promise<LocalMediaFile> {
  const maxDimension =
    purpose === 'avatar' ? MEDIA_LIMITS.avatar.maxDimension : purpose === 'banner' ? MEDIA_LIMITS.banner.maxWidth : MEDIA_LIMITS.image.maxDimension;
  const quality = purpose === 'avatar' ? MEDIA_LIMITS.avatar.quality : MEDIA_LIMITS.image.quality;
  const width = file.width ?? maxDimension;
  const height = file.height ?? maxDimension;
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  const context = ImageManipulator.manipulate(file.uri);
  if (scale < 1) context.resize({ width: Math.round(width * scale), height: Math.round(height * scale) });
  const rendered = await context.renderAsync();
  const result = await rendered.saveAsync({ compress: quality, format: SaveFormat.JPEG });
  return { uri: result.uri, kind: 'image', mimeType: 'image/jpeg', width: result.width, height: result.height, sizeBytes: null };
}

export interface UploadedMedia {
  mediaId: string;
  ref: MediaRef;
}

function extensionFor(mime: string) {
  if (mime === 'video/quicktime') return 'mov';
  if (mime.startsWith('video/')) return 'mp4';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

export const mediaService = {
  bucketFor: (purpose: MediaPurpose) => BUCKETS[purpose],

  /** Chemin d'objet : toujours préfixé par l'identifiant du propriétaire. */
  objectPath(userId: string, purpose: MediaPurpose, folder: string, file: Pick<LocalMediaFile, 'mimeType'>, name?: string) {
    return `${userId}/${folder}/${name ?? uuid()}.${extensionFor(file.mimeType)}`;
  },

  async upload(
    file: LocalMediaFile,
    purpose: MediaPurpose,
    path: string,
    options: { onProgress?: (p: UploadProgress) => void; signal?: AbortSignal; resumeKey?: string } = {},
  ): Promise<MediaRef> {
    validateMedia(file, purpose);
    return provider().upload({ file, bucket: BUCKETS[purpose], path, ...options });
  },

  /**
   * Upload + enregistrement en base. Le serveur vérifie l'existence réelle du
   * fichier, son propriétaire, et lit lui-même la taille et le type MIME.
   */
  async uploadAndRegister(
    file: LocalMediaFile,
    purpose: 'post' | 'coach_video',
    path: string,
    options: {
      thumbnail?: { file: LocalMediaFile; path: string };
      onProgress?: (p: UploadProgress) => void;
      signal?: AbortSignal;
      resumeKey?: string;
    } = {},
  ): Promise<UploadedMedia> {
    const ref = await this.upload(file, purpose, path, options);
    if (options.thumbnail) {
      await provider().upload({ file: options.thumbnail.file, bucket: BUCKETS[purpose], path: options.thumbnail.path });
    }
    const { data, error } = await supabase.rpc('register_media', {
      p_bucket: ref.bucket,
      p_object_path: ref.path,
      p_kind: file.kind,
      p_width: file.width ?? undefined,
      p_height: file.height ?? undefined,
      p_duration_ms: file.durationMs ? Math.round(file.durationMs) : undefined,
      p_thumbnail_path: options.thumbnail?.path,
      p_provider: ref.provider,
    });
    if (error) throw error;
    return { mediaId: data as string, ref };
  },

  /** URL temporaires pour des médias privés (avec cache jusqu'à expiration). */
  async accessUrls(refs: MediaRef[], ttlSeconds = PRIVATE_MEDIA_URL_TTL_SECONDS): Promise<(string | null)[]> {
    const now = Date.now();
    const missing = refs.filter((r) => {
      const cached = urlCache.get(cacheKey(r));
      return !cached || cached.expiresAt - now < 5 * 60_000;
    });
    if (missing.length > 0) {
      const grouped = new Map<string, MediaRef[]>();
      missing.forEach((r) => grouped.set(r.provider, [...(grouped.get(r.provider) ?? []), r]));
      for (const [providerId, list] of grouped) {
        const results = await provider(providerId).getAccessUrls(list, ttlSeconds);
        results.forEach((access, i) => {
          if (access) urlCache.set(cacheKey(list[i]), access);
        });
      }
    }
    return refs.map((r) => urlCache.get(cacheKey(r))?.url ?? null);
  },

  async accessUrl(ref: MediaRef, ttlSeconds?: number): Promise<string | null> {
    return (await this.accessUrls([ref], ttlSeconds))[0];
  },

  publicUrl(ref: MediaRef): string {
    return provider(ref.provider).getPublicUrl(ref);
  },

  async remove(refs: MediaRef[]): Promise<void> {
    const grouped = new Map<string, MediaRef[]>();
    refs.forEach((r) => {
      urlCache.delete(cacheKey(r));
      grouped.set(r.provider, [...(grouped.get(r.provider) ?? []), r]);
    });
    for (const [providerId, list] of grouped) await provider(providerId).remove(list);
  },
};

const urlCache = new Map<string, SignedAccess>();
const cacheKey = (r: MediaRef) => `${r.provider}:${r.bucket}/${r.path}`;
