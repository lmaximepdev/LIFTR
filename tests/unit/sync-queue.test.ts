/**
 * File de synchronisation hors-ligne : une séance n'est jamais perdue, les
 * erreurs réseau sont réessayées avec un délai croissant, les refus serveur
 * sont conservés (jamais supprimés silencieusement) et le rejeu est idempotent.
 */
import { backoffDelay, processSyncQueue, useSyncQueue } from '@/services/sync/sync-queue';

const mockRpc = jest.fn();
const mockUpload = jest.fn();

jest.mock('@/services/supabase/client', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: 'user-1' } } } }) },
  },
}));
jest.mock('@/services/media/media-service', () => ({
  mediaService: { uploadAndRegister: (...args: unknown[]) => mockUpload(...args) },
}));
jest.mock('@/services/media/local-file', () => ({ localFileExists: () => true, deleteLocalFile: jest.fn() }));
jest.mock('@/lib/query-client', () => ({ queryClient: { invalidateQueries: jest.fn(() => Promise.resolve()) } }));

const payload = (id: string) => ({
  id,
  title: 'Push',
  notes: null,
  started_at: '2026-11-30T08:00:00Z',
  ended_at: '2026-11-30T09:00:00Z',
  timezone: 'Europe/Paris',
  template_id: null,
  program_id: null,
  program_day_id: null,
  client_created_at: '2026-11-30T09:00:00Z',
  exercises: [],
});

const enqueue = (id: string, userId = 'user-1', share: Parameters<ReturnType<typeof useSyncQueue.getState>['enqueue']>[0]['share'] = null) =>
  useSyncQueue.getState().enqueue({ id, userId, payload: payload(id), share });

const saved = (id: string, records = 0) => ({
  data: { workout_id: id, new_records: Array.from({ length: records }, () => ({ exercise_id: 'e', record_type: 'max_weight', value: 100 })) },
  error: null,
});

beforeEach(() => {
  useSyncQueue.setState({ items: [], results: {}, syncing: false });
  mockRpc.mockReset();
  mockUpload.mockReset();
});

describe('file de synchronisation', () => {
  it('envoie la séance puis la retire de la file', async () => {
    mockRpc.mockResolvedValueOnce(saved('w1', 2));
    enqueue('w1');
    await processSyncQueue();
    expect(mockRpc).toHaveBeenCalledWith('save_workout', { p_workout: expect.objectContaining({ id: 'w1' }) });
    expect(useSyncQueue.getState().items).toHaveLength(0);
    expect(useSyncQueue.getState().results.w1.new_records).toHaveLength(2);
    expect(useSyncQueue.getState().syncing).toBe(false);
  });

  it('hors-ligne : garde la séance et planifie un nouvel essai', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'TypeError: Network request failed' } });
    enqueue('w2');
    const before = Date.now();
    await processSyncQueue();
    const [item] = useSyncQueue.getState().items;
    expect(item).toMatchObject({ id: 'w2', status: 'pending', attempts: 1, lastError: 'errors.network' });
    expect(item.nextAttemptAt).toBeGreaterThanOrEqual(before + 5_000);

    // Pas de nouvel essai avant l'échéance.
    await processSyncQueue();
    expect(mockRpc).toHaveBeenCalledTimes(1);

    // À l'échéance (retour du réseau), l'envoi aboutit.
    useSyncQueue.getState().update('w2', { nextAttemptAt: 0 });
    mockRpc.mockResolvedValueOnce(saved('w2'));
    await processSyncQueue();
    expect(useSyncQueue.getState().items).toHaveLength(0);
  });

  it('refus du serveur : conservée en échec, jamais supprimée, ré-essayable manuellement', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'permission denied' } });
    enqueue('w3');
    await processSyncQueue();
    expect(useSyncQueue.getState().items[0]).toMatchObject({ status: 'failed', lastError: 'errors.forbidden', attempts: 1 });

    await processSyncQueue();
    expect(mockRpc).toHaveBeenCalledTimes(1);

    useSyncQueue.getState().retryFailed();
    expect(useSyncQueue.getState().items[0]).toMatchObject({ status: 'pending', nextAttemptAt: 0 });
  });

  it('n’envoie jamais les séances d’un autre compte connecté sur l’appareil', async () => {
    enqueue('other', 'user-2');
    await processSyncQueue();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(useSyncQueue.getState().items).toHaveLength(1);
  });

  it('publication : la séance n’est pas renvoyée si seule la publication a échoué', async () => {
    mockRpc
      .mockResolvedValueOnce(saved('w5', 1))
      .mockResolvedValueOnce({ data: null, error: { message: 'Failed to fetch' } })
      .mockResolvedValueOnce({ data: 'post-5', error: null });
    mockUpload.mockResolvedValue({ mediaId: 'media-1' });
    enqueue('w5', 'user-1', {
      postId: 'post-5',
      body: 'Top séance',
      visibility: 'public',
      media: [{ uri: 'file:///photo.jpg', kind: 'image', mimeType: 'image/jpeg' }],
    });

    await processSyncQueue();
    const [item] = useSyncQueue.getState().items;
    expect(item.savedResult?.workout_id).toBe('w5');
    expect(item.status).toBe('pending');

    useSyncQueue.getState().update('w5', { nextAttemptAt: 0 });
    await processSyncQueue();

    expect(useSyncQueue.getState().items).toHaveLength(0);
    expect(mockRpc.mock.calls.map((call) => call[0])).toEqual(['save_workout', 'create_post', 'create_post']);
    expect(mockRpc).toHaveBeenLastCalledWith('create_post', {
      p_post: expect.objectContaining({ id: 'post-5', workout_id: 'w5', media_ids: ['media-1'], metadata: { new_records: 1 } }),
    });
    expect(mockUpload).toHaveBeenCalledWith(expect.objectContaining({ uri: 'file:///photo.jpg' }), 'post', 'user-1/post-5/0.jpg', {
      resumeKey: 'post-5-0',
    });
  });

  it('une seule synchronisation à la fois', async () => {
    let release: (value: unknown) => void = () => undefined;
    mockRpc.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    enqueue('w6');
    const first = processSyncQueue();
    const second = processSyncQueue();
    expect(second).toBe(first);
    release(saved('w6'));
    await first;
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  it('délai d’attente croissant plafonné à 10 minutes', () => {
    expect(backoffDelay(1)).toBe(5_000);
    expect(backoffDelay(2)).toBe(10_000);
    expect(backoffDelay(3)).toBe(20_000);
    expect(backoffDelay(30)).toBe(600_000);
  });
});
