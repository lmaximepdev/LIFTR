import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/lib/query-client';
import { mediaService } from '@/services/media/media-service';
import type { MediaRef } from '@/services/media/types';

import * as api from './api';
import type { FeedPost, PostType } from './api';

const POST_LIST_ROOTS = ['feed', 'explore', 'user-posts', 'saved', 'search'];

/** Applique une modification à une publication dans tous les caches où elle apparaît. */
export function patchPostInCaches(queryClient: QueryClient, postId: string, patch: (post: FeedPost) => FeedPost) {
  for (const root of POST_LIST_ROOTS) {
    queryClient.setQueriesData<InfiniteData<FeedPost[]>>({ queryKey: [root] }, (data) => {
      if (!data?.pages) return data;
      return { ...data, pages: data.pages.map((page) => (Array.isArray(page) ? page.map((p) => (p.id === postId ? patch(p) : p)) : page)) };
    });
  }
  queryClient.setQueryData<FeedPost>(queryKeys.post(postId), (post) => (post ? patch(post) : post));
}

export function removePostFromCaches(queryClient: QueryClient, postId: string) {
  for (const root of POST_LIST_ROOTS) {
    queryClient.setQueriesData<InfiniteData<FeedPost[]>>({ queryKey: [root] }, (data) => {
      if (!data?.pages) return data;
      return { ...data, pages: data.pages.map((page) => (Array.isArray(page) ? page.filter((p) => p.id !== postId) : page)) };
    });
  }
}

const cursorOf = (page: FeedPost[]) =>
  page.length < 20 ? undefined : { createdAt: page[page.length - 1].created_at, id: page[page.length - 1].id };

export function useHomeFeed() {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: queryKeys.feed,
    enabled: !!user,
    initialPageParam: null as api.FeedCursor | null,
    queryFn: ({ pageParam }) => api.fetchHomeFeed(pageParam),
    getNextPageParam: cursorOf,
  });
}

export function useExploreRecent(type?: PostType) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.explore('recent'), type ?? 'all'],
    initialPageParam: null as api.FeedCursor | null,
    queryFn: ({ pageParam }) => api.fetchExploreRecent(pageParam, type),
    getNextPageParam: cursorOf,
  });
}

export function useExplorePopular(type?: PostType) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.explore('popular'), type ?? 'all'],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.fetchExplorePopular(pageParam, type),
    getNextPageParam: (lastPage, pages) => (lastPage.length < 20 || pages.length >= 10 ? undefined : pages.length * 20),
  });
}

export function useUserPosts(userId: string | undefined, type?: PostType, enabled = true) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.userPosts(userId ?? 'none'), type ?? 'all'],
    enabled: !!userId && enabled,
    initialPageParam: null as api.FeedCursor | null,
    queryFn: ({ pageParam }) => api.fetchUserPosts(userId!, pageParam, type),
    getNextPageParam: cursorOf,
  });
}

export function useSavedPosts() {
  return useInfiniteQuery({
    queryKey: ['saved'],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.fetchSavedPosts(pageParam),
    getNextPageParam: (lastPage) => (lastPage.length < 20 ? undefined : lastPage[lastPage.length - 1].created_at),
  });
}

export function usePost(id: string | undefined) {
  return useQuery({ queryKey: queryKeys.post(id ?? 'none'), enabled: !!id, queryFn: () => api.fetchPost(id!) });
}

export function useToggleLike() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ post, liked }: { post: FeedPost; liked: boolean }) => api.setLike(post.id, user!.id, liked),
    onMutate: ({ post, liked }) => {
      patchPostInCaches(queryClient, post.id, (p) => ({ ...p, liked_by_me: liked, like_count: Math.max(0, p.like_count + (liked ? 1 : -1)) }));
    },
    onError: (_error, { post, liked }) => {
      patchPostInCaches(queryClient, post.id, (p) => ({ ...p, liked_by_me: !liked, like_count: Math.max(0, p.like_count + (liked ? -1 : 1)) }));
    },
  });
}

export function useToggleSave() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ post, saved }: { post: FeedPost; saved: boolean }) => api.setSaved(post.id, user!.id, saved),
    onMutate: ({ post, saved }) => patchPostInCaches(queryClient, post.id, (p) => ({ ...p, saved_by_me: saved })),
    onError: (_error, { post, saved }) => patchPostInCaches(queryClient, post.id, (p) => ({ ...p, saved_by_me: !saved })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['saved'] }),
  });
}

export function useDeletePost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.deletePost,
    onSuccess: (_data, postId) => {
      removePostFromCaches(queryClient, postId);
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}

/** URL temporaires des médias privés d'une publication (mises en cache ~50 min). */
export function useMediaUrls(refs: MediaRef[]) {
  const key = refs.map((r) => `${r.bucket}/${r.path}`).join('|');
  return useQuery({
    queryKey: ['media-urls', key],
    enabled: refs.length > 0,
    staleTime: 50 * 60_000,
    gcTime: 55 * 60_000,
    queryFn: () => mediaService.accessUrls(refs),
  });
}

export function useComments(postId: string | undefined) {
  return useInfiniteQuery({
    queryKey: queryKeys.comments(postId ?? 'none'),
    enabled: !!postId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.fetchComments(postId!, pageParam),
    getNextPageParam: (lastPage) => (lastPage.length < 30 ? undefined : lastPage[lastPage.length - 1].created_at),
  });
}

export function useReplies(commentId: string, enabled: boolean) {
  return useQuery({ queryKey: queryKeys.replies(commentId), enabled, queryFn: () => api.fetchReplies(commentId) });
}

export function useProfile(username: string | undefined) {
  return useQuery({ queryKey: queryKeys.profile(username ?? 'none'), enabled: !!username, queryFn: () => api.fetchProfile(username!) });
}

export function useProfileStats(userId: string | undefined, enabled = true) {
  return useQuery({ queryKey: queryKeys.profileStats(userId ?? 'none'), enabled: !!userId && enabled, queryFn: () => api.fetchProfileStats(userId!) });
}

export function useSuggestions(limit = 10) {
  return useQuery({ queryKey: [...queryKeys.suggestions, limit], queryFn: () => api.fetchSuggestions(limit), staleTime: 5 * 60_000 });
}

/** Abonnement / désabonnement avec mise à jour des écrans concernés. */
export function useFollowMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ targetId, follow }: { targetId: string; follow: boolean }) =>
      follow ? api.follow(user!.id, targetId) : api.unfollow(user!.id, targetId),
    onSuccess: () =>
      Promise.all(
        [['profile'], ['suggestions'], ['connections'], ['feed'], queryKeys.myProfile(user!.id)].map((key) =>
          queryClient.invalidateQueries({ queryKey: key }),
        ),
      ),
  });
}

export function useBlockMutation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ targetId, block }: { targetId: string; block: boolean }) => (block ? api.block(user!.id, targetId) : api.unblock(user!.id, targetId)),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

/**
 * Modification d'une publication par son auteur (retour de test n°9) : texte,
 * audience et, pour une séance, son titre. Le serveur n'autorise que ces champs.
 */
export function useEditPost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { post: FeedPost; body: string | null; visibility: api.Visibility; workoutTitle?: string }) => {
      const { post, body, visibility, workoutTitle } = input;
      if (body !== post.body || visibility !== post.visibility) await api.updatePost(post.id, { body, visibility });
      if (post.workout && workoutTitle !== undefined && workoutTitle !== post.workout.title) await api.renameWorkout(post.workout.id, workoutTitle);
    },
    onSuccess: (_data, { post, body, visibility, workoutTitle }) => {
      const textChanged = body !== post.body;
      patchPostInCaches(queryClient, post.id, (p) => ({
        ...p,
        body,
        visibility,
        edited_at: textChanged ? new Date().toISOString() : p.edited_at,
        workout: p.workout && workoutTitle !== undefined ? { ...p.workout, title: workoutTitle } : p.workout,
      }));
      if (post.workout) void queryClient.invalidateQueries({ queryKey: queryKeys.workout(post.workout.id) });
      void queryClient.invalidateQueries({ queryKey: ['workouts'] });
    },
  });
}
