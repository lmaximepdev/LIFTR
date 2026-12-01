import { useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { Camera, Film, Lock } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, LoadingView, Screen, Sheet, Text, TextField, toast } from '@/components/ui';
import { MEDIA_LIMITS } from '@/constants/media';
import { useAuth } from '@/features/auth/AuthProvider';
import { submitVideo } from '@/features/coaching/api';
import { useCoachingOverview } from '@/features/coaching/hooks';
import { ExerciseList } from '@/features/training/components/ExerciseList';
import type { Exercise } from '@/features/training/types';
import { errorKey } from '@/lib/errors';
import { uuid } from '@/lib/uuid';
import { validateMedia } from '@/services/media/media-service';
import type { LocalMediaFile } from '@/services/media/types';
import { useTheme } from '@/theme/ThemeProvider';

export default function SendVideoScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const overview = useCoachingOverview();
  const { relationshipId } = useLocalSearchParams<{ relationshipId?: string }>();
  const [video, setVideo] = useState<LocalMediaFile | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [picking, setPicking] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const limits = MEDIA_LIMITS.coachVideo;

  if (overview.isLoading) return <LoadingView />;
  // Plusieurs coachs possibles : la vidéo part au coach choisi dans « Mon coach » (retour n°15).
  const relationship = overview.asStudent.find((r) => r.id === relationshipId && r.status === 'active') ?? overview.activeCoach;
  if (!relationship) {
    return (
      <Screen>
        <EmptyState title={t('coach.noCoach')} actionLabel={t('common.back')} onAction={() => router.back()} />
      </Screen>
    );
  }

  const accept = (asset: ImagePicker.ImagePickerAsset) => {
    const file: LocalMediaFile = {
      uri: asset.uri,
      kind: 'video',
      mimeType: asset.mimeType ?? 'video/mp4',
      sizeBytes: asset.fileSize,
      width: asset.width,
      height: asset.height,
      durationMs: asset.duration,
    };
    try {
      validateMedia(file, 'coach_video');
      setVideo(file);
    } catch (error) {
      toast.error(t(errorKey(error), { max: (error as { message?: string }).message }));
    }
  };

  const record = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'], videoMaxDuration: limits.maxDurationSeconds, videoQuality: ImagePicker.UIImagePickerControllerQualityType.High });
    if (!result.canceled) accept(result.assets[0]);
  };

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], videoMaxDuration: limits.maxDurationSeconds, allowsEditing: Platform.OS === 'ios' });
    if (!result.canceled) accept(result.assets[0]);
  };

  const send = async () => {
    if (!video || !user || !title.trim()) return toast.error(t('validation.required'));
    const submissionId = uuid();
    setProgress(0);
    try {
      let thumbnail: LocalMediaFile | null = null;
      if (Platform.OS !== 'web') {
        const thumb = await VideoThumbnails.getThumbnailAsync(video.uri, { time: 0, quality: 0.7 }).catch(() => null);
        if (thumb) thumbnail = { uri: thumb.uri, kind: 'image', mimeType: 'image/jpeg', width: thumb.width, height: thumb.height };
      }
      await submitVideo({
        submissionId,
        userId: user.id,
        relationshipId: relationship.id,
        video,
        thumbnail,
        title: title.trim(),
        note,
        exerciseId: exercise?.id ?? null,
        onProgress: ({ bytesSent, totalBytes }) => setProgress(Math.round((bytesSent / Math.max(1, totalBytes)) * 100)),
      });
      await queryClient.invalidateQueries({ queryKey: ['submissions'] });
      toast.success(t('video.sent'));
      router.replace(`/video/${submissionId}`);
    } catch (error) {
      setProgress(null);
      toast.error(t(errorKey(error), { max: '' }));
    }
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('video.send') }} />
      <Text variant="footnote" color="textSecondary">
        {t('video.limits', { seconds: limits.maxDurationSeconds, mb: Math.round(limits.maxBytes / 1048576) })}
      </Text>
      <View style={styles.row}>
        {Platform.OS !== 'web' ? <Button title={t('video.record')} icon={Camera} variant="secondary" onPress={() => void record()} style={styles.flex} /> : null}
        <Button title={t('video.pick')} icon={Film} variant="secondary" onPress={() => void pick()} style={styles.flex} />
      </View>
      {video ? (
        <Card style={styles.selected}>
          <Film size={22} color={colors.accentText} />
          <Text variant="subheadMedium">
            {Math.round((video.durationMs ?? 0) / 1000)} s{video.sizeBytes ? ` · ${(video.sizeBytes / 1048576).toFixed(1)} Mo` : ''}
          </Text>
        </Card>
      ) : null}
      <TextField label={t('video.titleLabel')} value={title} onChangeText={setTitle} placeholder={t('video.titlePlaceholder')} maxLength={100} />
      <TextField label={t('video.note')} value={note} onChangeText={setNote} multiline maxLength={1000} />
      <Button title={exercise ? exercise.name : t('video.exercise')} variant="outline" onPress={() => setPicking(true)} />
      <Button
        title={progress !== null ? t('video.uploading', { percent: progress }) : t('video.send')}
        size="lg"
        fullWidth
        disabled={!video || !title.trim() || progress !== null}
        loading={progress !== null && progress >= 100}
        onPress={() => void send()}
      />
      <View style={styles.privacy}>
        <Lock size={14} color={colors.textTertiary} />
        <Text variant="footnote" color="textTertiary" style={styles.flex}>
          {t('video.privacy')}
        </Text>
      </View>
      <Sheet visible={picking} onClose={() => setPicking(false)} title={t('video.exercise')}>
        <View style={styles.sheetList}>
          <ExerciseList
            onPress={(e) => {
              setExercise(e);
              setPicking(false);
            }}
          />
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 14 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  selected: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  privacy: { flexDirection: 'row', gap: 6 },
  sheetList: { height: 480 },
});
