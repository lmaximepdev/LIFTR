import { Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ColumnChart } from '@/components/charts/ColumnChart';
import { HorizontalBars } from '@/components/charts/HorizontalBars';
import { Card, EmptyState, ErrorState, LoadingView, Screen, SegmentedControl, StatTile, Text } from '@/components/ui';
import { usePreferences } from '@/features/settings/preferences-store';
import { formatDurationShort, formatNumber, formatVolume, toDisplayWeight } from '@/features/training/calc';
import { useTrainingStats } from '@/features/training/hooks';
import { shortDate } from '@/lib/dates';

export default function StatsScreen() {
  const { t, i18n } = useTranslation();
  const units = usePreferences((s) => s.units);
  const [weeks, setWeeks] = useState<'8' | '12' | '26'>('12');
  const stats = useTrainingStats(Number(weeks));

  if (stats.isLoading) return <LoadingView />;
  if (stats.error || !stats.data) return <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />;
  const data = stats.data;
  const hasData = data.totals.workouts > 0;

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('stats.title') }} />
      <Card style={styles.totals}>
        <StatTile label={t('stats.totalWorkouts')} value={String(data.totals.workouts)} />
        <StatTile label={t('stats.totalVolume')} value={formatVolume(data.totals.volume_kg, units, i18n.language)} />
        <StatTile label={t('stats.totalTime')} value={formatDurationShort(data.totals.duration_seconds)} />
      </Card>
      {!hasData ? (
        <EmptyState compact title={t('stats.noData')} />
      ) : (
        <>
          <SegmentedControl
            value={weeks}
            onChange={setWeeks}
            options={[
              { value: '8', label: `8 ${t('units.weekShort')}` },
              { value: '12', label: `12 ${t('units.weekShort')}` },
              { value: '26', label: `26 ${t('units.weekShort')}` },
            ]}
          />
          <Card style={styles.chartCard}>
            <View>
              <Text variant="title3">{t('stats.weeklyVolume')}</Text>
              <Text variant="footnote" color="textSecondary">
                {t('stats.period', { weeks })} · {units}
              </Text>
            </View>
            <ColumnChart
              data={data.weeks.map((w) => ({ key: w.week_start, label: shortDate(w.week_start, i18n.language), value: Math.round(toDisplayWeight(w.volume_kg, units) ?? 0) }))}
              locale={i18n.language}
              formatValue={(v) => `${formatNumber(v, i18n.language)} ${units}`}
              accessibilityLabel={t('stats.weeklyVolume')}
            />
          </Card>
          <Card style={styles.chartCard}>
            <View>
              <Text variant="title3">{t('stats.weeklyWorkouts')}</Text>
              <Text variant="footnote" color="textSecondary">
                {t('stats.period', { weeks })}
              </Text>
            </View>
            <ColumnChart
              data={data.weeks.map((w) => ({ key: w.week_start, label: shortDate(w.week_start, i18n.language), value: w.workouts }))}
              locale={i18n.language}
              formatValue={(v) => t('units.workouts', { count: v })}
              accessibilityLabel={t('stats.weeklyWorkouts')}
              height={150}
            />
          </Card>
          {data.muscles.length > 0 ? (
            <Card style={styles.chartCard}>
              <Text variant="title3">{t('stats.muscleSplit')}</Text>
              <HorizontalBars
                data={data.muscles.map((m) => ({ key: m.muscle, label: t(`muscles.${m.muscle}`), value: m.sets }))}
                formatValue={(v) => String(v)}
              />
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 16 },
  totals: { flexDirection: 'row', gap: 12 },
  chartCard: { gap: 12 },
});
