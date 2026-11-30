import { unwrap } from '@/lib/errors';
import { supabase } from '@/services/supabase/client';
import type { Database, Json } from '@/types/database';

export type ChallengeMetric = Database['public']['Enums']['challenge_metric'];
export type ChallengeScope = Database['public']['Enums']['challenge_scope'];

export interface ChallengeRow {
  id: string;
  slug: string | null;
  creator_id: string | null;
  scope: ChallengeScope;
  title: string;
  description: string | null;
  translations: Json;
  metric: ChallengeMetric;
  target_value: number;
  weekly_target: number | null;
  starts_at: string;
  ends_at: string;
  participant_count: number;
  exercise: { id: string; name: string; translations: Json } | null;
  my: { status: string; progress: number; completed_at: string | null }[];
}

const SELECT =
  'id, slug, creator_id, scope, title, description, translations, metric, target_value, weekly_target, starts_at, ends_at, participant_count, exercise:exercises(id, name, translations), my:challenge_participants(status, progress, completed_at)';

export async function fetchChallenges(userId: string) {
  return unwrap(
    await supabase
      .from('challenges')
      .select(SELECT)
      .eq('my.user_id', userId)
      .gt('ends_at', new Date(Date.now() - 45 * 86400000).toISOString())
      .order('ends_at')
      .limit(100),
  ) as unknown as ChallengeRow[];
}

export async function fetchChallenge(id: string, userId: string) {
  return unwrap(await supabase.from('challenges').select(SELECT).eq('id', id).eq('my.user_id', userId).single()) as unknown as ChallengeRow;
}

export const joinChallenge = async (id: string) => {
  const { error } = await supabase.rpc('join_challenge', { p_challenge_id: id });
  if (error) throw error;
};

export const leaveChallenge = async (id: string) => {
  const { error } = await supabase.rpc('leave_challenge', { p_challenge_id: id });
  if (error) throw error;
};

export interface NewChallenge {
  scope: 'friends' | 'individual';
  title: string;
  description?: string;
  metric: ChallengeMetric;
  target_value: number;
  exercise_id?: string | null;
  weekly_target?: number | null;
  ends_at: string;
  invite_user_ids?: string[];
}

export const createChallenge = async (input: NewChallenge) =>
  unwrap(await supabase.rpc('create_challenge', { p_challenge: input as unknown as Json })) as string;

export async function fetchChallengeLeaderboard(id: string) {
  return unwrap(await supabase.rpc('get_challenge_leaderboard', { p_challenge_id: id, p_limit: 100 }));
}

export async function fetchLeaderboard(scope: 'following' | 'global', metric: 'workouts' | 'volume', days: number) {
  return unwrap(await supabase.rpc('get_leaderboard', { p_scope: scope, p_metric: metric, p_days: days, p_limit: 50 }));
}

export async function fetchAchievements(userId: string) {
  const [all, mine] = await Promise.all([
    supabase.from('achievements').select('id, slug, category, name, description, translations, icon, tier, sort_order').order('sort_order'),
    supabase.from('user_achievements').select('achievement_id, unlocked_at').eq('user_id', userId),
  ]);
  const unlocked = new Map((unwrap(mine) ?? []).map((u) => [u.achievement_id, u.unlocked_at]));
  return unwrap(all).map((a) => ({ ...a, unlocked_at: unlocked.get(a.id) ?? null }));
}

/** Abonnements mutuels (seules personnes invitables à un challenge entre amis). */
export async function fetchMutualFollows(userId: string) {
  const following = unwrap(
    await supabase
      .from('follows')
      .select('following_id, user:profiles!follows_following_id_fkey(id, username, display_name, avatar_path, is_coach, is_private)')
      .eq('follower_id', userId)
      .eq('status', 'accepted')
      .limit(500),
  );
  const followers = unwrap(await supabase.from('follows').select('follower_id').eq('following_id', userId).eq('status', 'accepted').limit(2000));
  const back = new Set(followers.map((f) => f.follower_id));
  return following.filter((f) => back.has(f.following_id)).map((f) => f.user as unknown as { id: string; username: string; display_name: string; avatar_path: string | null; is_coach: boolean; is_private: boolean });
}

/** Titre / description localisés d'un challenge officiel. */
export function localizedChallenge(c: Pick<ChallengeRow, 'title' | 'description' | 'translations'>, lang: string) {
  const tr = (c.translations as Record<string, { title?: string; description?: string } | undefined> | null)?.[lang];
  return { title: tr?.title ?? c.title, description: tr?.description ?? c.description };
}
