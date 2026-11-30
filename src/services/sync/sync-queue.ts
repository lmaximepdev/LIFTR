/**
 * File de synchronisation persistée. Une séance terminée y est déposée AVANT
 * tout appel réseau : si l'envoi échoue (hors-ligne, coupure), elle reste sur
 * l'appareil et est rejouée automatiquement (retour du réseau, retour au
 * premier plan, démarrage). Les envois sont idempotents (UUID client) : un
 * rejeu ne crée jamais de doublon. Rien n'est jamais supprimé silencieusement.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useShallow } from 'zustand/react/shallow';

import { errorKey, isRetryable } from '@/lib/errors';
import { queryClient } from '@/lib/query-client';
import { STORAGE_KEYS, zustandStorage } from '@/lib/storage';
import type { SaveWorkoutPayload } from '@/features/training/payload';
import type { SaveWorkoutResult } from '@/features/training/types';
import { deleteLocalFile, localFileExists } from '@/services/media/local-file';
import { mediaService } from '@/services/media/media-service';
import type { LocalMediaFile } from '@/services/media/types';
import { supabase } from '@/services/supabase/client';
import type { Database } from '@/types/database';

type Visibility = Database['public']['Enums']['visibility'];

export interface ShareIntent {
  postId: string;
  body: string | null;
  visibility: Visibility;
  media: LocalMediaFile[];
}

export interface PendingWorkout {
  id: string;
  userId: string;
  payload: SaveWorkoutPayload;
  share: ShareIntent | null;
  createdAt: string;
  attempts: number;
  nextAttemptAt: number;
  status: 'pending' | 'failed';
  lastError: string | null;
  savedResult: SaveWorkoutResult | null;
}

interface SyncState {
  items: PendingWorkout[];
  syncing: boolean;
  /** Résultats récents (records battus…) pour l'écran de fin de séance. */
  results: Record<string, SaveWorkoutResult>;
  enqueue: (item: Omit<PendingWorkout, 'attempts' | 'nextAttemptAt' | 'status' | 'lastError' | 'savedResult' | 'createdAt'>) => void;
  update: (id: string, patch: Partial<PendingWorkout>) => void;
  remove: (id: string) => void;
  retryFailed: () => void;
}

export const useSyncQueue = create<SyncState>()(
  persist(
    (set) => ({
      items: [],
      syncing: false,
      results: {},
      enqueue: (item) =>
        set((s) => ({
          items: [
            ...s.items.filter((i) => i.id !== item.id),
            { ...item, createdAt: new Date().toISOString(), attempts: 0, nextAttemptAt: 0, status: 'pending', lastError: null, savedResult: null },
          ],
        })),
      update: (id, patch) => set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })),
      remove: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
      retryFailed: () =>
        set((s) => ({ items: s.items.map((i) => (i.status === 'failed' ? { ...i, status: 'pending', nextAttemptAt: 0 } : i)) })),
    }),
    {
      name: STORAGE_KEYS.syncQueue,
      storage: zustandStorage,
      version: 1,
      partialize: (s) => ({ items: s.items }),
    },
  ),
);

/** Délai avant nouvel essai : 5 s, 10 s, 20 s… plafonné à 10 min. */
export function backoffDelay(attempts: number): number {
  return Math.min(5_000 * 2 ** Math.max(0, attempts - 1), 10 * 60_000);
}

async function syncItem(item: PendingWorkout) {
  const { update } = useSyncQueue.getState();
  let result = item.savedResult;
  if (!result) {
    const { data, error } = await supabase.rpc('save_workout', { p_workout: item.payload as never });
    if (error) throw error;
    result = data as unknown as SaveWorkoutResult;
    update(item.id, { savedResult: result });
  }

  if (item.share) {
    const mediaIds: string[] = [];
    for (const [index, file] of item.share.media.entries()) {
      if (!localFileExists(file.uri)) continue; // fichier supprimé par le système : on publie sans lui
      const path = `${item.userId}/${item.share.postId}/${index}.${file.kind === 'video' ? 'mp4' : 'jpg'}`;
      const uploaded = await mediaService.uploadAndRegister(file, 'post', path, { resumeKey: `${item.share.postId}-${index}` });
      mediaIds.push(uploaded.mediaId);
    }
    const { error } = await supabase.rpc('create_post', {
      p_post: {
        id: item.share.postId,
        type: 'workout',
        body: item.share.body,
        visibility: item.share.visibility,
        workout_id: item.payload.id,
        media_ids: mediaIds,
        metadata: { new_records: result.new_records.length },
      },
    });
    if (error) throw error;
    item.share.media.forEach((file) => deleteLocalFile(file.uri));
  }
  return result;
}

let running: Promise<void> | null = null;

/** Traite la file (une seule exécution à la fois). */
export function processSyncQueue(): Promise<void> {
  if (running) return running;
  running = (async () => {
    useSyncQueue.setState({ syncing: true });
    try {
      const now = Date.now();
      const { data: auth } = await supabase.auth.getSession();
      const userId = auth.session?.user.id;
      const due = useSyncQueue
        .getState()
        .items.filter((i) => i.status === 'pending' && i.nextAttemptAt <= now && i.userId === userId);
      let synced = 0;
      for (const item of due) {
        try {
          const result = await syncItem(item);
          useSyncQueue.setState((s) => ({ results: { ...s.results, [item.id]: result } }));
          useSyncQueue.getState().remove(item.id);
          synced += 1;
        } catch (error) {
          const attempts = item.attempts + 1;
          if (isRetryable(error)) {
            useSyncQueue.getState().update(item.id, {
              attempts,
              nextAttemptAt: Date.now() + backoffDelay(attempts),
              lastError: errorKey(error),
            });
          } else {
            useSyncQueue.getState().update(item.id, { attempts, status: 'failed', lastError: errorKey(error) });
          }
        }
      }
      if (synced > 0) {
        await queryClient.invalidateQueries({ queryKey: ['workouts'] });
        await Promise.all(
          [['records'], ['stats'], ['feed'], ['exercise-progress'], ['last-performance'], ['profile'], ['challenges']].map((key) =>
            queryClient.invalidateQueries({ queryKey: key }),
          ),
        );
      }
    } finally {
      useSyncQueue.setState({ syncing: false });
      running = null;
    }
  })();
  return running;
}

/** Séances en attente pour l'utilisateur courant. */
export function usePendingWorkouts(userId: string | undefined) {
  return useSyncQueue(useShallow((s) => s.items.filter((i) => i.userId === userId)));
}
