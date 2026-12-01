import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Send, Trash2, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, ErrorState, IconButton, LoadingView, Text, confirm, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { addComment, deleteComment, type PostComment } from '@/features/social/api';
import { PostCard } from '@/features/social/components/PostCard';
import { WorkoutExerciseList } from '@/features/training/components/WorkoutExerciseList';
import { useWorkoutDetail } from '@/features/training/hooks';
import { patchPostInCaches, useComments, usePost, useReplies } from '@/features/social/hooks';
import { relativeTime } from '@/lib/dates';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';
import { uuid } from '@/lib/uuid';
import { useTheme } from '@/theme/ThemeProvider';
import { layout } from '@/theme/tokens';

export default function PostDetailScreen() {
  const headerHeight = useHeaderHeight();
  const { t } = useTranslation();
  const { colors, radius, typography } = useTheme();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const post = usePost(id);
  const comments = useComments(id);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [sending, setSending] = useState(false);
  const list = useMemo(() => comments.data?.pages.flat() ?? [], [comments.data]);

  if (post.isLoading) return <LoadingView />;
  if (post.error || !post.data) return <ErrorState error={post.error} onRetry={() => void post.refetch()} />;

  const refreshAfterChange = async (parentId: string | null, delta: number) => {
    patchPostInCaches(queryClient, id, (p) => ({ ...p, comment_count: Math.max(0, p.comment_count + delta) }));
    await queryClient.invalidateQueries({ queryKey: queryKeys.comments(id) });
    if (parentId) await queryClient.invalidateQueries({ queryKey: queryKeys.replies(parentId) });
  };

  const send = async () => {
    if (!text.trim() || !user) return;
    setSending(true);
    try {
      const parentId = replyTo ? replyTo.parent_id ?? replyTo.id : null;
      await addComment({ id: uuid(), postId: id, authorId: user.id, body: text, parentId });
      setText('');
      setReplyTo(null);
      await refreshAfterChange(parentId, 1);
    } catch (error) {
      toast.error(t(errorKey(error)));
    } finally {
      setSending(false);
    }
  };

  const remove = async (comment: PostComment) => {
    const ok = await confirm({ title: t('comments.delete'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    try {
      await deleteComment(comment.id);
      await refreshAfterChange(comment.parent_id, -(1 + comment.reply_count));
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const canDelete = (comment: PostComment) => comment.author_id === user?.id || post.data.author_id === user?.id;

  return (
    <SafeAreaView edges={['bottom']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: t('comments.title') }} />
      <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={headerHeight}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <PostCard post={post.data} detail />
          {post.data.workout_id ? <PostWorkoutDetails workoutId={post.data.workout_id} isOwner={post.data.author_id === user?.id} /> : null}
          <Text variant="title3">{t('comments.title')}</Text>
          {comments.isLoading ? <LoadingView /> : null}
          {!comments.isLoading && list.length === 0 ? (
            <Text variant="subhead" color="textSecondary">
              {t('comments.empty')}
            </Text>
          ) : null}
          {list.map((comment) => (
            <CommentThread key={comment.id} comment={comment} onReply={setReplyTo} onDelete={remove} canDelete={canDelete} />
          ))}
          {comments.hasNextPage ? (
            <Pressable onPress={() => void comments.fetchNextPage()} accessibilityRole="button">
              <Text variant="subheadMedium" color="accentText">
                {t('common.more')}
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
        <View style={[styles.composer, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
          {replyTo ? (
            <View style={styles.replying}>
              <Text variant="caption" color="textSecondary" style={styles.flex}>
                {t('comments.replyTo', { name: replyTo.author?.display_name ?? '' })}
              </Text>
              <IconButton icon={X} size={16} accessibilityLabel={t('common.cancel')} onPress={() => setReplyTo(null)} />
            </View>
          ) : null}
          <View style={styles.inputRow}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={t('comments.placeholder')}
              placeholderTextColor={colors.textTertiary}
              multiline
              maxLength={1000}
              accessibilityLabel={t('comments.placeholder')}
              style={[typography.body, styles.input, { color: colors.text, backgroundColor: colors.surface, borderRadius: radius.lg }]}
            />
            <IconButton icon={Send} variant="accent" accessibilityLabel={t('comments.send')} disabled={!text.trim() || sending} onPress={() => void send()} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Détail complet de la séance publiée (retour de test n°5) : exercices et séries. */
function PostWorkoutDetails({ workoutId, isOwner }: { workoutId: string; isOwner: boolean }) {
  const { t } = useTranslation();
  const workout = useWorkoutDetail(workoutId);
  if (workout.isLoading) return <LoadingView />;
  if (!workout.data) return null;
  return (
    <View style={styles.workoutDetails}>
      <Text variant="title3">{t('post.workoutDetails')}</Text>
      <WorkoutExerciseList workout={workout.data} showNotes={isOwner} />
    </View>
  );
}

function CommentThread({
  comment,
  onReply,
  onDelete,
  canDelete,
}: {
  comment: PostComment;
  onReply: (c: PostComment) => void;
  onDelete: (c: PostComment) => void;
  canDelete: (c: PostComment) => boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const replies = useReplies(comment.id, open);
  return (
    <View style={styles.thread}>
      <CommentItem comment={comment} onReply={onReply} onDelete={onDelete} canDelete={canDelete} />
      {comment.reply_count > 0 ? (
        <Pressable accessibilityRole="button" onPress={() => setOpen((o) => !o)} style={styles.toggleReplies}>
          <Text variant="footnote" color="accentText">
            {open ? t('comments.hideReplies') : t('comments.viewReplies', { count: comment.reply_count })}
          </Text>
        </Pressable>
      ) : null}
      {open
        ? (replies.data ?? []).map((reply) => (
            <View key={reply.id} style={styles.reply}>
              <CommentItem comment={reply} onReply={onReply} onDelete={onDelete} canDelete={canDelete} />
            </View>
          ))
        : null}
    </View>
  );
}

function CommentItem({
  comment,
  onReply,
  onDelete,
  canDelete,
}: {
  comment: PostComment;
  onReply: (c: PostComment) => void;
  onDelete: (c: PostComment) => void;
  canDelete: (c: PostComment) => boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <View style={styles.comment}>
      <Avatar path={comment.author?.avatar_path} name={comment.author?.display_name} size={32} />
      <View style={styles.flex}>
        <Text variant="subheadMedium">
          {comment.author?.display_name}{' '}
          <Text variant="footnote" color="textTertiary">
            · {relativeTime(comment.created_at, i18n.language)}
          </Text>
        </Text>
        <Text variant="body">{comment.body}</Text>
        <View style={styles.commentActions}>
          <Pressable accessibilityRole="button" onPress={() => onReply(comment)} hitSlop={layout.hitSlop}>
            <Text variant="footnote" color="textSecondary">
              {t('comments.reply')}
            </Text>
          </Pressable>
          {canDelete(comment) ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('comments.delete')} onPress={() => onDelete(comment)} hitSlop={layout.hitSlop}>
              <Trash2 size={14} color="#8A919C" />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  workoutDetails: { gap: 12 },
  flex: { flex: 1 },
  content: { padding: 12, gap: 14, paddingBottom: 24, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  thread: { gap: 6 },
  comment: { flexDirection: 'row', gap: 10 },
  commentActions: { flexDirection: 'row', gap: 16, alignItems: 'center', marginTop: 4 },
  toggleReplies: { marginLeft: 42 },
  reply: { marginLeft: 42 },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  replying: { flexDirection: 'row', alignItems: 'center' },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 14, paddingVertical: 10 },
});
