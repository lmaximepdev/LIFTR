/**
 * Médias d'une publication (photos et vidéos).
 *
 * - Mise en page à dimensions EXPLICITES, calculées à partir de la largeur
 *   mesurée : rendu identique sur Android, iOS et web (pas de dépendance aux
 *   subtilités de flexWrap + aspectRatio).
 * - Une photo seule garde ses proportions réelles, lues sur l'image chargée
 *   (insensible aux métadonnées d'orientation) ; seul un format plus allongé que
 *   3:4 est légèrement recadré dans le fil.
 * - Toucher un média ouvre la visionneuse plein écran : photo entière, vidéo lue.
 */
import { Image } from 'expo-image';
import { Play } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Text } from '@/components/ui';
import type { MediaRef } from '@/services/media/types';
import { useTheme } from '@/theme/ThemeProvider';

import type { PostMediaAsset } from '../api';
import { useMediaUrls } from '../hooks';
import { MediaViewer } from './MediaViewer';

const GAP = 3;
/** Format portrait standard des appareils photo : affiché en entier. */
const MIN_RATIO = 3 / 4;
const MAX_RATIO = 1.91;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Image affichée dans le fil : la photo elle-même, ou la miniature d'une vidéo. */
export function previewRef(asset: PostMediaAsset): MediaRef | null {
  const path = asset.kind === 'video' ? asset.thumbnail_path : asset.object_path;
  return path ? { provider: asset.provider, bucket: asset.bucket, path } : null;
}

export function PostMedia({ assets }: { assets: PostMediaAsset[] }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [width, setWidth] = useState(0);
  const [naturalRatio, setNaturalRatio] = useState<number | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  // Une URL par média, dans le MÊME ordre (null si pas d'aperçu disponible).
  const previews = useMemo(() => assets.map(previewRef), [assets]);
  const refs = useMemo(() => previews.filter((r): r is MediaRef => r !== null), [previews]);
  const urls = useMediaUrls(refs);
  const urlFor = (index: number): string | null => {
    const ref = previews[index];
    if (!ref || !urls.data) return null;
    return urls.data[refs.indexOf(ref)] ?? null;
  };

  const first = assets[0];
  const storedRatio = first.width && first.height ? first.width / first.height : 4 / 3;
  const singleRatio = clamp(naturalRatio ?? storedRatio, MIN_RATIO, MAX_RATIO);
  const shown = assets.slice(0, 4);
  const hidden = assets.length - shown.length;

  const onLayout = (event: LayoutChangeEvent) => setWidth(Math.round(event.nativeEvent.layout.width));
  const half = Math.floor((width - GAP) / 2);

  // Lignes de la grille : [index, largeur, hauteur][]
  let rows: [number, number, number][][] = [];
  if (width > 0) {
    if (shown.length === 1) rows = [[[0, width, Math.round(width / singleRatio)]]];
    else if (shown.length === 2) rows = [[[0, half, half], [1, half, half]]];
    else if (shown.length === 3) rows = [[[0, width, Math.round(width / 2)]], [[1, half, half], [2, half, half]]];
    else rows = [[[0, half, half], [1, half, half]], [[2, half, half], [3, half, half]]];
  }

  return (
    <>
      <View
        testID="post-media"
        onLayout={onLayout}
        style={[
          styles.grid,
          { borderRadius: radius.md },
          // Avant la mesure : réserve une hauteur plausible (pas de saut de mise en page).
          width === 0 && { aspectRatio: shown.length === 1 ? singleRatio : 1 },
        ]}
      >
        {rows.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map(([index, w, h]) => {
              const asset = shown[index];
              const uri = urlFor(index);
              return (
                <Pressable
                  key={asset.id}
                  testID={`post-media-${index}`}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={t(asset.kind === 'video' ? 'post.playVideo' : 'post.openPhoto')}
                  onPress={() => setViewerIndex(index)}
                  style={{ width: w, height: h, backgroundColor: colors.skeleton }}
                >
                  {uri ? (
                    <Image
                      // Clé de cache stable : l'URL signée change, le fichier non.
                      source={{ uri, cacheKey: `${asset.bucket}/${previews[index]?.path}` }}
                      style={{ width: w, height: h }}
                      contentFit="cover"
                      transition={200}
                      onLoad={
                        shown.length === 1
                          ? (event) => {
                              const { width: naturalWidth, height: naturalHeight } = event.source;
                              if (naturalWidth > 0 && naturalHeight > 0) setNaturalRatio(naturalWidth / naturalHeight);
                            }
                          : undefined
                      }
                    />
                  ) : null}
                  {asset.kind === 'video' ? (
                    <View style={styles.center} pointerEvents="none">
                      <View style={[styles.play, { backgroundColor: colors.overlay }]}>
                        <Play size={22} color="#FFFFFF" fill="#FFFFFF" />
                      </View>
                    </View>
                  ) : null}
                  {index === 3 && hidden > 0 ? (
                    <View style={[styles.center, { backgroundColor: colors.overlay }]} pointerEvents="none">
                      <Text variant="title2" style={styles.more}>
                        +{hidden}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <MediaViewer assets={assets} index={viewerIndex} onClose={() => setViewerIndex(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  grid: { width: '100%', overflow: 'hidden', gap: GAP },
  row: { flexDirection: 'row', gap: GAP },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  play: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  more: { color: '#FFFFFF' },
});
