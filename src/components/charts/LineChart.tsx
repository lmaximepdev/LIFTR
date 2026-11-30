/**
 * Courbe à série unique (progression d'un exercice). Trait 2 px, aire à 10 %,
 * grille discrète, valeur finale étiquetée, point final cerclé. Toucher et
 * glisser affiche un réticule avec la valeur et la date (lecture au doigt).
 */
import { useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

import { compactNumber, niceDomain } from './scale';

export interface LinePoint {
  x: number; // timestamp (ms)
  y: number;
}

interface LineChartProps {
  points: LinePoint[];
  height?: number;
  formatValue: (value: number) => string;
  formatDate: (timestamp: number) => string;
  locale: string;
  accessibilityLabel: string;
}

const PADDING = { top: 16, right: 44, bottom: 24, left: 36 };

export function LineChart({ points, height = 200, formatValue, formatDate, locale, accessibilityLabel }: LineChartProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  const geometry = useMemo(() => {
    if (width === 0 || points.length === 0) return null;
    const domain = niceDomain(points.map((p) => p.y), { ticks: 4 });
    const xMin = points[0].x;
    const xMax = points[points.length - 1].x;
    const plotW = width - PADDING.left - PADDING.right;
    const plotH = height - PADDING.top - PADDING.bottom;
    const sx = (x: number) => PADDING.left + (xMax === xMin ? plotW / 2 : ((x - xMin) / (xMax - xMin)) * plotW);
    const sy = (y: number) => PADDING.top + plotH - ((y - domain.min) / (domain.max - domain.min)) * plotH;
    const coords = points.map((p) => ({ x: sx(p.x), y: sy(p.y) }));
    const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const baseline = PADDING.top + plotH;
    const area = `${line} L${coords[coords.length - 1].x.toFixed(1)},${baseline} L${coords[0].x.toFixed(1)},${baseline} Z`;
    return { domain, coords, line, area, sy, plotW, baseline };
  }, [points, width, height]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const pick = (locationX: number) => {
    if (!geometry) return;
    let best = 0;
    geometry.coords.forEach((c, i) => {
      if (Math.abs(c.x - locationX) < Math.abs(geometry.coords[best].x - locationX)) best = i;
    });
    setActive(best);
  };

  const last = geometry ? geometry.coords[geometry.coords.length - 1] : null;
  const activePoint = active !== null ? points[active] : null;
  const activeCoord = active !== null && geometry ? geometry.coords[active] : null;

  return (
    <View
      onLayout={onLayout}
      style={{ height }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
      onResponderMove={(e) => pick(e.nativeEvent.locationX)}
      onResponderRelease={() => setActive(null)}
      onResponderTerminate={() => setActive(null)}
    >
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
          <SvgText x={PADDING.left} y={height - 6} fontSize={11} fill={colors.textTertiary} fontFamily={fonts.regular}>
            {formatDate(points[0].x)}
          </SvgText>
          {points.length > 1 ? (
            <SvgText x={width - PADDING.right} y={height - 6} fontSize={11} fill={colors.textTertiary} textAnchor="end" fontFamily={fonts.regular}>
              {formatDate(points[points.length - 1].x)}
            </SvgText>
          ) : null}
          <Path d={geometry.area} fill={colors.chartSeriesWash} />
          <Path d={geometry.line} stroke={colors.chartSeries} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {last ? (
            <>
              <Circle cx={last.x} cy={last.y} r={6} fill={colors.surface} />
              <Circle cx={last.x} cy={last.y} r={4} fill={colors.chartSeries} />
              <SvgText x={last.x + 8} y={last.y + 4} fontSize={12} fill={colors.text} fontFamily={fonts.semibold}>
                {compactNumber(points[points.length - 1].y, locale)}
              </SvgText>
            </>
          ) : null}
          {activeCoord ? (
            <>
              <Line x1={activeCoord.x} x2={activeCoord.x} y1={PADDING.top} y2={geometry.baseline} stroke={colors.borderStrong} strokeWidth={1} />
              <Circle cx={activeCoord.x} cy={activeCoord.y} r={6} fill={colors.surface} />
              <Circle cx={activeCoord.x} cy={activeCoord.y} r={4} fill={colors.chartSeries} />
            </>
          ) : null}
        </Svg>
      ) : null}
      {activePoint && activeCoord ? (
        <View
          pointerEvents="none"
          style={[
            styles.tooltip,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
              left: Math.min(Math.max(activeCoord.x - 60, 0), Math.max(0, width - 120)),
            },
          ]}
        >
          <Text variant="subheadMedium" tabular>
            {formatValue(activePoint.y)}
          </Text>
          <Text variant="caption" color="textSecondary">
            {formatDate(activePoint.x)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tooltip: { position: 'absolute', top: 0, width: 120, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
});
