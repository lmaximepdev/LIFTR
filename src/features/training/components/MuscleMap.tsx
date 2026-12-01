/**
 * Schéma anatomique stylisé (face / dos), dessiné pour LIFTR : met en évidence
 * le muscle principal et les muscles secondaires d'un exercice.
 */
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Rect } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';

import type { MuscleGroup } from '../types';

type Shape =
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r: number };

const e = (cx: number, cy: number, rx: number, ry: number): Shape => ({ kind: 'ellipse', cx, cy, rx, ry });
const r = (x: number, y: number, w: number, h: number, rr = 4): Shape => ({ kind: 'rect', x, y, w, h, r: rr });

const FRONT: Partial<Record<MuscleGroup, Shape[]>> = {
  shoulders: [e(29, 44, 7, 6), e(71, 44, 7, 6)],
  chest: [r(36, 46, 13, 14, 5), r(51, 46, 13, 14, 5)],
  biceps: [e(24, 62, 5, 9), e(76, 62, 5, 9)],
  forearms: [e(20, 84, 4.5, 10), e(80, 84, 4.5, 10)],
  abs: [r(43, 63, 14, 34, 5)],
  quadriceps: [e(42, 128, 7, 18), e(58, 128, 7, 18)],
  adductors: [r(47.5, 112, 5, 16, 2)],
  calves: [e(42, 166, 4.5, 12), e(58, 166, 4.5, 12)],
  full_body: [r(36, 46, 28, 50, 8)],
  cardio: [r(40, 48, 20, 20, 8)],
};

const BACK: Partial<Record<MuscleGroup, Shape[]>> = {
  traps: [r(40, 34, 20, 14, 6)],
  shoulders: [e(29, 44, 7, 6), e(71, 44, 7, 6)],
  back: [r(35, 50, 13, 30, 6), r(52, 50, 13, 30, 6)],
  lower_back: [r(44, 82, 12, 14, 4)],
  triceps: [e(24, 62, 5, 9), e(76, 62, 5, 9)],
  forearms: [e(20, 84, 4.5, 10), e(80, 84, 4.5, 10)],
  glutes: [e(43, 110, 8, 9), e(57, 110, 8, 9)],
  hamstrings: [e(42, 136, 6.5, 15), e(58, 136, 6.5, 15)],
  calves: [e(42, 166, 5, 12), e(58, 166, 5, 12)],
  full_body: [r(35, 50, 30, 46, 8)],
};

function Silhouette({ color }: { color: string }) {
  return (
    <G>
      <Circle cx={50} cy={16} r={10} fill={color} />
      <Rect x={45} y={25} width={10} height={8} rx={3} fill={color} />
      <Rect x={30} y={34} width={40} height={66} rx={14} fill={color} />
      <Rect x={17} y={38} width={13} height={58} rx={6} fill={color} />
      <Rect x={70} y={38} width={13} height={58} rx={6} fill={color} />
      <Rect x={33} y={98} width={16} height={86} rx={7} fill={color} />
      <Rect x={51} y={98} width={16} height={86} rx={7} fill={color} />
    </G>
  );
}

function renderShape(shape: Shape, fill: string, key: string) {
  return shape.kind === 'ellipse' ? (
    <Ellipse key={key} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} fill={fill} />
  ) : (
    <Rect key={key} x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.r} fill={fill} />
  );
}

function Figure({ map, primary, secondary, base, primaryColor, secondaryColor }: {
  map: Partial<Record<MuscleGroup, Shape[]>>;
  primary: MuscleGroup;
  secondary: MuscleGroup[];
  base: string;
  primaryColor: string;
  secondaryColor: string;
}) {
  return (
    <Svg width={92} height={184} viewBox="0 0 100 200">
      <Silhouette color={base} />
      {secondary.flatMap((m) => (map[m] ?? []).map((s, i) => renderShape(s, secondaryColor, `s-${m}-${i}`)))}
      {(map[primary] ?? []).map((s, i) => renderShape(s, primaryColor, `p-${primary}-${i}`))}
    </Svg>
  );
}

export function MuscleMap({ primary, secondary, labels }: { primary: MuscleGroup; secondary: MuscleGroup[]; labels: { front: string; back: string } }) {
  const { colors } = useTheme();
  // Couleurs dédiées : en thème clair, la silhouette « surfaceElevated » était blanche sur une carte blanche (retour n°22).
  const props = { primary, secondary, base: colors.bodySilhouette, primaryColor: colors.chartSeries, secondaryColor: colors.muscleSecondary };
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.figure}>
        <Figure map={FRONT} {...props} />
        <Text variant="caption" color="textTertiary">
          {labels.front}
        </Text>
      </View>
      <View style={styles.figure}>
        <Figure map={BACK} {...props} />
        <Text variant="caption" color="textTertiary">
          {labels.back}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 32 },
  figure: { alignItems: 'center', gap: 4 },
});
