/**
 * Upload reprenable (TUS) contre un faux serveur en mémoire : découpage en
 * morceaux, reprise à l'octet près après interruption, recalage sur 409,
 * nouvel essai sur erreur réseau, arrêt immédiat sur refus (4xx).
 */
import { TusError, tusUpload, type ResumeStore } from '@/services/media/tus-upload';

class FakeTusServer {
  uploads = new Map<string, { length: number; received: number[]; metadata: string }>();
  calls: string[] = [];
  failNextPatch: 'network' | 403 | 409 | null = null;
  private counter = 0;

  fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const headers = new Headers(init?.headers);
    this.calls.push(method);
    if (method === 'POST') {
      this.counter += 1;
      const id = `https://storage.test/upload/resumable/${this.counter}`;
      this.uploads.set(id, { length: Number(headers.get('Upload-Length')), received: [], metadata: headers.get('Upload-Metadata') ?? '' });
      return new Response(null, { status: 201, headers: { Location: id } });
    }
    const upload = this.uploads.get(url);
    if (!upload) return new Response('not found', { status: 404 });
    if (method === 'HEAD') {
      return new Response(null, { status: 200, headers: { 'Upload-Offset': String(upload.received.length) } });
    }
    // PATCH
    if (this.failNextPatch === 'network') {
      this.failNextPatch = null;
      throw new TypeError('Network request failed');
    }
    if (this.failNextPatch === 403) {
      this.failNextPatch = null;
      return new Response('forbidden', { status: 403 });
    }
    const offset = Number(headers.get('Upload-Offset'));
    if (this.failNextPatch === 409 || offset !== upload.received.length) {
      this.failNextPatch = null;
      return new Response('conflict', { status: 409 });
    }
    const body = init?.body as Uint8Array;
    upload.received.push(...body);
    return new Response(null, { status: 204, headers: { 'Upload-Offset': String(upload.received.length) } });
  }) as typeof fetch;
}

const bytes = (size: number) => Uint8Array.from({ length: size }, (_, i) => i % 251);
const readerFor = (data: Uint8Array) => ({ size: data.length, read: async (offset: number, length: number) => data.slice(offset, offset + length) });
const memoryStore = (): ResumeStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => void data.set(key, value),
    remove: async (key) => void data.delete(key),
  };
};
const noSleep = () => Promise.resolve();
const baseOptions = (server: FakeTusServer, data: Uint8Array) => ({
  endpoint: 'https://storage.test/upload/resumable',
  headers: { authorization: 'Bearer token' },
  bucket: 'coach-videos',
  objectName: 'user/video.mp4',
  contentType: 'video/mp4',
  reader: readerFor(data),
  chunkSize: 10,
  fetchImpl: server.fetch,
  sleep: noSleep,
});

describe('upload TUS', () => {
  it('envoie le fichier par morceaux et signale la progression', async () => {
    const server = new FakeTusServer();
    const data = bytes(25);
    const progress: number[] = [];
    await tusUpload({ ...baseOptions(server, data), onProgress: (p) => progress.push(p.bytesSent) });
    const [upload] = [...server.uploads.values()];
    expect(Uint8Array.from(upload.received)).toEqual(data);
    expect(server.calls).toEqual(['POST', 'PATCH', 'PATCH', 'PATCH']);
    expect(progress).toEqual([0, 10, 20, 25]);
    // Métadonnées encodées en base64 (exigence du protocole).
    expect(upload.metadata).toContain(`objectName ${btoa('user/video.mp4')}`);
  });

  it('reprend à l’octet près après une interruption (même après redémarrage)', async () => {
    const server = new FakeTusServer();
    const data = bytes(30);
    const store = memoryStore();
    const controller = new AbortController();
    await expect(
      tusUpload({
        ...baseOptions(server, data),
        resumeKey: 'post-1',
        resumeStore: store,
        signal: controller.signal,
        onProgress: (p) => p.bytesSent >= 10 && controller.abort(),
      }),
    ).rejects.toThrow('aborted');
    expect(store.data.get('post-1')).toBeDefined();

    server.calls = [];
    await tusUpload({ ...baseOptions(server, data), resumeKey: 'post-1', resumeStore: store });
    // Reprise : HEAD pour connaître la position, puis seulement les 2 morceaux restants.
    expect(server.calls).toEqual(['HEAD', 'PATCH', 'PATCH']);
    expect(Uint8Array.from([...server.uploads.values()][0].received)).toEqual(data);
    expect(store.data.has('post-1')).toBe(false);
  });

  it('réessaie un morceau après une erreur réseau', async () => {
    const server = new FakeTusServer();
    server.failNextPatch = 'network';
    const data = bytes(12);
    await tusUpload(baseOptions(server, data));
    expect(Uint8Array.from([...server.uploads.values()][0].received)).toEqual(data);
    expect(server.calls.filter((c) => c === 'PATCH')).toHaveLength(3);
  });

  it('se recale sur la position du serveur en cas de conflit (409)', async () => {
    const server = new FakeTusServer();
    server.failNextPatch = 409;
    const data = bytes(15);
    await tusUpload(baseOptions(server, data));
    expect(Uint8Array.from([...server.uploads.values()][0].received)).toEqual(data);
    expect(server.calls).toContain('HEAD');
  });

  it('abandonne immédiatement sur un refus (403), sans boucler', async () => {
    const server = new FakeTusServer();
    server.failNextPatch = 403;
    await expect(tusUpload(baseOptions(server, bytes(15)))).rejects.toMatchObject({ name: 'TusError', status: 403 });
    expect(server.calls.filter((c) => c === 'PATCH')).toHaveLength(1);
  });

  it('repart de zéro si l’envoi mémorisé a expiré côté serveur', async () => {
    const server = new FakeTusServer();
    const store = memoryStore();
    await store.set('old', 'https://storage.test/upload/resumable/expired');
    await tusUpload({ ...baseOptions(server, bytes(5)), resumeKey: 'old', resumeStore: store });
    expect(server.calls).toEqual(['HEAD', 'POST', 'PATCH']);
  });

  it('expose le statut HTTP des erreurs', () => {
    const error = new TusError('TUS create failed: 409', 409);
    expect(error.status).toBe(409);
    expect(error).toBeInstanceOf(Error);
  });
});
