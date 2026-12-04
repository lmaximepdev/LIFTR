/**
 * Photos de bilan (retour n°30) : miniatures (URL signées temporaires) et visionneuse plein écran.
 * Les photos restent privées : seules la personne et son coach (si elle partage ses bilans) y ont accès.
 */
import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Card, Text } from '@/components/ui';
import type { PostMediaAsset } from '@/features/social/api';
import { MediaViewer } from '@/features/social/components/MediaViewer';
import { useMediaUrls } from '@/features/social/hooks';
import { shortDate } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';

import { CHECKIN_PHOTOS_BUCKET } from '../api';
import { dayTimestamp, type BodyCheckin, type CheckinPhoto } from '../metrics';

const toAsset = (photo: CheckinPhoto): PostMediaAsset => ({
  id: photo.id,
  provider: 'supabase',
  bucket: CHECKIN_PHOTOS_BUCKET,
  object_path: photo.object_path,
  kind: 'image',
  width: null,
  height: null,
  duration_ms: null,
  thumbnail_path: null,
});

export function CheckinPhotoStrip({ photos, onRemove, size = 76 }: { photos: CheckinPhoto[]; onRemove?: (photo: CheckinPhoto) => void; size?: number }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const assets = useMemo(() => photos.map(toAsset), [photos]);
  const refs = useMemo(() => assets.map((a) => ({ provider: a.provider, bucket: a.bucket, path: a.object_path })), [assets]);
  const urls = useMediaUrls(refs);
  const [viewer, setViewer] = useState<number | null>(null);
  if (photos.length === 0) return null;
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} testID="checkin-photos">
        {assets.map((asset, i) => (
          <View key={asset.id}>
            <Pressable accessibilityRole="imagebutton" accessibilityLabel={t('body.photoN', { n: i + 1 })} onPress={() => setViewer(i)}>
              <Image
                source={urls.data?.[i] ? { uri: urls.data[i]!, cacheKey: `${asset.bucket}/${asset.object_path}` } : null}
                style={{ width: size, height: Math.round(size * 1.33), borderRadius: radius.sm, backgroundColor: colors.surfaceElevated }}
                contentFit="cover"
              />
            </Pressable>
            {onRemove ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('body.removePhoto')}
                onPress={() => onRemove(photos[i])}
                hitSlop={8}
                style={[styles.remove, { backgroundColor: colors.overlay }]}
              >
                <X size={14} color="#FFFFFF" />
              </Pressable>
            ) : null}
          </View>
        ))}
      </ScrollView>
      <MediaViewer assets={assets} index={viewer} onClose={() => setViewer(null)} />
    </>
  );
}

/** Galerie des bilans qui ont des photos, du plus récent au plus ancien. */
export function CheckinPhotoGallery({ checkins, limit = 6 }: { checkins: BodyCheckin[]; limit?: number }) {
  const { t, i18n } = useTranslation();
  const withPhotos = useMemo(
    () => [...checkins].filter((c) => (c.photos ?? []).length > 0).sort((a, b) => b.measured_on.localeCompare(a.measured_on)).slice(0, limit),
    [checkins, limit],
  );
  if (withPhotos.length === 0) return null;
  return (
    <Card style={styles.gallery} testID="checkin-photo-gallery">
      <Text variant="title3">{t('body.photos')}</Text>
      {withPhotos.map((c) => (
        <View key={c.id} style={styles.galleryRow}>
          <Text variant="footnote" color="textSecondary">
            {shortDate(dayTimestamp(c.measured_on), i18n.language)}
          </Text>
          <CheckinPhotoStrip photos={c.photos ?? []} />
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  strip: { gap: 8 },
  remove: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  gallery: { gap: 12 },
  galleryRow: { gap: 6 },
});
