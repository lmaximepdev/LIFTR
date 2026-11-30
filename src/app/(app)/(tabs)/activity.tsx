import { FlashList } from '@shopify/flash-list';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Award, Bell, CheckCheck, Dumbbell, Flag, GraduationCap, Heart, MessageCircle, Trophy, UserPlus, Video } from 'lucide-react-native';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, Button, Card, EmptyState, ErrorState, IconButton, LoadingView, Text, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchAchievements } from '@/features/challenges/api';
import { exerciseName } from '@/features/training/api';
import { useExerciseLibrary, useLanguage } from '@/features/training/hooks';
import { useMarkNotificationsRead, useNotifications } from '@/features/notifications/hooks';
import { notificationTarget } from '@/features/notifications/targets';
import { fetchFollowRequests, respondFollowRequest } from '@/features/social/api';
import { UserRow } from '@/features/social/components/UserRow';
import { relativeTime } from '@/lib/dates';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';
import { useTheme } from '@/theme/ThemeProvider';

const ICONS = {
  follow: UserPlus,
  follow_request: UserPlus,
  follow_accepted: UserPlus,
  like: Heart,
  comment: MessageCircle,
  comment_reply: MessageCircle,
  coach_request: GraduationCap,
  coach_invite: GraduationCap,
  coach_accepted: GraduationCap,
  program_assigned: Dumbbell,
  program_updated: Dumbbell,
  video_submitted: Video,
  video_feedback: Video,
  video_reviewed: Video,
  challenge_invite: Flag,
  challenge_started: Flag,
  challenge_completed: Flag,
  friend_record: Trophy,
  achievement_unlocked: Award,
  system: Bell,
} as const;

interface NotificationRow {
  id: string;
  type: keyof typeof ICONS;
  entity_type: string | null;
  entity_id: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
  actor: { id: string; username: string; display_name: string; avatar_path: string | null } | null;
}

export default function ActivityScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();
  const requests = useQuery({ queryKey: ['follow-requests'], enabled: !!user, queryFn: () => fetchFollowRequests(user!.id) });
  const library = useExerciseLibrary();
  const lang = useLanguage();
  const achievements = useQuery({ queryKey: ['achievements', user?.id], enabled: !!user, queryFn: () => fetchAchievements(user!.id), staleTime: 10 * 60_000 });
  const achievementNames = useMemo(
    () => new Map((achievements.data ?? []).map((a) => [a.id, exerciseName({ name: a.name, translations: a.translations }, lang)])),
    [achievements.data, lang],
  );
  const rows = useMemo(() => {
    const flat = (notifications.data?.pages.flat() ?? []) as unknown as NotificationRow[];
    // Regroupe les likes d'une même publication : une ligne « X et N autres ».
    const result: (NotificationRow & { others: number; ids: string[] })[] = [];
    const likeIndex = new Map<string, number>();
    for (const n of flat) {
      if (n.type === 'like' && n.entity_id) {
        const index = likeIndex.get(n.entity_id);
        if (index !== undefined) {
          result[index].others += 1;
          result[index].ids.push(n.id);
          if (!n.read_at) result[index].read_at = null;
          continue;
        }
        likeIndex.set(n.entity_id, result.length);
      }
      result.push({ ...n, others: 0, ids: [n.id] });
    }
    return result;
  }, [notifications.data]);
  const unread = rows.filter((r) => !r.read_at).length;

  // Mise à jour du badge quand on consulte l'onglet.
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.unreadCount });
  }, [rows.length, queryClient]);

  const text = (n: NotificationRow & { others?: number }) => {
    const d = n.data ?? {};
    const name = n.actor?.display_name ?? 'LIFTR';
    if (n.type === 'like' && n.others) return t('activity.likeGrouped', { name, count: n.others });
    const badge = achievementNames.get(n.entity_id ?? '') ?? String(d.name ?? '');
    const exercise = library.byId.get(String(d.exercise_id ?? ''))?.name ?? String(d.exercise_name ?? '');
    return t(`activity.types.${n.type}`, {
      name: n.type === 'achievement_unlocked' ? badge : name,
      badge,
      exercise,
      preview: String(d.preview ?? ''),
      program: String(d.program_name ?? ''),
      title: String(d.title ?? ''),
      count: Number(d.count ?? 1),
      message: String(d.message ?? ''),
    });
  };

  const open = (n: NotificationRow & { ids?: string[] }) => {
    if (!n.read_at) markRead.mutate(n.ids ?? [n.id]);
    const target = notificationTarget(n);
    if (target) router.push(target as never);
  };

  const respond = async (followerId: string, accept: boolean) => {
    try {
      await respondFollowRequest(followerId, accept);
      await Promise.all([requests.refetch(), notifications.refetch()]);
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text variant="title1" accessibilityRole="header">
          {t('activity.title')}
        </Text>
        {unread > 0 ? <IconButton icon={CheckCheck} accessibilityLabel={t('activity.markAllRead')} onPress={() => markRead.mutate(undefined)} /> : null}
      </View>
      {(requests.data ?? []).length > 0 ? (
        <Card padded={false} style={styles.requests}>
          <Text variant="title3" style={styles.requestsTitle}>
            {t('follow.requests')}
          </Text>
          {(requests.data ?? []).map((r) =>
            r.user ? (
              <UserRow
                key={r.user.id}
                user={r.user}
                right={
                  <View style={styles.requestActions}>
                    <Button title={t('follow.accept')} size="sm" onPress={() => void respond(r.user!.id, true)} />
                    <Button title={t('follow.decline')} size="sm" variant="secondary" onPress={() => void respond(r.user!.id, false)} />
                  </View>
                }
              />
            ) : null,
          )}
        </Card>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: colors.background }]}>
      {notifications.isLoading ? (
        <LoadingView />
      ) : notifications.error ? (
        <ErrorState error={notifications.error} onRetry={() => void notifications.refetch()} />
      ) : (
        <FlashList
          data={rows.filter((r) => r.type !== 'follow_request')}
          keyExtractor={(n) => n.id}
          ListHeaderComponent={header}
          ListEmptyComponent={<EmptyState icon={Bell} title={t('activity.empty')} />}
          onEndReached={() => notifications.hasNextPage && !notifications.isFetchingNextPage && void notifications.fetchNextPage()}
          refreshControl={<RefreshControl refreshing={notifications.isRefetching} onRefresh={() => void notifications.refetch()} tintColor={colors.textSecondary} />}
          renderItem={({ item }) => {
            const Icon = ICONS[item.type] ?? Bell;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={text(item)}
                onPress={() => open(item)}
                style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfacePressed : item.read_at ? 'transparent' : colors.surface }]}
              >
                <View>
                  {item.actor ? (
                    <Avatar path={item.actor.avatar_path} name={item.actor.display_name} size={44} />
                  ) : (
                    <View style={[styles.systemIcon, { backgroundColor: colors.surfaceElevated }]}>
                      <Icon size={20} color={colors.accentText} />
                    </View>
                  )}
                  {item.actor ? (
                    <View style={[styles.typeIcon, { backgroundColor: colors.surfaceElevated, borderColor: colors.background }]}>
                      <Icon size={12} color={item.type === 'like' ? colors.danger : colors.accentText} />
                    </View>
                  ) : null}
                </View>
                <View style={styles.flex}>
                  <Text variant="subhead" numberOfLines={3}>
                    {text(item)}
                  </Text>
                  <Text variant="caption" color="textTertiary">
                    {relativeTime(item.created_at, i18n.language)}
                  </Text>
                </View>
                {!item.read_at ? <View style={[styles.unreadDot, { backgroundColor: colors.accent }]} accessibilityLabel={t('activity.new')} /> : null}
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  requests: { paddingVertical: 6 },
  requestsTitle: { paddingHorizontal: 16, paddingVertical: 6 },
  requestActions: { flexDirection: 'row', gap: 6 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  systemIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  unreadDot: { width: 9, height: 9, borderRadius: 5 },
  typeIcon: { position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
});
