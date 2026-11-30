/**
 * Upload reprenable (TUS) contre le VRAI stockage Supabase local :
 * - fichier de 7 Mo envoyé en morceaux de 6 Mo (exigence Supabase) ;
 * - reprise après interruption : seuls les octets manquants sont renvoyés ;
 * - rejouer un envoi terminé renvoie 409 (traité comme « déjà envoyé » par l'app) ;
 * - impossible d'écrire dans le dossier d'un autre utilisateur ;
 * - `register_media` lit lui-même la taille réelle du fichier.
 */
import { randomUUID } from 'node:crypto';

import { TUS_CHUNK_SIZE, TusError, tusUpload, type ResumeStore } from '@/services/media/tus-upload';

import { adminClient, createUser, deleteUser, type TestUser } from './helpers';

const SIZE = 7 * 1024 * 1024;
const data = Uint8Array.from({ length: SIZE }, (_, i) => (i * 31) % 256);
const reader = { size: SIZE, read: async (offset: number, length: number) => data.subarray(offset, offset + length) };

let user: TestUser;
let stranger: TestUser;

async function headersFor(u: TestUser) {
  const { data: session } = await u.client.auth.getSession();
  return {
    authorization: `Bearer ${session.session!.access_token}`,
    apikey: process.env.LIFTR_TEST_PUBLISHABLE_KEY as string,
    'x-upsert': 'false',
  };
}

function recordingFetch(calls: string[]): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    calls.push(init?.method ?? 'GET');
    return fetch(input, init);
  }) as typeof fetch;
}

const endpoint = () => `${process.env.LIFTR_TEST_SUPABASE_URL}/storage/v1/upload/resumable`;

async function storedSize(u: TestUser, folder: string, name: string) {
  const { data: list, error } = await u.client.storage.from('coach-videos').list(folder);
  if (error) throw error;
  return Number(list.find((o) => o.name === name)?.metadata?.size ?? -1);
}

beforeAll(async () => {
  user = await createUser('tus');
  stranger = await createUser('tusx');
});

afterAll(async () => {
  const admin = adminClient();
  const { data: list } = await admin.storage.from('coach-videos').list(`${user.id}/tus`);
  if (list?.length) await admin.storage.from('coach-videos').remove(list.map((o) => `${user.id}/tus/${o.name}`));
  await deleteUser(user);
  await deleteUser(stranger);
});

describe('upload reprenable (TUS) sur Supabase Storage', () => {
  it('envoie 7 Mo en deux morceaux et le serveur enregistre la taille réelle', async () => {
    const name = `${randomUUID()}.mp4`;
    const calls: string[] = [];
    const progress: number[] = [];
    await tusUpload({
      endpoint: endpoint(),
      headers: await headersFor(user),
      bucket: 'coach-videos',
      objectName: `${user.id}/tus/${name}`,
      contentType: 'video/mp4',
      reader,
      fetchImpl: recordingFetch(calls),
      onProgress: (p) => progress.push(p.bytesSent),
    });
    expect(calls).toEqual(['POST', 'PATCH', 'PATCH']);
    expect(progress).toEqual([0, TUS_CHUNK_SIZE, SIZE]);
    expect(await storedSize(user, `${user.id}/tus`, name)).toBe(SIZE);

    // Contenu intact, octet par octet.
    const download = await user.client.storage.from('coach-videos').download(`${user.id}/tus/${name}`);
    expect(download.error).toBeNull();
    expect(new Uint8Array(await download.data!.arrayBuffer())).toEqual(data);

    // L'enregistrement en base lit la taille côté serveur (jamais celle du client).
    const { data: mediaId, error } = await user.client.rpc('register_media', {
      p_bucket: 'coach-videos',
      p_object_path: `${user.id}/tus/${name}`,
      p_kind: 'video',
    });
    expect(error).toBeNull();
    const { data: asset } = await user.client.from('media_assets').select('size_bytes, mime_type').eq('id', mediaId).single();
    expect(asset).toEqual({ size_bytes: SIZE, mime_type: 'video/mp4' });

    // Rejouer l'envoi d'un fichier déjà présent : 409 (l'app le considère comme envoyé).
    await expect(
      tusUpload({ endpoint: endpoint(), headers: await headersFor(user), bucket: 'coach-videos', objectName: `${user.id}/tus/${name}`, contentType: 'video/mp4', reader }),
    ).rejects.toMatchObject({ name: 'TusError', status: 409 });
  });

  it('reprend après une interruption sans renvoyer ce qui est déjà reçu', async () => {
    const name = `${randomUUID()}.mp4`;
    const store = new Map<string, string>();
    const resumeStore: ResumeStore = {
      get: async (k) => store.get(k) ?? null,
      set: async (k, v) => void store.set(k, v),
      remove: async (k) => void store.delete(k),
    };
    const controller = new AbortController();
    const options = {
      endpoint: endpoint(),
      headers: await headersFor(user),
      bucket: 'coach-videos',
      objectName: `${user.id}/tus/${name}`,
      contentType: 'video/mp4',
      reader,
      resumeKey: name,
      resumeStore,
    };
    // Coupure simulée juste après le premier morceau de 6 Mo.
    await expect(
      tusUpload({ ...options, signal: controller.signal, onProgress: (p) => p.bytesSent >= TUS_CHUNK_SIZE && controller.abort() }),
    ).rejects.toThrow('aborted');
    expect(store.has(name)).toBe(true);
    expect(await storedSize(user, `${user.id}/tus`, name)).toBe(-1); // pas encore d'objet

    const calls: string[] = [];
    await tusUpload({ ...options, fetchImpl: recordingFetch(calls) });
    expect(calls).toEqual(['HEAD', 'PATCH']); // seul le dernier Mo est renvoyé
    expect(store.has(name)).toBe(false);
    expect(await storedSize(user, `${user.id}/tus`, name)).toBe(SIZE);
  });

  it('refuse l’écriture dans le dossier d’un autre utilisateur', async () => {
    const attempt = tusUpload({
      endpoint: endpoint(),
      headers: await headersFor(stranger),
      bucket: 'coach-videos',
      objectName: `${user.id}/tus/${randomUUID()}.mp4`,
      contentType: 'video/mp4',
      reader,
    });
    await expect(attempt).rejects.toBeInstanceOf(TusError);
    const error = (await attempt.catch((e: unknown) => e)) as TusError;
    expect(error.status).toBeGreaterThanOrEqual(400);
    expect(error.status).toBeLessThan(500);
  });
});
