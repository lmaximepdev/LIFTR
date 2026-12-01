/**
 * Schéma des muscles sollicités (face et dos) — retour n°26 : schéma anatomique 2D précis
 * de la bibliothèque libre react-native-body-highlighter (licence MIT, voir Réglages → Licences),
 * à la place du mannequin dessiné à la main. Principal : couleur pleine ; secondaires : teinte claire.
 */
import { StyleSheet, View } from 'react-native';
import Body from 'react-native-body-highlighter';

import { Text } from '@/components/ui/Text';
import { usePreferences } from '@/features/settings/preferences-store';
import { useTheme } from '@/theme/ThemeProvider';

import { bodyPartFills } from '../muscle-map';
import type { MuscleGroup } from '../types';

const SCALE = 0.72; // 144 × 288 par silhouette

export function MuscleMap({
  primary,
  secondary,
  labels,
}: {
  primary: MuscleGroup;
  secondary: MuscleGroup[];
  labels: { front: string; back: string; primary: string; secondary: string };
}) {
  const { colors } = useTheme();
  const gender = usePreferences((s) => s.bodyFigure);
  const data = bodyPartFills(primary, secondary, { rest: colors.bodySilhouette, secondary: colors.muscleSecondary, primary: colors.musclePrimary });
  const common = { data, gender, scale: SCALE, border: colors.borderStrong } as const;
  return (
    <View style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="muscle-map">
      {/* Dessin décoratif : aucune zone n'est touchable (le défilement de la page reste fluide). */}
      <View style={styles.row} pointerEvents="none">
        <View style={styles.figure}>
          <Body {...common} side="front" />
          <Text variant="caption" color="textTertiary">
            {labels.front}
          </Text>
        </View>
        <View style={styles.figure}>
          <Body {...common} side="back" />
          <Text variant="caption" color="textTertiary">
            {labels.back}
          </Text>
        </View>
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: colors.musclePrimary }]} />
          <Text variant="caption" color="textSecondary">
            {labels.primary}
          </Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: colors.muscleSecondary }]} />
          <Text variant="caption" color="textSecondary">
            {labels.secondary}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, alignItems: 'center' },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  figure: { alignItems: 'center', gap: 4 },
  legend: { flexDirection: 'row', gap: 18 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
});
