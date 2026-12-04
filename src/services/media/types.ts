/**
 * Contrat du stockage média, INDÉPENDANT du fournisseur.
 * La logique métier ne manipule que ces types. Pour passer à Bunny Stream ou
 * Cloudflare Stream, il suffit d'ajouter une implémentation de
 * `MediaStorageProvider` et de l'enregistrer dans `media-service.ts`.
 */
export type MediaProviderId = 'supabase' | 'bunny' | 'cloudflare';
export type MediaKind = 'image' | 'video';
export type MediaPurpose = 'post' | 'coach_video' | 'avatar' | 'banner' | 'checkin';

/** Référence persistée en base (table media_assets) : jamais le fichier lui-même. */
export interface MediaRef {
  provider: MediaProviderId;
  bucket: string;
  path: string;
}

export interface LocalMediaFile {
  uri: string;
  kind: MediaKind;
  mimeType: string;
  sizeBytes?: number | null;
  width?: number | null;
  height?: number | null;
  durationMs?: number | null;
}

export interface UploadProgress {
  bytesSent: number;
  totalBytes: number;
}

export interface UploadRequest {
  file: LocalMediaFile;
  bucket: string;
  path: string;
  onProgress?: (progress: UploadProgress) => void;
  signal?: AbortSignal;
  /** Identifiant stable permettant de reprendre un envoi interrompu. */
  resumeKey?: string;
}

export interface SignedAccess {
  url: string;
  expiresAt: number;
}

export interface MediaStorageProvider {
  readonly id: MediaProviderId;
  upload(request: UploadRequest): Promise<MediaRef>;
  /** URL temporaire et sécurisée (l'autorisation est vérifiée par le fournisseur). */
  getAccessUrls(refs: MediaRef[], ttlSeconds: number): Promise<(SignedAccess | null)[]>;
  /** URL publique (buckets publics uniquement). */
  getPublicUrl(ref: MediaRef): string;
  remove(refs: MediaRef[]): Promise<void>;
}

/** Lecture d'un fichier local par morceaux (permet l'upload reprenable). */
export interface ChunkReader {
  size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
}
