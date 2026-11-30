import NetInfo from '@react-native-community/netinfo';
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { isRetryable } from './errors';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      retry: (failureCount, error) => failureCount < 2 && isRetryable(error),
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: false,
    },
  },
});

// Le cache sait quand l'app est en ligne et au premier plan (pas de requêtes inutiles).
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => {
    setOnline(state.isConnected !== false && state.isInternetReachable !== false);
  }),
);

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (status) => {
    focusManager.setFocused(status === 'active');
  });
}

/** Clés de cache centralisées (évite les fautes de frappe et facilite l'invalidation). */
export const queryKeys = {
  me: ['me'] as const,
  myProfile: (userId: string) => ['profile', 'me', userId] as const,
  mySettings: (userId: string) => ['settings', userId] as const,
  profile: (username: string) => ['profile', username] as const,
  profileStats: (userId: string) => ['profile-stats', userId] as const,
  exercises: ['exercises'] as const,
  exercise: (id: string) => ['exercise', id] as const,
  exerciseProgress: (id: string, userId?: string) => ['exercise-progress', id, userId ?? 'me'] as const,
  exerciseHistory: (id: string) => ['exercise-history', id] as const,
  lastPerformance: (ids: string[]) => ['last-performance', [...ids].sort().join(',')] as const,
  records: (userId: string) => ['records', userId] as const,
  workouts: (filters: unknown) => ['workouts', filters] as const,
  workout: (id: string) => ['workout', id] as const,
  stats: (weeks: number) => ['stats', weeks] as const,
  templates: ['templates'] as const,
  template: (id: string) => ['template', id] as const,
  programs: ['programs'] as const,
  program: (id: string) => ['program', id] as const,
  feed: ['feed'] as const,
  explore: (kind: string) => ['explore', kind] as const,
  userPosts: (userId: string) => ['user-posts', userId] as const,
  post: (id: string) => ['post', id] as const,
  comments: (postId: string) => ['comments', postId] as const,
  replies: (commentId: string) => ['replies', commentId] as const,
  search: (kind: string, q: string) => ['search', kind, q] as const,
  suggestions: ['suggestions'] as const,
  connections: (userId: string, kind: string) => ['connections', userId, kind] as const,
  notifications: ['notifications'] as const,
  unreadCount: ['notifications', 'unread'] as const,
  blocked: ['blocked'] as const,
  coachProfile: (userId: string) => ['coach-profile', userId] as const,
  coaching: ['coaching'] as const,
  submissions: (scope: string) => ['submissions', scope] as const,
  submission: (id: string) => ['submission', id] as const,
  videoComments: (id: string) => ['video-comments', id] as const,
  challenges: ['challenges'] as const,
  challenge: (id: string) => ['challenge', id] as const,
  leaderboard: (scope: string, metric: string, days: number) => ['leaderboard', scope, metric, days] as const,
  compare: (userId: string) => ['compare', userId] as const,
  bodyweight: ['bodyweight'] as const,
};
