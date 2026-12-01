import { format } from 'date-fns';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Ban, Bookmark, Ellipsis, Flag, Heart, Lock, MessageCircle, Pencil, Share2, Trash2, Trophy, Users } from 'lucide-react-native';
import { memo, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { ActionSheet, Avatar, Card, IconButton, Pill, Text, confirm, toast, triggerHaptic, type SheetAction } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { dateLocale, relativeTime } from '@/lib/dates';
import { errorKey } from '@/lib/errors';
import { useTheme } from '@/theme/ThemeProvider';

import type { FeedPost } from '../api';
import { useBlockMutation, useDeletePost, useToggleLike, useToggleSave } from '../hooks';
import { activityDay } from '../workout-summary';
import { PostMedia } from './PostMedia';
import { WorkoutSummary } from './WorkoutSummary';
import { ReportSheet } from './ReportSheet';

interface PostCardProps {
  post: FeedPost;
  /** Sur l'écran de détail, le corps n'est pas tronqué et la carte n'ouvre rien. */
  detail?: boolean;
}

export const PostCard = memo(function PostCard({ post, detail }: PostCardProps) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const { user } = useAuth();
  const toggleLike = useToggleLike();
  const toggleSave = useToggleSave();
  const deletePost = useDeletePost();
  const blockMutation = useBlockMutation();
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const isMine = post.author_id === user?.id;
  const author = post.author;

  const media = useMemo(() => [...post.media].sort((a, b) => a.position - b.position).filter((m) => m.asset), [post.media]);
  const assets = useMemo(() => media.map((m) => m.asset!), [media]);

  const open = () => router.push(`/post/${post.id}`);
  const activityDateText = (iso: string) => {
    const date = new Date(iso);
    const locale = dateLocale(i18n.language);
    const time = format(date, 'p', { locale });
    const day = activityDay(iso);
    if (day === 'today') return t('post.dateToday', { time });
    if (day === 'yesterday') return t('post.dateYesterday', { time });
    return t('post.dateFull', { date: format(date, 'PPP', { locale }), time });
  };
  const openProfile = () => author && router.push(`/user/${author.username}`);
  const newRecords = Number((post.metadata as { new_records?: number })?.new_records ?? 0);

  const share = async () => {
    const url = Linking.createURL(`/post/${post.id}`);
    await Share.share({ message: t('post.shareMessage', { name: author?.display_name ?? 'LIFTR', url }) }).catch(() => undefined);
  };

  const actions: SheetAction[] = isMine
    ? [
        { label: t('post.edit'), icon: Pencil, onPress: () => router.push(`/post/edit?id=${post.id}`) },
        {
          label: t('post.delete'),
          icon: Trash2,
          destructive: true,
          onPress: async () => {
            const ok = await confirm({ title: t('post.delete'), message: t('post.deleteConfirm'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true });
            if (!ok) return;
            deletePost.mutate(post.id, { onError: (e) => toast.error(t(errorKey(e))) });
          },
        },
      ]
    : [
        { label: t('post.report'), icon: Flag, onPress: () => setReporting(true) },
        {
          label: t('post.blockUser', { name: author?.display_name ?? '' }),
          icon: Ban,
          destructive: true,
          onPress: async () => {
            const ok = await confirm({
              title: t('post.blockUser', { name: author?.display_name ?? '' }),
              message: t('post.blockConfirm', { name: author?.display_name ?? '' }),
              confirmLabel: t('publicProfile.block'),
              cancelLabel: t('common.cancel'),
              destructive: true,
            });
            if (!ok) return;
            blockMutation.mutate({ targetId: post.author_id, block: true }, { onSuccess: () => toast.success(t('post.blocked')), onError: (e) => toast.error(t(errorKey(e))) });
          },
        },
      ];

  return (
    <Card padded={false} style={styles.card}>
      <View style={styles.header}>
        <Pressable accessibilityRole="link" accessibilityLabel={author?.display_name} onPress={openProfile} style={styles.authorRow}>
          <Avatar path={author?.avatar_path} name={author?.display_name} size={40} />
          <View style={styles.flex}>
            <View style={styles.nameRow}>
              <Text variant="bodySemibold" numberOfLines={1} style={styles.shrink}>
                {author?.display_name}
              </Text>
              {author?.is_coach ? <Pill label={t('profile.coachBadge')} tone="accent" /> : null}
            </View>
            <View style={styles.nameRow}>
              <Text variant="footnote" color="textSecondary" numberOfLines={1} style={styles.shrink}>
                {post.workout
                  ? `${activityDateText(post.workout.started_at)} · ${t('post.strengthTraining')}`
                  : `@${author?.username} · ${relativeTime(post.created_at, i18n.language)}`}
                {post.edited_at ? ` · ${t('post.edited')}` : ''}
              </Text>
              {post.visibility === 'followers' ? <Users size={12} color={colors.textTertiary} /> : null}
              {post.visibility === 'private' ? <Lock size={12} color={colors.textTertiary} /> : null}
            </View>
          </View>
        </Pressable>
        <IconButton icon={Ellipsis} accessibilityLabel={t('common.more')} onPress={() => setMenu(true)} />
      </View>

      <Pressable accessibilityRole={detail ? undefined : 'button'} onPress={detail ? undefined : open} disabled={detail} style={styles.body}>
        {post.workout ? (
          <WorkoutSummary workout={post.workout} caption={post.body} detail={detail} />
        ) : (
          <>
            <View style={styles.badges}>
              <Pill label={t(`post.types.${post.type}`)} icon={post.type === 'personal_record' ? Trophy : undefined} />
              {newRecords > 0 ? <Pill label={t('records.newRecords', { count: newRecords })} tone="record" icon={Trophy} /> : null}
            </View>
            {post.body ? (
              <Text variant="body" numberOfLines={detail ? undefined : 6}>
                {post.body}
              </Text>
            ) : null}
          </>
        )}

        {assets.length > 0 ? <PostMedia assets={assets} /> : null}
      </Pressable>

      <View style={[styles.actions, { borderTopColor: colors.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: post.liked_by_me }}
          accessibilityLabel={`${t('post.like')}, ${t('post.likes', { count: post.like_count })}`}
          onPress={() => {
            triggerHaptic('light');
            toggleLike.mutate({ post, liked: !post.liked_by_me }, { onError: (e) => toast.error(t(errorKey(e))) });
          }}
          style={styles.action}
        >
          <Heart size={22} color={post.liked_by_me ? colors.danger : colors.textSecondary} fill={post.liked_by_me ? colors.danger : 'transparent'} />
          <Text variant="subheadMedium" color="textSecondary" tabular>
            {post.like_count}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('post.comment')}, ${t('post.comments', { count: post.comment_count })}`} onPress={open} style={styles.action}>
          <MessageCircle size={22} color={colors.textSecondary} />
          <Text variant="subheadMedium" color="textSecondary" tabular>
            {post.comment_count}
          </Text>
        </Pressable>
        <View style={styles.flex} />
        <IconButton
          icon={Bookmark}
          filled={post.saved_by_me}
          color={post.saved_by_me ? 'accentText' : 'textSecondary'}
          accessibilityLabel={post.saved_by_me ? t('post.unsave') : t('post.save')}
          onPress={() => toggleSave.mutate({ post, saved: !post.saved_by_me }, { onError: (e) => toast.error(t(errorKey(e))) })}
        />
        <IconButton icon={Share2} color="textSecondary" accessibilityLabel={t('post.share')} onPress={() => void share()} />
      </View>

      <ActionSheet visible={menu} onClose={() => setMenu(false)} actions={actions} />
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} targetType="post" targetId={post.id} />
    </Card>
  );
});

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 4, paddingTop: 12 },
  authorRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  body: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12, gap: 10 },
  badges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  actions: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 2, borderTopWidth: StyleSheet.hairlineWidth },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 10, minWidth: 64 },
});
