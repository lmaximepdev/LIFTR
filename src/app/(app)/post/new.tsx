import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { Film, ImagePlus, X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Screen, SegmentedControl, Text, TextField, toast } from '@/components/ui';
import { MEDIA_LIMITS } from '@/constants/media';
import { useAuth, useMySettings } from '@/features/auth/AuthProvider';
import { createPost, type PostType, type Visibility } from '@/features/social/api';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';
import { uuid } from '@/lib/uuid';
import { mediaService, prepareImage, validateMedia } from '@/services/media/media-service';
import type { LocalMediaFile } from '@/services/media/types';
import { useTheme } from '@/theme/ThemeProvider';

export default function NewPostScreen() {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const { user } = useAuth();
  const settings = useMySettings();
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<'text' | 'progress'>('text');
  const [visibility, setVisibility] = useState<Visibility>(settings.data?.default_post_visibility ?? 'public');
  const [images, setImages] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [video, setVideo] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const pickImages = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MEDIA_LIMITS.postMaxItems - images.length,
      quality: 1,
    });
    if (!result.canceled) {
      setVideo(null);
      setImages((prev) => [...prev, ...result.assets].slice(0, MEDIA_LIMITS.postMaxItems));
    }
  };

  const pickVideo = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      videoMaxDuration: MEDIA_LIMITS.postVideo.maxDurationSeconds,
      videoQuality: ImagePicker.UIImagePickerControllerQualityType.High,
      allowsEditing: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    try {
      validateMedia(
        { uri: asset.uri, kind: 'video', mimeType: asset.mimeType ?? 'video/mp4', sizeBytes: asset.fileSize, durationMs: asset.duration },
        'post',
      );
      setImages([]);
      setVideo(asset);
    } catch (error) {
      toast.error(t(errorKey(error), { max: (error as { message?: string }).message }));
    }
  };

  const publish = async () => {
    if (!user) return;
    if (!body.trim() && images.length === 0 && !video) {
      toast.error(t('validation.required'));
      return;
    }
    const postId = uuid();
    setProgress(0);
    try {
      const mediaIds: string[] = [];
      for (const [index, asset] of images.entries()) {
        const prepared = await prepareImage({ uri: asset.uri, kind: 'image', mimeType: asset.mimeType ?? 'image/jpeg', width: asset.width, height: asset.height }, 'post');
        const uploaded = await mediaService.uploadAndRegister(prepared, 'post', `${user.id}/${postId}/${index}.jpg`);
        mediaIds.push(uploaded.mediaId);
        setProgress(Math.round(((index + 1) / images.length) * 100));
      }
      if (video) {
        const file: LocalMediaFile = {
          uri: video.uri,
          kind: 'video',
          mimeType: video.mimeType ?? 'video/mp4',
          sizeBytes: video.fileSize,
          width: video.width,
          height: video.height,
          durationMs: video.duration,
        };
        const thumb = await VideoThumbnails.getThumbnailAsync(video.uri, { time: 0, quality: 0.7 });
        const uploaded = await mediaService.uploadAndRegister(file, 'post', `${user.id}/${postId}/video.${file.mimeType === 'video/quicktime' ? 'mov' : 'mp4'}`, {
          thumbnail: { file: { uri: thumb.uri, kind: 'image', mimeType: 'image/jpeg' }, path: `${user.id}/${postId}/thumb.jpg` },
          onProgress: ({ bytesSent, totalBytes }) => setProgress(Math.round((bytesSent / Math.max(1, totalBytes)) * 100)),
          resumeKey: postId,
        });
        mediaIds.push(uploaded.mediaId);
      }
      const type: PostType = video ? 'video' : images.length > 0 ? 'photo' : kind;
      await createPost({ id: postId, type, body, visibility, mediaIds });
      await queryClient.invalidateQueries({ queryKey: queryKeys.feed });
      toast.success(t('post.published'));
      router.back();
    } catch (error) {
      setProgress(null);
      toast.error(t(errorKey(error), { max: '' }));
    }
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('post.composerTitle'), presentation: 'modal' }} />
      {images.length === 0 && !video ? (
        <SegmentedControl
          value={kind}
          onChange={setKind}
          options={[
            { value: 'text', label: t('post.types.text') },
            { value: 'progress', label: t('post.types.progress') },
          ]}
        />
      ) : null}
      <TextField value={body} onChangeText={setBody} placeholder={t('post.composerPlaceholder')} multiline maxLength={2200} accessibilityLabel={t('post.composerTitle')} />
      <View style={styles.mediaRow}>
        {images.map((image, index) => (
          <View key={image.uri} style={[styles.thumb, { borderRadius: radius.md }]}>
            <Image source={{ uri: image.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.remove')} onPress={() => setImages((p) => p.filter((_, i) => i !== index))} style={[styles.remove, { backgroundColor: colors.overlay }]}>
              <X size={14} color="#FFFFFF" />
            </Pressable>
          </View>
        ))}
        {video ? (
          <View style={[styles.thumb, styles.videoThumb, { borderRadius: radius.md, backgroundColor: colors.surfaceElevated }]}>
            <Film size={26} color={colors.text} />
            <Text variant="caption" color="textSecondary">
              {Math.round((video.duration ?? 0) / 1000)} s
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.remove')} onPress={() => setVideo(null)} style={[styles.remove, { backgroundColor: colors.overlay }]}>
              <X size={14} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : null}
      </View>
      <View style={styles.pickers}>
        <Button title={t('post.addPhotos')} icon={ImagePlus} variant="secondary" size="sm" disabled={images.length >= MEDIA_LIMITS.postMaxItems} onPress={() => void pickImages()} />
        <Button title={t('post.addVideo')} icon={Film} variant="secondary" size="sm" onPress={() => void pickVideo()} />
      </View>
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
      <Button
        title={progress !== null ? t('post.uploading', { percent: progress }) : t('post.publish')}
        size="lg"
        fullWidth
        loading={progress !== null && progress >= 100}
        disabled={progress !== null}
        onPress={() => void publish()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 14 },
  mediaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: 84, height: 84, overflow: 'hidden' },
  videoThumb: { alignItems: 'center', justifyContent: 'center', gap: 4 },
  remove: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  pickers: { flexDirection: 'row', gap: 8 },
});
