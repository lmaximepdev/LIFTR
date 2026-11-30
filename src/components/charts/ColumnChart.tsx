/**
 * Colonnes à série unique (volume hebdomadaire…). Colonnes ≤ 24 px, sommet
 * arrondi 4 px, base carrée, espace de 2 px ; valeur affichée sur la plus
 * haute et la plus récente seulement ; toucher une colonne affiche sa valeur.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

import { compactNumber, niceDomain } from './scale';

export interface Column {
  key: string;
  label: string;
  value: number;
}

interface ColumnChartProps {
  data: Column[];
  height?: number;
  formatValue: (value: number) => string;
  locale: string;
  accessibilityLabel: string;
}

const PADDING = { top: 20, right: 8, bottom: 22, left: 36 };

function columnPath(x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h);
  return `M${x},${y + h} L${x},${y + radius} Q${x},${y} ${x + radius},${y} L${x + w - radius},${y} Q${x + w},${y} ${x + w},${y + radius} L${x + w},${y + h} Z`;
}

export function ColumnChart({ data, height = 180, formatValue, locale, accessibilityLabel }: ColumnChartProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  const geometry = useMemo(() => {
    if (width === 0 || data.length === 0) return null;
    const domain = niceDomain(data.map((d) => d.value), { zeroBased: true, ticks: 3 });
    const plotW = width - PADDING.left - PADDING.right;
    const plotH = height - PADDING.top - PADDING.bottom;
    const slot = plotW / data.length;
    const barW = Math.min(24, Math.max(4, slot - 2));
    const sy = (v: number) => PADDING.top + plotH - (v / domain.max) * plotH;
    const bars = data.map((d, i) => {
      const x = PADDING.left + i * slot + (slot - barW) / 2;
      const y = sy(d.value);
      return { x, y, w: barW, h: PADDING.top + plotH - y, cx: x + barW / 2 };
    });
    const maxIndex = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
    return { domain, bars, sy, slot, maxIndex, baseline: PADDING.top + plotH };
  }, [data, width, height]);

  const labelEvery = Math.max(1, Math.ceil(data.length / 6));
  const labeled = new Set<number>(geometry ? [geometry.maxIndex, data.length - 1] : []);

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ height }} accessibilityLabel={accessibilityLabel} accessibilityRole="image">
      {geometry ? (
        <Svg width={width} height={height}>
          {geometry.domain.ticks.map((tick) => (
            <Line key={`g${tick}`} x1={PADDING.left} x2={width - PADDING.right} y1={geometry.sy(tick)} y2={geometry.sy(tick)} stroke={colors.chartGrid} strokeWidth={1} />
          ))}
          {geometry.domain.ticks.map((tick) => (
            <SvgText key={`t${tick}`} x={PADDING.left - 6} y={geometry.sy(tick) + 4} fontSize={11} fill={colors.textTertiary} textAnchor="end" fontFamily={fonts.regular}>
              {compactNumber(tick, locale)}
            </SvgText>
          ))}
          {geometry.bars.map((b, i) =>
            data[i].value > 0 ? (
              <Path key={data[i].key} d={columnPath(b.x, b.y, b.w, b.h, 4)} fill={colors.chartSeries} opacity={active === null || active === i ? 1 : 0.45} />
            ) : null,
          )}
          {geometry.bars.map((b, i) =>
            labeled.has(i) && data[i].value > 0 ? (
              <SvgText key={`v${data[i].key}`} x={b.cx} y={b.y - 5} fontSize={11} fill={colors.text} textAnchor="middle" fontFamily={fonts.semibold}>
                {compactNumber(data[i].value, locale)}
              </SvgText>
            ) : null,
          )}
          {data.map((d, i) =>
            i % labelEvery === 0 || i === data.length - 1 ? (
              <SvgText key={`x${d.key}`} x={geometry.bars[i].cx} y={height - 6} fontSize={10} fill={colors.textTertiary} textAnchor="middle" fontFamily={fonts.regular}>
                {d.label}
              </SvgText>
            ) : null,
          )}
        </Svg>
      ) : null}
      {geometry ? (
        <View style={StyleSheet.absoluteFill}>
          {data.map((d, i) => (
            <Pressable
              key={d.key}
              accessibilityRole="button"
              accessibilityLabel={`${d.label} : ${formatValue(d.value)}`}
              onPressIn={() => setActive(i)}
              onPressOut={() => setActive(null)}
              style={{ position: 'absolute', left: PADDING.left + i * geometry.slot, width: geometry.slot, top: 0, bottom: 0 }}
            />
          ))}
        </View>
      ) : null}
      {active !== null && geometry ? (
        <View
          pointerEvents="none"
          style={[
            styles.tooltip,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
              left: Math.min(Math.max(geometry.bars[active].cx - 60, 0), Math.max(0, width - 120)),
            },
          ]}
        >
          <Text variant="subheadMedium" tabular>
            {formatValue(data[active].value)}
          </Text>
          <Text variant="caption" color="textSecondary">
            {data[active].label}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tooltip: { position: 'absolute', top: -4, width: 120, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
});
