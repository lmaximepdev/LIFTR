/**
 * Modification d'une publication par son auteur (retour de test n°9) :
 * texte / description, audience et, pour une séance, son titre.
 * Formulaire initialisé une seule fois avec la publication chargée.
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { Button, ErrorState, LoadingView, Screen, SegmentedControl, Text, TextField, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import type { FeedPost, Visibility } from '@/features/social/api';
import { useEditPost, usePost } from '@/features/social/hooks';
import { AppError, errorKey } from '@/lib/errors';

export default function EditPostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const post = usePost(id);
  if (post.isLoading) return <LoadingView />;
  if (post.error || !post.data) return <ErrorState error={post.error} onRetry={() => void post.refetch()} />;
  if (post.data.author_id !== user?.id) return <ErrorState error={new AppError('forbidden')} />;
  return <PostEditor key={post.data.id} post={post.data} />;
}

function PostEditor({ post }: { post: FeedPost }) {
  const { t } = useTranslation();
  const editPost = useEditPost();
  const [title, setTitle] = useState(post.workout?.title ?? '');
  const [body, setBody] = useState(post.body ?? '');
  const [visibility, setVisibility] = useState<Visibility>(post.visibility);
  const isWorkout = !!post.workout;
  const hasMedia = post.media.length > 0;

  const save = () => {
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (isWorkout && trimmedTitle.length === 0) return toast.error(t('post.titleRequired'));
    if (!isWorkout && !hasMedia && trimmedBody.length === 0) return toast.error(t('post.textRequired'));
    editPost.mutate(
      { post, body: trimmedBody || null, visibility, workoutTitle: isWorkout ? trimmedTitle : undefined },
      {
        onSuccess: () => {
          toast.success(t('post.updated'));
          router.back();
        },
        onError: (error) => toast.error(t(errorKey(error))),
      },
    );
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('post.edit') }} />
      {isWorkout ? <TextField label={t('post.workoutTitle')} value={title} onChangeText={setTitle} maxLength={100} /> : null}
      <TextField
        label={isWorkout ? t('post.description') : t('post.text')}
        value={body}
        onChangeText={setBody}
        placeholder={isWorkout ? t('workout.captionPlaceholder') : t('post.composerPlaceholder')}
        multiline
        maxLength={2200}
      />
      <Text variant="subheadMedium" color="textSecondary">
        {t('workout.visibility')}
      </Text>
      <SegmentedControl
        value={visibility}
        onChange={setVisibility}
        options={[
          { value: 'public', label: t('settings.visibility.public') },
          { value: 'followers', label: t('settings.visibility.followers') },
          { value: 'private', label: t('settings.visibility.private') },
        ]}
      />
      <Text variant="footnote" color="textTertiary">
        {t('post.editHint')}
      </Text>
      <Button title={t('common.save')} size="lg" fullWidth loading={editPost.isPending} onPress={save} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 16 },
});
