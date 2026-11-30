/**
 * Identité LIFTR : un chevron montant (la progression) au-dessus d'une barre
 * chargée (la musculation). Symbole original, lisible dès 16 px.
 */
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';

export const LOGO_MARK_PATHS = {
  chevron: 'M24 56 L50 30 L76 56',
  bar: { x: 16, y: 69, width: 68, height: 8, rx: 4 },
  plates: [
    { x: 9, y: 61, width: 10, height: 24, rx: 4 },
    { x: 81, y: 61, width: 10, height: 24, rx: 4 },
  ],
} as const;

export function LogoMark({ size = 40, color = palette.volt, barColor }: { size?: number; color?: string; barColor?: string }) {
  const bar = barColor ?? color;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityRole="image" accessibilityLabel="LIFTR">
      <Path d={LOGO_MARK_PATHS.chevron} stroke={color} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Rect {...LOGO_MARK_PATHS.bar} fill={bar} />
      {LOGO_MARK_PATHS.plates.map((p) => (
        <Rect key={p.x} {...p} fill={bar} />
      ))}
    </Svg>
  );
}

/** Logo complet : symbole dans une tuile + logotype. */
export function Logo({ size = 32, showWordmark = true }: { size?: number; showWordmark?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessible accessibilityLabel="LIFTR">
      <View style={[styles.tile, { width: size, height: size, borderRadius: size * 0.28, backgroundColor: palette.black }]}>
        <LogoMark size={size * 0.78} />
      </View>
      {showWordmark ? (
        <Text style={{ fontFamily: 'SpaceGrotesk_700Bold', fontSize: size * 0.82, lineHeight: size, letterSpacing: -0.5, color: colors.text }}>
          LIFTR
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: { alignItems: 'center', justifyContent: 'center' },
});
