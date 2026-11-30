/**
 * Limites des médias (configurables). Les mêmes limites de taille et de type
 * sont appliquées côté serveur par les buckets Supabase Storage.
 * Plan Supabase Free : 50 Mo maximum par fichier.
 */
export const MEDIA_LIMITS = {
  coachVideo: { maxBytes: 50 * 1024 * 1024, maxDurationSeconds: 90 },
  postVideo: { maxBytes: 50 * 1024 * 1024, maxDurationSeconds: 60 },
  image: { maxBytes: 15 * 1024 * 1024, maxDimension: 2048, quality: 0.82 },
  avatar: { maxDimension: 512, quality: 0.85 },
  banner: { maxWidth: 1500, quality: 0.82 },
  postMaxItems: 4,
} as const;

/** Durée de validité des URL signées des médias privés (secondes). */
export const PRIVATE_MEDIA_URL_TTL_SECONDS = 60 * 60;

/** Au-delà de cette taille, l'upload est découpé et reprenable (protocole TUS). */
export const RESUMABLE_UPLOAD_THRESHOLD_BYTES = 6 * 1024 * 1024;
