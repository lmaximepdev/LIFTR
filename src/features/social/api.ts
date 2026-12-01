import { AppError, unwrap } from '@/lib/errors';
import { supabase } from '@/services/supabase/client';
import type { Database, Json } from '@/types/database';

import type { PostRecord } from './workout-summary';

export type Visibility = Database['public']['Enums']['visibility'];
export type PostType = Database['public']['Enums']['post_type'];
export type ReportReason = Database['public']['Enums']['report_reason'];
export type ReportTarget = Database['public']['Enums']['report_target'];

export const PROFILE_MINI = 'id, username, display_name, avatar_path, is_coach, is_private';

export const POST_SELECT = `id, author_id, type, body, visibility, workout_id, challenge_id, metadata, like_count, comment_count, moderation_status, created_at, edited_at, liked_by_me, saved_by_me,
author:profiles!posts_author_id_fkey(${PROFILE_MINI}),
media:post_media(position, asset:media_assets(id, provider, bucket, object_path, kind, width, height, duration_ms, thumbnail_path)),
workout:workouts(id, title, started_at, duration_seconds, total_volume_kg, total_sets, exercise_count, muscle_groups, workout_exercises(position, set_count, best_set, is_warmup, exercise:exercises(id, name, translations, tracking_type)), personal_records(exercise_id, record_type, value, previous_value))`;

export interface MiniProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  is_coach: boolean;
  is_private: boolean;
}

export interface PostMediaAsset {
  id: string;
  provider: 'supabase' | 'bunny' | 'cloudflare';
  bucket: string;
  object_path: string;
  kind: 'image' | 'video';
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  thumbnail_path: string | null;
}

export interface FeedPost {
  id: string;
  author_id: string;
  type: PostType;
  body: string | null;
  visibility: Visibility;
  workout_id: string | null;
  challenge_id: string | null;
  metadata: Record<string, unknown>;
  like_count: number;
  comment_count: number;
  moderation_status: string;
  created_at: string;
  edited_at: string | null;
  liked_by_me: boolean;
  saved_by_me: boolean;
  author: MiniProfile | null;
  media: { position: number; asset: PostMediaAsset | null }[];
  workout: {
    id: string;
    title: string;
    started_at: string;
    duration_seconds: number;
    total_volume_kg: number;
    total_sets: number;
    exercise_count: number;
    muscle_groups: string[];
    workout_exercises: {
      position: number;
      set_count: number;
      best_set: { weight_kg: number | null; reps: number | null; duration_seconds: number | null } | null;
      /** Exercice d'échauffement (exclu des résumés). */
      is_warmup?: boolean;
      exercise: { id: string; name: string; translations: Json; tracking_type: string } | null;
    }[];
    /** Records établis pendant la séance (vides si l'auteur ne partage pas ses records). */
    personal_records: PostRecord[];
  } | null;
}

export interface FeedCursor {
  createdAt: string;
  id: string;
}

const PAGE = 20;
const asPosts = (data: unknown) => (data ?? []) as FeedPost[];

export async function fetchHomeFeed(cursor: FeedCursor | null) {
  const { data, error } = await supabase
    .rpc('get_home_feed', { p_cursor_created_at: cursor?.createdAt, p_cursor_id: cursor?.id, p_limit: PAGE })
    .select(POST_SELECT);
  if (error) throw error;
  return asPosts(data);
}

export async function fetchExploreRecent(cursor: FeedCursor | null, type?: PostType) {
  const { data, error } = await supabase
    .rpc('get_explore_recent', { p_cursor_created_at: cursor?.createdAt, p_cursor_id: cursor?.id, p_limit: PAGE, p_type: type })
    .select(POST_SELECT);
  if (error) throw error;
  return asPosts(data);
}

export async function fetchExplorePopular(offset: number, type?: PostType) {
  const { data, error } = await supabase.rpc('get_explore_popular', { p_offset: offset, p_limit: PAGE, p_type: type }).select(POST_SELECT);
  if (error) throw error;
  return asPosts(data);
}

export async function fetchUserPosts(userId: string, cursor: FeedCursor | null, type?: PostType) {
  const { data, error } = await supabase
    .rpc('get_user_posts', { p_user_id: userId, p_cursor_created_at: cursor?.createdAt, p_cursor_id: cursor?.id, p_limit: PAGE, p_type: type })
    .select(POST_SELECT);
  if (error) throw error;
  return asPosts(data);
}

export async function fetchSavedPosts(cursor: string | null) {
  const { data, error } = await supabase.rpc('get_saved_posts', { p_cursor_created_at: cursor ?? undefined, p_limit: PAGE }).select(POST_SELECT);
  if (error) throw error;
  return asPosts(data);
}

export async function searchPosts(query: string, offset = 0) {
  const { data, error } = await supabase.rpc('search_posts', { p_query: query, p_offset: offset, p_limit: PAGE }).select(POST_SELECT);
  if (error) throw error;
  return asPosts(data);
}

export async function fetchPost(id: string) {
  return unwrap(await supabase.from('posts').select(POST_SELECT).eq('id', id).single()) as unknown as FeedPost;
}

export async function createPost(input: { id?: string; type: PostType; body?: string | null; visibility: Visibility; workoutId?: string | null; mediaIds?: string[]; metadata?: Record<string, unknown> }) {
  return unwrap(
    await supabase.rpc('create_post', {
      p_post: {
        id: input.id,
        type: input.type,
        body: input.body ?? null,
        visibility: input.visibility,
        workout_id: input.workoutId ?? null,
        media_ids: input.mediaIds ?? [],
        metadata: (input.metadata ?? {}) as Json,
      } as Json,
    }),
  ) as string;
}

export async function updatePost(id: string, patch: { body?: string | null; visibility?: Visibility }) {
  const rows = unwrap(await supabase.from('posts').update(patch).eq('id', id).select('id'));
  if (rows.length === 0) throw new AppError('forbidden');
}

/** Titre de la séance liée à une publication (modifiable par son auteur uniquement : RLS). */
export async function renameWorkout(workoutId: string, title: string) {
  const rows = unwrap(await supabase.from('workouts').update({ title }).eq('id', workoutId).select('id'));
  if (rows.length === 0) throw new AppError('forbidden');
}

export async function deletePost(id: string) {
  unwrap(await supabase.from('posts').delete().eq('id', id).select('id'));
}

export async function setLike(postId: string, userId: string, liked: boolean) {
  if (liked) {
    const { error } = await supabase.from('likes').insert({ post_id: postId, user_id: userId });
    if (error && error.code !== '23505') throw error;
  } else {
    const { error } = await supabase.from('likes').delete().eq('post_id', postId).eq('user_id', userId);
    if (error) throw error;
  }
}

export async function setSaved(postId: string, userId: string, saved: boolean) {
  if (saved) {
    const { error } = await supabase.from('saved_posts').insert({ post_id: postId, user_id: userId });
    if (error && error.code !== '23505') throw error;
  } else {
    const { error } = await supabase.from('saved_posts').delete().eq('post_id', postId).eq('user_id', userId);
    if (error) throw error;
  }
}

export async function fetchLikers(postId: string) {
  return unwrap(
    await supabase.from('likes').select(`created_at, user:profiles!likes_user_id_fkey(${PROFILE_MINI})`).eq('post_id', postId).order('created_at', { ascending: false }).limit(100),
  );
}

// ---------------------------------------------------------------- Comments
export const COMMENT_SELECT = `id, post_id, author_id, parent_id, body, reply_count, created_at, edited_at, author:profiles!comments_author_id_fkey(${PROFILE_MINI})`;

export interface PostComment {
  id: string;
  post_id: string;
  author_id: string;
  parent_id: string | null;
  body: string;
  reply_count: number;
  created_at: string;
  edited_at: string | null;
  author: MiniProfile | null;
}

export async function fetchComments(postId: string, cursor: string | null) {
  let query = supabase.from('comments').select(COMMENT_SELECT).eq('post_id', postId).is('parent_id', null).order('created_at').limit(30);
  if (cursor) query = query.gt('created_at', cursor);
  return unwrap(await query) as unknown as PostComment[];
}

export async function fetchReplies(commentId: string) {
  return unwrap(await supabase.from('comments').select(COMMENT_SELECT).eq('parent_id', commentId).order('created_at').limit(100)) as unknown as PostComment[];
}

export async function addComment(input: { id: string; postId: string; authorId: string; body: string; parentId?: string | null }) {
  return unwrap(
    await supabase
      .from('comments')
      .insert({ id: input.id, post_id: input.postId, author_id: input.authorId, body: input.body.trim(), parent_id: input.parentId ?? null })
      .select(COMMENT_SELECT)
      .single(),
  ) as unknown as PostComment;
}

export async function deleteComment(id: string) {
  unwrap(await supabase.from('comments').delete().eq('id', id).select('id'));
}

// ------------------------------------------------------------ Moderation
export async function report(reporterId: string, targetType: ReportTarget, targetId: string, reason: ReportReason, details?: string) {
  const { error } = await supabase.from('reports').insert({ reporter_id: reporterId, target_type: targetType, target_id: targetId, reason, details: details?.trim() || null });
  // Déjà signalé par cet utilisateur : rien à faire.
  if (error && error.code !== '23505') throw error;
}

// -------------------------------------------------------------- Social graph
export async function follow(followerId: string, targetId: string) {
  const { error } = await supabase.from('follows').insert({ follower_id: followerId, following_id: targetId });
  if (error && error.code !== '23505') throw error;
}

export async function unfollow(followerId: string, targetId: string) {
  unwrap(await supabase.from('follows').delete().eq('follower_id', followerId).eq('following_id', targetId).select('follower_id'));
}

export async function removeFollower(myId: string, followerId: string) {
  unwrap(await supabase.from('follows').delete().eq('follower_id', followerId).eq('following_id', myId).select('follower_id'));
}

export async function respondFollowRequest(followerId: string, accept: boolean) {
  unwrap(await supabase.rpc('respond_follow_request', { p_follower_id: followerId, p_accept: accept }));
}

export async function block(blockerId: string, targetId: string) {
  const { error } = await supabase.from('blocks').insert({ blocker_id: blockerId, blocked_id: targetId });
  if (error && error.code !== '23505') throw error;
}

export async function unblock(blockerId: string, targetId: string) {
  unwrap(await supabase.from('blocks').delete().eq('blocker_id', blockerId).eq('blocked_id', targetId).select('blocker_id'));
}

export async function fetchBlocked(userId: string) {
  return unwrap(
    await supabase.from('blocks').select(`created_at, user:profiles!blocks_blocked_id_fkey(${PROFILE_MINI})`).eq('blocker_id', userId).order('created_at', { ascending: false }),
  );
}

export async function fetchConnections(userId: string, kind: 'followers' | 'following', offset: number) {
  const column = kind === 'followers' ? 'following_id' : 'follower_id';
  const join = kind === 'followers' ? `user:profiles!follows_follower_id_fkey(${PROFILE_MINI})` : `user:profiles!follows_following_id_fkey(${PROFILE_MINI})`;
  return unwrap(
    await supabase
      .from('follows')
      .select(`status, created_at, ${join}`)
      .eq(column, userId)
      .eq('status', 'accepted')
      .order('created_at', { ascending: false })
      .range(offset, offset + 49),
  ) as unknown as { status: string; created_at: string; user: MiniProfile | null }[];
}

export async function fetchFollowRequests(userId: string) {
  return unwrap(
    await supabase
      .from('follows')
      .select(`created_at, user:profiles!follows_follower_id_fkey(${PROFILE_MINI})`)
      .eq('following_id', userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false }),
  ) as unknown as { created_at: string; user: MiniProfile | null }[];
}

// ----------------------------------------------------------------- Profiles
export interface CoachingLink {
  relationship_id: string;
  status: 'pending' | 'active';
  initiated_by_me: boolean;
}

export interface ProfilePayload {
  profile: Database['public']['Tables']['profiles']['Row'];
  relationship: { is_me: boolean; following: 'none' | 'pending' | 'accepted'; followed_by: boolean; blocked_by_me: boolean };
  permissions: { can_view_content: boolean; can_view_workouts: boolean; can_view_records: boolean; can_compare: boolean };
  coach: {
    professional_name: string | null;
    headline: string | null;
    bio: string | null;
    specialties: string[];
    experience_years: number | null;
    accepting_students: boolean;
    student_count: number;
    certifications: { id: string; name: string; issuer: string | null; year: number | null; verification_status: string }[];
  } | null;
  coaching: { relationship_id: string; status: string; role: 'coach' | 'student'; initiated_by_me: boolean } | null;
  /** Les deux sens de coaching, indépendants (je coache cette personne / elle me coache). */
  coaching_links?: { as_coach: CoachingLink | null; as_student: CoachingLink | null };
}

export async function fetchProfile(username: string) {
  return unwrap(await supabase.rpc('get_profile', { p_username: username })) as unknown as ProfilePayload;
}

export interface ProfileStats {
  can_view_workouts: boolean;
  can_view_records: boolean;
  last_30_days: { workouts: number; volume_kg: number; duration_seconds: number } | null;
  muscles: { muscle: string; sets: number }[] | null;
  top_records: { exercise_id: string; exercise_name: string; translations: Json; slug: string | null; value: number; reps: number | null; achieved_at: string }[] | null;
  achievements: { slug: string; name: string; translations: Json; icon: string; tier: number; unlocked_at: string }[];
}

export async function fetchProfileStats(userId: string) {
  return unwrap(await supabase.rpc('get_profile_stats', { p_user_id: userId })) as unknown as ProfileStats;
}

export async function searchProfiles(query: string, coachesOnly = false, offset = 0) {
  return unwrap(
    await supabase.rpc('search_profiles', { p_query: query, p_coaches_only: coachesOnly, p_offset: offset, p_limit: 30 }).select(PROFILE_MINI),
  ) as unknown as MiniProfile[];
}

export async function fetchProfilesList(kind: 'most_followed' | 'new_members' | 'coaches', offset = 0) {
  return unwrap(
    await supabase.rpc('get_profiles_list', { p_kind: kind, p_offset: offset, p_limit: 20 }).select(`${PROFILE_MINI}, followers_count, bio`),
  ) as unknown as (MiniProfile & { followers_count: number; bio: string | null })[];
}

export async function fetchSuggestions(limit = 10) {
  return unwrap(await supabase.rpc('get_follow_suggestions', { p_limit: limit }).select(`${PROFILE_MINI}, followers_count, bio`)) as unknown as (MiniProfile & {
    followers_count: number;
    bio: string | null;
  })[];
}

export interface CompareResult {
  me: { bodyweight_kg: number | null };
  other: { bodyweight_kg: number | null };
  lifts: {
    exercise_id: string;
    slug: string;
    name: string;
    translations: Json;
    tracking_type: string;
    me: { max_weight: number | null; estimated_1rm: number | null; max_reps: number | null };
    other: { max_weight: number | null; estimated_1rm: number | null; max_reps: number | null };
  }[];
}

export async function compareWithUser(otherId: string) {
  return unwrap(await supabase.rpc('compare_with_user', { p_other: otherId })) as unknown as CompareResult;
}
