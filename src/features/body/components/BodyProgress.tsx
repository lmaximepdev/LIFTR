/**
 * Courbes d'évolution des bilans (retour n°16) : une tuile par mesure suivie (dernière valeur
 * et évolution depuis le début) ; toucher une tuile affiche sa courbe.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { LineChart } from '@/components/charts/LineChart';
import { Card, Text } from '@/components/ui';
import { usePreferences } from '@/features/settings/preferences-store';
import { formatNumber, toDisplayWeight } from '@/features/training/calc';
import { shortDate } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';

import { BODY_METRICS, metricSeries, metricSummary, trackedMetrics, type BodyCheckin, type BodyMetricKey } from '../metrics';

export function useMetricFormatter() {
  const { i18n } = useTranslation();
  const units = usePreferences((s) => s.units);
  const unitOf = (key: BodyMetricKey) => (key === 'bodyweight_kg' ? units : BODY_METRICS.find((m) => m.key === key)!.unit);
  const display = (key: BodyMetricKey, value: number) => (key === 'bodyweight_kg' ? (toDisplayWeight(value, units) ?? value) : value);
  const format = (key: BodyMetricKey, value: number, signed = false) => {
    const shown = display(key, value);
    const text = formatNumber(Math.abs(shown), i18n.language, { maximumFractionDigits: 1 });
    const sign = signed ? (shown > 0 ? '+' : shown < 0 ? '−' : '±') : shown < 0 ? '−' : '';
    const unit = unitOf(key);
    return `${sign}${text}${unit === '%' ? ' %' : ` ${unit}`}`;
  };
  return { format, unitOf, display };
}

/** Résumé d'un bilan sur une ligne (4 premières mesures renseignées). */
export function checkinSummary(
  checkin: BodyCheckin,
  format: (key: BodyMetricKey, value: number) => string,
  t: TFunction,
): string {
  return BODY_METRICS.filter((m) => checkin[m.key] !== null)
    .slice(0, 4)
    .map((m) => `${t(`body.metricsShort.${m.key}`)} ${format(m.key, Number(checkin[m.key]))}`)
    .join(' · ');
}

export function BodyProgress({ checkins }: { checkins: BodyCheckin[] }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const { format, display } = useMetricFormatter();
  const tracked = trackedMetrics(checkins);
  const [selected, setSelected] = useState<BodyMetricKey | null>(null);
  const current = selected && tracked.includes(selected) ? selected : tracked[0];
  if (!current) return null;
  const points = metricSeries(checkins, current).map((p) => ({ x: p.x, y: display(current, p.y) }));
  const label = t(`body.metrics.${current}`);

  return (
    <View style={styles.wrap}>
      <Card style={styles.chartCard}>
        <Text variant="title3">{label}</Text>
        {points.length >= 2 ? (
          <LineChart
            points={points}
            locale={i18n.language}
            formatValue={(v) => formatNumber(v, i18n.language, { maximumFractionDigits: 1 })}
            formatDate={(x) => shortDate(x, i18n.language)}
            accessibilityLabel={`${label} : ${formatNumber(points[0].y, i18n.language)} → ${formatNumber(points[points.length - 1].y, i18n.language)}`}
          />
        ) : (
          <Text variant="subhead" color="textSecondary">
            {t('body.oneEntry')}
          </Text>
        )}
      </Card>
      <View style={styles.grid} testID="body-metrics">
        {tracked.map((key) => {
          const summary = metricSummary(metricSeries(checkins, key))!;
          const active = key === current;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${t(`body.metrics.${key}`)} ${format(key, summary.latest)}`}
              onPress={() => setSelected(key)}
              style={[styles.tile, { borderRadius: radius.md, backgroundColor: colors.surface, borderColor: active ? colors.accentText : colors.border }]}
            >
              <Text variant="caption" color="textSecondary" numberOfLines={1}>
                {t(`body.metrics.${key}`)}
              </Text>
              <Text variant="bodySemibold" tabular>
                {format(key, summary.latest)}
              </Text>
              {summary.count > 1 ? (
                <Text variant="caption" color="textTertiary" tabular numberOfLines={1}>
                  {format(key, summary.sinceStart, true)} {t('body.sinceStart')}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  chartCard: { gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexBasis: '31%', flexGrow: 1, padding: 10, gap: 2, borderWidth: 1.5 },
});
