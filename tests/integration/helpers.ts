/**
 * Outils des tests d'intégration : création de vrais comptes via l'API Auth
 * locale, clients authentifiés, et client administrateur (clé secrète locale).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

const url = () => process.env.LIFTR_TEST_SUPABASE_URL as string;
const publishableKey = () => process.env.LIFTR_TEST_PUBLISHABLE_KEY as string;
const secretKey = () => process.env.LIFTR_TEST_SECRET_KEY as string;

const clientOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

export function adminClient(): SupabaseClient {
  return createClient(url(), secretKey(), clientOptions);
}

export function anonClient(): SupabaseClient {
  return createClient(url(), publishableKey(), clientOptions);
}

export const shortId = (length = 8) => randomUUID().replace(/-/g, '').slice(0, length);

export interface TestUser {
  id: string;
  email: string;
  password: string;
  username: string;
  client: SupabaseClient;
}

export async function createUser(prefix = 'user', options: { isPrivate?: boolean; onboard?: boolean } = {}): Promise<TestUser> {
  const email = `${prefix}-${shortId(10)}@test.liftr.local`;
  const password = `Pw-${shortId(12)}!`;
  const username = `${prefix}_${shortId(6)}`.toLowerCase();
  const client = anonClient();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: {
        username,
        display_name: `${prefix} ${username.slice(-4)}`,
        locale: 'fr',
        terms_version: '2026-11-30',
        privacy_version: '2026-11-30',
        age_confirmed: true,
      },
    },
  });
  if (error) throw error;
  if (!data.session) {
    // Confirmation par e-mail activée : on confirme via l'API admin puis on se connecte.
    await adminClient().auth.admin.updateUserById(data.user!.id, { email_confirm: true });
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error) throw signIn.error;
  }
  const id = data.user!.id;
  if (options.isPrivate || options.onboard !== false) {
    const { error: updateError } = await client
      .from('profiles')
      .update({ is_private: !!options.isPrivate, onboarded_at: new Date().toISOString() })
      .eq('id', id);
    if (updateError) throw updateError;
  }
  return { id, email, password, username, client };
}

export async function deleteUser(user: TestUser | string) {
  const id = typeof user === 'string' ? user : user.id;
  await adminClient().auth.admin.deleteUser(id);
}

export async function exerciseId(client: SupabaseClient, slug: string): Promise<string> {
  const { data, error } = await client.from('exercises').select('id').eq('slug', slug).single();
  if (error) throw error;
  return data.id as string;
}

interface SetInput {
  weight_kg?: number | null;
  reps?: number | null;
  duration_seconds?: number | null;
  set_type?: 'normal' | 'warmup' | 'dropset' | 'failure';
}

export function buildWorkout(
  exercises: { exercise_id: string; sets: SetInput[] }[],
  overrides: Partial<{ id: string; title: string; started_at: string; ended_at: string }> = {},
) {
  const started = overrides.started_at ?? new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const ended = overrides.ended_at ?? new Date(Date.parse(started) + 55 * 60 * 1000).toISOString();
  return {
    id: overrides.id ?? randomUUID(),
    title: overrides.title ?? 'Push',
    started_at: started,
    ended_at: ended,
    timezone: 'Europe/Paris',
    exercises: exercises.map((e) => ({
      id: randomUUID(),
      exercise_id: e.exercise_id,
      rest_seconds: 120,
      sets: e.sets.map((s) => ({ id: randomUUID(), set_type: 'normal', completed_at: ended, ...s })),
    })),
  };
}

export async function follow(follower: TestUser, target: TestUser) {
  const { error } = await follower.client.from('follows').insert({ follower_id: follower.id, following_id: target.id });
  if (error) throw error;
}

/** Fichier MP4 minimal (signature ftyp) pour les tests de stockage. */
export function fakeMp4(bytes = 2048): Uint8Array {
  const data = new Uint8Array(bytes);
  const header = [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32];
  header.forEach((b, i) => { data[i] = b; });
  return data;
}
