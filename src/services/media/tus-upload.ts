/**
 * Client TUS minimal (protocole d'upload reprenable, utilisé par Supabase
 * Storage pour les gros fichiers). Les morceaux font exactement 6 Mo comme
 * exigé par Supabase. En cas de coupure réseau, l'envoi reprend à l'octet près
 * (y compris après un redémarrage de l'app, via `ResumeStore`).
 * Indépendant de React Native : testé en Node contre la stack locale.
 */
import type { ChunkReader, UploadProgress } from './types';

export const TUS_CHUNK_SIZE = 6 * 1024 * 1024;

export interface ResumeStore {
  get(key: string): Promise<string | null>;
  set(key: string, uploadUrl: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface TusUploadOptions {
  endpoint: string;
  headers: Record<string, string>;
  bucket: string;
  objectName: string;
  contentType: string;
  reader: ChunkReader;
  chunkSize?: number;
  resumeKey?: string;
  resumeStore?: ResumeStore;
  onProgress?: (progress: UploadProgress) => void;
  signal?: AbortSignal;
  maxRetriesPerChunk?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

const encodeMeta = (value: string) => {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return globalThis.btoa(binary);
};

export class TusError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'TusError';
  }
}

export async function tusUpload(options: TusUploadOptions): Promise<void> {
  const {
    endpoint,
    headers,
    reader,
    chunkSize = TUS_CHUNK_SIZE,
    resumeKey,
    resumeStore,
    onProgress,
    signal,
    maxRetriesPerChunk = 3,
    fetchImpl = fetch,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  } = options;
  const base = { 'Tus-Resumable': '1.0.0', ...headers };

  let uploadUrl: string | null = resumeKey && resumeStore ? await resumeStore.get(resumeKey) : null;
  let offset = 0;

  if (uploadUrl) {
    // Reprise : on demande au serveur jusqu'où il a reçu le fichier.
    const head = await fetchImpl(uploadUrl, { method: 'HEAD', headers: base, signal });
    if (head.ok) {
      offset = Number(head.headers.get('Upload-Offset') ?? 0);
    } else {
      uploadUrl = null;
      if (resumeKey && resumeStore) await resumeStore.remove(resumeKey);
    }
  }

  if (!uploadUrl) {
    const metadata = [
      `bucketName ${encodeMeta(options.bucket)}`,
      `objectName ${encodeMeta(options.objectName)}`,
      `contentType ${encodeMeta(options.contentType)}`,
      `cacheControl ${encodeMeta('3600')}`,
    ].join(',');
    const create = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { ...base, 'Upload-Length': String(reader.size), 'Upload-Metadata': metadata },
      signal,
    });
    if (!create.ok) throw new TusError(`TUS create failed: ${create.status} ${await create.text()}`, create.status);
    const location = create.headers.get('Location');
    if (!location) throw new TusError('TUS create returned no Location header');
    uploadUrl = new URL(location, endpoint).toString();
    if (resumeKey && resumeStore) await resumeStore.set(resumeKey, uploadUrl);
  }

  onProgress?.({ bytesSent: offset, totalBytes: reader.size });

  while (offset < reader.size) {
    if (signal?.aborted) throw new TusError('aborted');
    const length = Math.min(chunkSize, reader.size - offset);
    const chunk = await reader.read(offset, length);
    let attempt = 0;
    for (;;) {
      try {
        const res = await fetchImpl(uploadUrl, {
          method: 'PATCH',
          headers: { ...base, 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream' },
          body: chunk as unknown as BodyInit,
          signal,
        });
        if (res.status === 409) {
          // Décalage désynchronisé : on se recale sur la position du serveur.
          const head = await fetchImpl(uploadUrl, { method: 'HEAD', headers: base, signal });
          offset = Number(head.headers.get('Upload-Offset') ?? offset);
          break;
        }
        if (!res.ok) throw new TusError(`TUS patch failed: ${res.status}`, res.status);
        offset = Number(res.headers.get('Upload-Offset') ?? offset + length);
        break;
      } catch (error) {
        attempt += 1;
        const status = error instanceof TusError ? error.status : undefined;
        const fatal = status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429;
        if (fatal || attempt > maxRetriesPerChunk || signal?.aborted) throw error;
        await sleep(500 * 2 ** attempt);
      }
    }
    onProgress?.({ bytesSent: offset, totalBytes: reader.size });
  }

  if (resumeKey && resumeStore) await resumeStore.remove(resumeKey);
}
