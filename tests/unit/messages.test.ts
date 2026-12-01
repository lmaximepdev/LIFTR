/** Messagerie (retour n°7) : non-lus, heures des messages, ajout en temps réel sans doublon. */
import type { TFunction } from 'i18next';

import { toSummary } from '@/features/messages/api';
import { formatMessageTime, formatVoiceDuration } from '@/features/messages/format';
import { prependMessage } from '@/features/messages/cache';

jest.mock('@/services/supabase/client', () => ({ supabase: {} }));

const peer = (id: string) => ({ id, username: id, display_name: id.toUpperCase(), avatar_path: null });
const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'c1',
  user_a: 'alice',
  user_b: 'bob',
  last_message_at: '2026-12-01T10:00:00Z',
  last_message_preview: 'Salut',
  last_sender_id: 'bob',
  a: peer('alice'),
  b: peer('bob'),
  reads: [] as { user_id: string; last_read_at: string }[],
  ...overrides,
});

describe('résumé de conversation', () => {
  it('l’interlocuteur est l’autre membre', () => {
    expect(toSummary(row(), 'alice').peer?.id).toBe('bob');
    expect(toSummary(row(), 'bob').peer?.id).toBe('alice');
  });

  it('non lu si le dernier message vient de l’autre et après ma dernière lecture', () => {
    expect(toSummary(row(), 'alice').unread).toBe(true);
    expect(toSummary(row({ reads: [{ user_id: 'alice', last_read_at: '2026-12-01T10:05:00Z' }] }), 'alice').unread).toBe(false);
    expect(toSummary(row({ reads: [{ user_id: 'alice', last_read_at: '2026-12-01T09:00:00Z' }] }), 'alice').unread).toBe(true);
    // Mon propre message n'est jamais « non lu » pour moi.
    expect(toSummary(row({ last_sender_id: 'alice' }), 'alice').unread).toBe(false);
  });
});

describe('heure d’un message', () => {
  const t = ((key: string, options: { time: string }) => `${key}:${options.time}`) as unknown as TFunction;
  const now = new Date(2026, 11, 1, 20, 0);
  it('aujourd’hui : l’heure seule ; hier : « Hier » ; sinon la date', () => {
    expect(formatMessageTime(new Date(2026, 11, 1, 18, 30).toISOString(), 'fr', t, now)).toBe('18:30');
    expect(formatMessageTime(new Date(2026, 10, 30, 18, 30).toISOString(), 'fr', t, now)).toBe('messages.yesterdayAt:18:30');
    expect(formatMessageTime(new Date(2026, 10, 28, 9, 5).toISOString(), 'fr', t, now)).toBe('28 nov. 09:05');
  });
});

describe('ajout d’un message reçu en temps réel', () => {
  const message = (id: string) => ({ id, conversation_id: 'c1', sender_id: 'bob', kind: 'text' as const, body: id, media_path: null, duration_ms: null, created_at: '2026-12-01T10:00:00Z' });
  it('ajoute en tête, sans doublon si le message est déjà affiché', () => {
    const data = { pages: [[message('m1')]], pageParams: [null] };
    const once = prependMessage(data, message('m2'));
    expect(once?.pages[0].map((m) => m.id)).toEqual(['m2', 'm1']);
    const twice = prependMessage(once, message('m2'));
    expect(twice?.pages[0].map((m) => m.id)).toEqual(['m2', 'm1']);
    expect(prependMessage(undefined, message('m3'))).toBeUndefined();
  });
});

describe('durée d’un message vocal', () => {
  it('format m:ss arrondi à la seconde', () => {
    expect(formatVoiceDuration(3200)).toBe('0:03');
    expect(formatVoiceDuration(102_400)).toBe('1:42');
    expect(formatVoiceDuration(120_000)).toBe('2:00');
    expect(formatVoiceDuration(null)).toBe('0:00');
  });
});
