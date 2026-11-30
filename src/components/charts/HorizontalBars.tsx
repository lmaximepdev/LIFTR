/** Barres horizontales à série unique (séries par muscle) : libellé à gauche, valeur au bout. */
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';

export function HorizontalBars({ data, formatValue }: { data: { key: string; label: string; value: number }[]; formatValue: (v: number) => string }) {
  const { colors } = useTheme();
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={styles.list} accessibilityRole="list">
      {data.map((d) => (
        <View key={d.key} style={styles.row} accessible accessibilityLabel={`${d.label} : ${formatValue(d.value)}`}>
          <Text variant="footnote" color="textSecondary" style={styles.label} numberOfLines={1}>
            {d.label}
          </Text>
          <View style={styles.track}>
            <View style={[styles.bar, { width: `${Math.max(2, (d.value / max) * 100)}%`, backgroundColor: colors.chartSeries }]} />
            <Text variant="caption" tabular style={styles.value}>
              {formatValue(d.value)}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { width: 104 },
  track: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  bar: { height: 14, borderTopRightRadius: 4, borderBottomRightRadius: 4, maxWidth: '85%' },
  value: { minWidth: 28 },
});
