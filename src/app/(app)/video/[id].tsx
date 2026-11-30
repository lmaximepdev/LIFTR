import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEvent } from 'expo';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { ChevronLeft, ChevronRight, Lock, Pause, Play, Rewind, FastForward, Send, Trash2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, TextInput, View, type LayoutChangeEvent } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, Button, Card, Chip, ErrorState, IconButton, LoadingView, Pill, Text, TextField, confirm, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { addVideoComment, deleteSubmission, deleteVideoComment, type SubmissionStatus, type VideoComment } from '@/features/coaching/api';
import { useReviewSubmission, useSubmission, useVideoComments } from '@/features/coaching/hooks';
import { formatDuration } from '@/features/training/calc';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';
import { uuid } from '@/lib/uuid';
import { mediaService } from '@/services/media/media-service';
import { useTheme } from '@/theme/ThemeProvider';
import { layout } from '@/theme/tokens';

const FRAME = 1 / 30;
const SPEEDS = [1, 0.5, 0.25];

const formatTimestamp = (ms: number) => formatDuration(ms / 1000);

export default function VideoReviewScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const submission = useSubmission(id);
  const media = submission.data?.media;
  const url = useQuery({
    queryKey: ['video-url', media?.object_path],
    enabled: !!media,
    staleTime: 50 * 60_000,
    queryFn: () => mediaService.accessUrl({ provider: media!.provider, bucket: media!.bucket, path: media!.object_path }),
  });

  if (submission.isLoading) return <LoadingView />;
  if (submission.error || !submission.data) return <ErrorState error={submission.error} onRetry={() => void submission.refetch()} />;
  const s = submission.data;
  const isCoach = s.coach_id === user?.id;

  return (
    <SafeAreaView edges={['bottom']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: s.title }} />
      {url.data ? (
        <ReviewBody submissionId={s.id} url={url.data} isCoach={isCoach} />
      ) : url.isLoading ? (
        <LoadingView />
      ) : (
        <ErrorState error={new Error(t('video.loadError'))} onRetry={() => void url.refetch()} />
      )}
    </SafeAreaView>
  );
}

function ReviewBody({ submissionId, url, isCoach }: { submissionId: string; url: string; isCoach: boolean }) {
  const headerHeight = useHeaderHeight();
  const { t, i18n } = useTranslation();
  const { colors, radius, typography } = useTheme();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const submission = useSubmission(submissionId).data!;
  const comments = useVideoComments(submissionId);
  const review = useReviewSubmission();
  const [text, setText] = useState('');
  const [atTime, setAtTime] = useState(true);
  const [summary, setSummary] = useState(submission.coach_summary ?? '');
  const [speed, setSpeed] = useState(1);
  const [barWidth, setBarWidth] = useState(1);

  const player = useVideoPlayer({ uri: url }, (p) => {
    p.timeUpdateEventInterval = 0.1;
    p.loop = false;
  });
  const { currentTime } = useEvent(player, 'timeUpdate', { currentTime: 0, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: 0 });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const duration = player.duration || (submission.media?.duration_ms ?? 0) / 1000;
  const sorted = useMemo(() => [...(comments.data ?? [])].sort((a, b) => (a.timestamp_ms ?? Infinity) - (b.timestamp_ms ?? Infinity)), [comments.data]);

  const seek = (seconds: number, pause = true) => {
    if (pause) player.pause();
    seekPlayer(player, Math.min(Math.max(0, seconds), Math.max(0, duration - 0.01)));
  };

  const send = async () => {
    if (!text.trim() || !user) return;
    try {
      await addVideoComment({ id: uuid(), submissionId, authorId: user.id, timestampMs: atTime ? Math.round(currentTime * 1000) : null, body: text });
      setText('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.videoComments(submissionId) });
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const removeComment = async (comment: VideoComment) => {
    try {
      await deleteVideoComment(comment.id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.videoComments(submissionId) });
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const decide = (status: SubmissionStatus) =>
    review.mutate(
      { id: submissionId, status, summary },
      { onSuccess: () => toast.success(t(`video.status.${status}`)), onError: (e) => toast.error(t(errorKey(e))) },
    );

  const removeVideo = async () => {
    const ok = await confirm({ title: t('video.delete'), message: t('video.deleteConfirm'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    try {
      await deleteSubmission(submissionId);
      await queryClient.invalidateQueries({ queryKey: ['submissions'] });
      router.back();
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const aspect = submission.media?.width && submission.media?.height ? submission.media.width / submission.media.height : 9 / 16;

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.videoWrap, { borderRadius: radius.lg }]}>
          <VideoView player={player} style={[styles.video, { aspectRatio: Math.max(aspect, 0.5) }]} contentFit="contain" nativeControls={false} />
        </View>

        <Pressable
          accessibilityRole="adjustable"
          accessibilityLabel={`${formatDuration(currentTime)} / ${formatDuration(duration)}`}
          onLayout={(e: LayoutChangeEvent) => setBarWidth(e.nativeEvent.layout.width)}
          onPress={(e) => seek((e.nativeEvent.locationX / barWidth) * duration)}
          style={styles.timeline}
        >
          <View style={[styles.track, { backgroundColor: colors.surfaceElevated }]}>
            <View style={[styles.progress, { width: `${duration ? (currentTime / duration) * 100 : 0}%`, backgroundColor: colors.accent }]} />
          </View>
          {sorted
            .filter((c) => c.timestamp_ms !== null && duration > 0)
            .map((c) => (
              <View key={c.id} style={[styles.marker, { left: `${Math.min(100, (c.timestamp_ms! / 1000 / duration) * 100)}%`, backgroundColor: colors.record, borderColor: colors.background }]} />
            ))}
        </Pressable>
        <View style={styles.timeRow}>
          <Text variant="caption" color="textSecondary" tabular>
            {formatDuration(currentTime)}
          </Text>
          <Text variant="caption" color="textSecondary" tabular>
            {formatDuration(duration)}
          </Text>
        </View>

        <View style={styles.controls}>
          <IconButton icon={Rewind} accessibilityLabel={t('video.back5')} onPress={() => seek(currentTime - 5, false)} />
          <IconButton icon={ChevronLeft} accessibilityLabel={t('video.frameBack')} onPress={() => seek(currentTime - FRAME)} />
          <IconButton icon={isPlaying ? Pause : Play} variant="accent" size={26} accessibilityLabel={isPlaying ? 'Pause' : 'Play'} onPress={() => (isPlaying ? player.pause() : player.play())} />
          <IconButton icon={ChevronRight} accessibilityLabel={t('video.frameForward')} onPress={() => seek(currentTime + FRAME)} />
          <IconButton icon={FastForward} accessibilityLabel={t('video.forward5')} onPress={() => seek(currentTime + 5, false)} />
        </View>
        <View style={styles.speeds} accessibilityLabel={t('video.speed')}>
          {SPEEDS.map((rate) => (
            <Chip
              key={rate}
              label={`${rate}×`}
              selected={speed === rate}
              onPress={() => {
                setSpeed(rate);
                (player as VideoPlayer).playbackRate = rate;
              }}
            />
          ))}
        </View>

        <View style={styles.meta}>
          <Pill label={t(`video.status.${submission.status}`)} tone={submission.status === 'approved' ? 'accent' : submission.status === 'needs_resubmission' ? 'danger' : 'neutral'} />
          {submission.student_note ? (
            <Card style={styles.note}>
              <Text variant="caption" color="textSecondary">
                {submission.student?.display_name}
              </Text>
              <Text variant="body">{submission.student_note}</Text>
            </Card>
          ) : null}
          {submission.coach_summary && !isCoach ? (
            <Card style={[styles.note, { borderColor: colors.accentText }]}>
              <Text variant="caption" color="accentText">
                {t('video.summary')}
              </Text>
              <Text variant="body">{submission.coach_summary}</Text>
            </Card>
          ) : null}
        </View>

        <Text variant="title3">{t('video.comments')}</Text>
        {sorted.map((comment) => (
          <Pressable
            key={comment.id}
            accessibilityRole="button"
            accessibilityLabel={`${comment.timestamp_ms !== null ? formatTimestamp(comment.timestamp_ms) : t('video.general')} ${comment.body}`}
            onPress={() => comment.timestamp_ms !== null && seek(comment.timestamp_ms / 1000)}
            style={({ pressed }) => [styles.comment, { backgroundColor: pressed ? colors.surfacePressed : colors.surface, borderRadius: radius.md }]}
          >
            <View style={[styles.stamp, { backgroundColor: comment.timestamp_ms !== null ? colors.recordMuted : colors.surfaceElevated, borderRadius: radius.xs }]}>
              <Text variant="caption" style={{ color: comment.timestamp_ms !== null ? colors.record : colors.textSecondary }} tabular>
                {comment.timestamp_ms !== null ? formatTimestamp(comment.timestamp_ms) : t('video.general')}
              </Text>
            </View>
            <View style={styles.flex}>
              <View style={styles.commentHeader}>
                <Avatar path={comment.author?.avatar_path} name={comment.author?.display_name} size={20} />
                <Text variant="caption" color="textSecondary">
                  {comment.author?.display_name}
                </Text>
              </View>
              <Text variant="body">{comment.body}</Text>
            </View>
            {comment.author_id === user?.id ? <IconButton icon={Trash2} size={16} color="textTertiary" accessibilityLabel={t('common.delete')} onPress={() => void removeComment(comment)} /> : null}
          </Pressable>
        ))}

        {isCoach ? (
          <Card style={styles.review}>
            <Text variant="title3">{t('video.review')}</Text>
            <TextField label={t('video.summary')} value={summary} onChangeText={setSummary} multiline maxLength={2000} />
            <Button title={t('video.approve')} loading={review.isPending} onPress={() => decide('approved')} />
            <Button title={t('video.requestNew')} variant="secondary" onPress={() => decide('needs_resubmission')} />
            <Button title={t('video.markReviewed')} variant="outline" onPress={() => decide('reviewed')} />
          </Card>
        ) : (
          <Button title={t('video.delete')} icon={Trash2} variant="danger" onPress={() => void removeVideo()} />
        )}

        <View style={styles.privacy}>
          <Lock size={14} color={colors.textTertiary} />
          <Text variant="footnote" color="textTertiary" style={styles.flex}>
            {t('video.privacy')} {t('video.upcoming')}
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.composer, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
        <View style={styles.composerModes}>
          <Chip label={t('video.addAt', { time: formatDuration(currentTime) })} selected={atTime} onPress={() => setAtTime(true)} />
          <Chip label={t('video.general')} selected={!atTime} onPress={() => setAtTime(false)} />
        </View>
        <View style={styles.inputRow}>
          <TextInput
            value={text}
            onChangeText={setText}
            onFocus={() => player.pause()}
            placeholder={t('video.commentPlaceholder')}
            placeholderTextColor={colors.textTertiary}
            multiline
            maxLength={2000}
            accessibilityLabel={t('video.commentPlaceholder')}
            style={[typography.body, styles.input, { color: colors.text, backgroundColor: colors.surface, borderRadius: radius.lg }]}
          />
          <IconButton icon={Send} variant="accent" accessibilityLabel={t('comments.send')} disabled={!text.trim()} onPress={() => void send()} />
        </View>
        <Text variant="caption" color="textTertiary">
          {i18n.language === 'fr' ? '' : ''}
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 12, gap: 12, paddingBottom: 24, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  videoWrap: { overflow: 'hidden', backgroundColor: '#000000', maxHeight: 460, alignItems: 'center' },
  video: { width: '100%', maxHeight: 460 },
  timeline: { height: 24, justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progress: { height: 6 },
  marker: { position: 'absolute', width: 12, height: 12, borderRadius: 6, marginLeft: -6, borderWidth: 2, top: 6 },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  controls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  speeds: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  meta: { gap: 8 },
  note: { gap: 4 },
  comment: { flexDirection: 'row', gap: 10, padding: 10, alignItems: 'flex-start' },
  stamp: { paddingHorizontal: 8, paddingVertical: 4, minWidth: 52, alignItems: 'center' },
  commentHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  review: { gap: 10 },
  privacy: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, padding: 10, gap: 8 },
  composerModes: { flexDirection: 'row', gap: 8 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { flex: 1, minHeight: 44, maxHeight: 110, paddingHorizontal: 14, paddingVertical: 10 },
});

/** expo-video règle la position par affectation (API impérative du lecteur natif). */
function seekPlayer(player: VideoPlayer, seconds: number) {
  player.currentTime = seconds;
}
