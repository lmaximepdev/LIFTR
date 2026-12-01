import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { ImagePlus, X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Screen, SegmentedControl, StatTile, SwitchRow, Text, TextField, toast } from '@/components/ui';
import { MEDIA_LIMITS } from '@/constants/media';
import { useAuth, useMySettings } from '@/features/auth/AuthProvider';
import { usePreferences } from '@/features/settings/preferences-store';
import { useActiveWorkout } from '@/features/training/active-workout-store';
import { activeElapsedSeconds, formatDurationShort, formatVolume, workoutTotals } from '@/features/training/calc';
import { buildSaveWorkoutPayload } from '@/features/training/payload';
import { errorKey } from '@/lib/errors';
import { uuid } from '@/lib/uuid';
import { persistForUpload } from '@/services/media/local-file';
import { prepareImage } from '@/services/media/media-service';
import type { LocalMediaFile } from '@/services/media/types';
import { cancelRestEnd } from '@/services/notifications/local';
import { processSyncQueue, useSyncQueue } from '@/services/sync/sync-queue';
import { useTheme } from '@/theme/ThemeProvider';
import type { Database } from '@/types/database';
import { useNow } from '@/hooks/useNow';

type Visibility = Database['public']['Enums']['visibility'];

export default function FinishWorkoutScreen() {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const { user } = useAuth();
  const settings = useMySettings();
  const units = usePreferences((s) => s.units);
  const workout = useActiveWorkout((s) => s.workout);
  const [share, setShare] = useState(!workout?.isEdit);
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<Visibility>(settings.data?.default_post_visibility ?? 'public');
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [saving, setSaving] = useState(false);
  const now = useNow(15_000, !!workout);

  if (!workout || !user) return null;
  const totals = workoutTotals(workout);
  // Durée hors pauses (retour n°24).
  const duration = activeElapsedSeconds(workout, now);

  const pickPhotos = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MEDIA_LIMITS.postMaxItems - photos.length,
      quality: 1,
    });
    if (!result.canceled) setPhotos((p) => [...p, ...result.assets].slice(0, MEDIA_LIMITS.postMaxItems));
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = buildSaveWorkoutPayload(workout, t('workout.defaultTitle'));
      let media: LocalMediaFile[] = [];
      const postId = uuid();
      if (share && !workout.isEdit) {
        media = await Promise.all(
          photos.map(async (asset, index) => {
            const prepared = await prepareImage(
              { uri: asset.uri, kind: 'image', mimeType: asset.mimeType ?? 'image/jpeg', width: asset.width, height: asset.height },
              'post',
            );
            return { ...prepared, uri: persistForUpload(prepared.uri, `${postId}-${index}.jpg`) };
          }),
        );
      }
      useSyncQueue.getState().enqueue({
        id: workout.id,
        userId: user.id,
        payload,
        share: share && !workout.isEdit ? { postId, body: caption.trim() || null, visibility, media } : null,
      });
      useActiveWorkout.getState().clearAfterFinish();
      void cancelRestEnd();

      // Premier essai immédiat (les échecs restent dans la file et seront rejoués).
      await Promise.race([processSyncQueue(), new Promise((resolve) => setTimeout(resolve, 12_000))]);
      const result = useSyncQueue.getState().results[workout.id];
      if (result) {
        router.replace(`/workout/${workout.id}?celebrate=1`);
      } else {
        toast.info(t('workout.savedOffline'));
        router.replace('/training');
      }
    } catch (error) {
      setSaving(false);
      toast.error(t(errorKey(error)));
    }
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Text variant="title1">{t('workout.congrats')}</Text>
      <Card style={styles.summary}>
        <StatTile label={t('workout.duration')} value={formatDurationShort(duration)} />
        <StatTile label={t('workout.volume')} value={formatVolume(totals.volumeKg, units, i18n.language)} />
        <StatTile label={t('workout.sets')} value={String(totals.completedSets)} />
      </Card>

      <TextField
        label={t('workout.defaultTitle')}
        value={workout.title}
        onChangeText={(v) => useActiveWorkout.getState().setTitle(v)}
        maxLength={100}
      />
      <TextField
        label={t('workout.notes')}
        value={workout.notes}
        onChangeText={(v) => useActiveWorkout.getState().setNotes(v)}
        placeholder={t('workout.notesPlaceholder')}
        multiline
        maxLength={2000}
      />

      {!workout.isEdit ? (
        <Card padded={false}>
          <SwitchRow title={t('workout.shareToFeed')} subtitle={t('workout.shareHint')} value={share} onValueChange={setShare} />
          {share ? (
            <View style={styles.shareBody}>
              <TextField
                label={t('workout.caption')}
                value={caption}
                onChangeText={setCaption}
                placeholder={t('workout.captionPlaceholder')}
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
              <View style={styles.photos}>
                {photos.map((photo, index) => (
                  <View key={photo.uri} style={[styles.photo, { borderRadius: radius.md }]}>
                    <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('common.remove')}
                      onPress={() => setPhotos((p) => p.filter((_, i) => i !== index))}
                      style={[styles.removePhoto, { backgroundColor: colors.overlay }]}
                    >
                      <X size={14} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ))}
                {photos.length < MEDIA_LIMITS.postMaxItems ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('common.add')}
                    onPress={() => void pickPhotos()}
                    style={[styles.photo, styles.addPhoto, { borderRadius: radius.md, borderColor: colors.borderStrong }]}
                  >
                    <ImagePlus size={24} color={colors.textSecondary} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}
        </Card>
      ) : null}

      <Button title={t('workout.saveWorkout')} size="lg" fullWidth loading={saving} onPress={() => void save()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 16, gap: 16 },
  summary: { flexDirection: 'row', gap: 12 },
  shareBody: { padding: 16, paddingTop: 0, gap: 12 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { width: 76, height: 76, overflow: 'hidden' },
  addPhoto: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed' },
  removePhoto: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
