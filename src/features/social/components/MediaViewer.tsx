/**
 * Visionneuse plein écran des médias d'une publication : photo entière
 * (jamais recadrée), vidéo lue avec les contrôles natifs, balayage horizontal
 * entre les médias. Les fichiers restent privés : URL signées temporaires,
 * demandées seulement à l'ouverture.
 */
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui';
import type { MediaRef } from '@/services/media/types';

import type { PostMediaAsset } from '../api';
import { useMediaUrls } from '../hooks';

interface Props {
  assets: PostMediaAsset[];
  /** Média à afficher à l'ouverture ; null = visionneuse fermée. */
  index: number | null;
  onClose: () => void;
}

export function MediaViewer({ assets, index, onClose }: Props) {
  return (
    <Modal visible={index !== null} animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {index !== null ? <ViewerBody assets={assets} initialIndex={index} onClose={onClose} /> : null}
    </Modal>
  );
}

function ViewerBody({ assets, initialIndex, onClose }: { assets: PostMediaAsset[]; initialIndex: number; onClose: () => void }) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState(initialIndex);
  const refs = useMemo<MediaRef[]>(
    () => assets.map((a) => ({ provider: a.provider, bucket: a.bucket, path: a.object_path })),
    [assets],
  );
  const urls = useMediaUrls(refs);

  return (
    <View style={styles.root}>
      <FlatList
        data={assets}
        keyExtractor={(asset) => asset.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={initialIndex}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(event) => setCurrent(Math.round(event.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: i }) => {
          const uri = urls.data?.[i] ?? null;
          return (
            <View style={[styles.page, { width, height }]}>
              {!uri ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : item.kind === 'video' ? (
                <VideoPage uri={uri} active={i === current} width={width} height={height} />
              ) : (
                <Image
                  source={{ uri, cacheKey: `${item.bucket}/${item.object_path}` }}
                  style={{ width, height }}
                  contentFit="contain"
                  accessibilityLabel={t('post.types.photo')}
                />
              )}
            </View>
          );
        }}
      />
      <View style={[styles.topBar, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Text variant="subheadMedium" style={styles.counter}>
          {assets.length > 1 ? `${current + 1} / ${assets.length}` : ''}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} hitSlop={12} style={styles.close}>
          <X size={22} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

function VideoPage({ uri, active, width, height }: { uri: string; active: boolean; width: number; height: number }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);
  // textureView : rendu fiable dans une fenêtre modale et pendant le balayage entre médias (Android).
  return <VideoView player={player} style={{ width, height }} contentFit="contain" nativeControls surfaceType="textureView" />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  page: { alignItems: 'center', justifyContent: 'center' },
  topBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counter: { color: '#FFFFFF' },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
});
