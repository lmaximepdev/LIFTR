import { format } from 'date-fns';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Info, Trophy } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { LineChart } from '@/components/charts/LineChart';
import { Button, Card, Chip, ChipScroller, EmptyState, ErrorState, ListRow, LoadingView, Pill, Screen, SegmentedControl, Text } from '@/components/ui';
import { usePreferences } from '@/features/settings/preferences-store';
import { formatDuration, formatNumber, formatWeight, toDisplayWeight } from '@/features/training/calc';
import { MuscleMap } from '@/features/training/components/MuscleMap';
import { useCurrentRecords, useExercise, useExerciseHistory, useExerciseProgress, useExerciseRecordHistory } from '@/features/training/hooks';
import type { RecordType } from '@/features/training/types';
import { dateLocale, shortDate } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { useMountTime } from '@/hooks/useNow';

type Tab = 'about' | 'progress' | 'history' | 'records';
type Range = '1m' | '3m' | '6m' | '1y' | 'all';
type Metric = 'e1rm' | 'max' | 'volume' | 'reps' | 'duration';

const RANGE_DAYS: Record<Range, number | null> = { '1m': 30, '3m': 90, '6m': 182, '1y': 365, all: null };

export default function ExerciseDetailScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const units = usePreferences((s) => s.units);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { exercise, isLoading, error, refetch } = useExercise(id);
  const [tab, setTab] = useState<Tab>('about');
  const [range, setRange] = useState<Range>('3m');
  const tracking = exercise?.trackingType;
  const [metric, setMetric] = useState<Metric>(tracking === 'duration' ? 'duration' : tracking === 'weight_reps' ? 'e1rm' : 'reps');
  const [showValues, setShowValues] = useState(false);

  const openedAt = useMountTime();
  const since = useMemo(() => {
    const days = RANGE_DAYS[range];
    return days ? new Date(openedAt - days * 86400000).toISOString() : null;
  }, [range, openedAt]);
  const progress = useExerciseProgress(tab === 'progress' ? id : undefined, since);
  const history = useExerciseHistory(tab === 'history' ? id : undefined);
  const currentRecords = useCurrentRecords();
  const recordHistory = useExerciseRecordHistory(tab === 'records' ? id : undefined);

  const points = useMemo(
    () =>
      (progress.data ?? [])
        .map((row) => {
          const raw =
            metric === 'e1rm' ? row.best_e1rm_kg : metric === 'max' ? row.max_weight_kg : metric === 'volume' ? row.total_volume_kg : metric === 'reps' ? row.max_reps : row.max_duration_seconds;
          if (raw === null || raw === undefined) return null;
          const value = metric === 'e1rm' || metric === 'max' || metric === 'volume' ? toDisplayWeight(Number(raw), units) ?? 0 : Number(raw);
          return { x: Date.parse(row.performed_at), y: value };
        })
        .filter((p): p is { x: number; y: number } => p !== null && p.y > 0),
    [progress.data, metric, units],
  );

  if (isLoading) return <LoadingView />;
  if (!exercise) return <ErrorState error={error} onRetry={() => void refetch()} />;

  const bests = (currentRecords.data ?? []).filter((r) => r.exercise_id === exercise.id);
  const recordValue = (type: RecordType, value: number) =>
    type === 'max_reps' ? `${value} ${t('units.reps')}` : type === 'max_duration' ? formatDuration(value) : formatWeight(value, units);

  const metricOptions: { value: Metric; label: string }[] =
    tracking === 'duration'
      ? [{ value: 'duration', label: t('workout.time') }]
      : tracking === 'weight_reps'
        ? [
            { value: 'e1rm', label: t('stats.e1rm') },
            { value: 'max', label: t('stats.maxWeight') },
            { value: 'volume', label: t('workout.volume') },
          ]
        : [
            { value: 'reps', label: t('workout.reps') },
            ...(tracking === 'weighted_bodyweight' ? [{ value: 'max' as Metric, label: t('stats.maxWeight') }] : []),
          ];
  const metricUnit = metric === 'reps' ? t('units.reps') : metric === 'duration' ? 's' : units;
  const formatPoint = (v: number) => (metric === 'duration' ? formatDuration(v) : `${formatNumber(v, i18n.language)} ${metricUnit}`);

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: '' }} />
      <View style={styles.header}>
        <Text variant="title1">{exercise.name}</Text>
        <View style={styles.pills}>
          <Pill label={t(`muscles.${exercise.primaryMuscle}`)} tone="accent" />
          <Pill label={t(`equipment.${exercise.equipment}`)} />
          {exercise.mechanics ? <Pill label={t(`mechanics.${exercise.mechanics}`)} /> : null}
          {exercise.discipline ? <Pill label={t(`disciplines.${exercise.discipline}`)} /> : null}
        </View>
      </View>

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { value: 'about', label: t('exercises.about') },
          { value: 'progress', label: t('exercises.chartsTab') },
          { value: 'history', label: t('exercises.historyTab') },
          { value: 'records', label: t('exercises.recordsTab') },
        ]}
      />

      {tab === 'about' ? (
        <View style={styles.section}>
          <Card>
            <MuscleMap primary={exercise.primaryMuscle} secondary={exercise.secondaryMuscles} labels={{ front: t('exercises.front'), back: t('exercises.back'), primary: t('exercises.primaryMuscle'), secondary: t('exercises.secondaryMuscles') }} />
            <Text variant="footnote" color="textSecondary" align="center" style={styles.musclesText}>
              {[exercise.primaryMuscle, ...exercise.secondaryMuscles].map((m) => t(`muscles.${m}`)).join(' · ')}
            </Text>
          </Card>
          {exercise.description ? <Text variant="body">{exercise.description}</Text> : null}
          {exercise.instructions.length > 0 ? (
            <View style={styles.section}>
              <Text variant="title3">{t('exercises.instructions')}</Text>
              {exercise.instructions.map((step, index) => (
                <View key={step} style={styles.step}>
                  <View style={[styles.stepNumber, { backgroundColor: colors.accentMuted }]}>
                    <Text variant="caption" color="accentText">
                      {index + 1}
                    </Text>
                  </View>
                  <Text variant="body" style={styles.flex}>
                    {step}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          <Card style={styles.safety}>
            <Info size={18} color={colors.warning} />
            <Text variant="footnote" color="textSecondary" style={styles.flex}>
              {t('exercises.safety')}
            </Text>
          </Card>
        </View>
      ) : null}

      {tab === 'progress' ? (
        <View style={styles.section}>
          <ChipScroller>
            {metricOptions.map((o) => (
              <Chip key={o.value} label={o.label} selected={metric === o.value} onPress={() => setMetric(o.value)} />
            ))}
          </ChipScroller>
          <SegmentedControl
            value={range}
            onChange={setRange}
            options={[
              { value: '1m', label: t('stats.range1m') },
              { value: '3m', label: t('stats.range3m') },
              { value: '6m', label: t('stats.range6m') },
              { value: '1y', label: t('stats.range1y') },
              { value: 'all', label: t('stats.rangeAll') },
            ]}
          />
          <Card>
            <Text variant="title3">{metricOptions.find((o) => o.value === metric)?.label}</Text>
            {progress.isLoading ? (
              <LoadingView />
            ) : points.length < 2 ? (
              <EmptyState compact title={t('stats.noData')} />
            ) : (
              <LineChart
                points={points}
                locale={i18n.language}
                formatValue={formatPoint}
                formatDate={(x) => shortDate(x, i18n.language)}
                accessibilityLabel={`${metricOptions.find((o) => o.value === metric)?.label}: ${formatPoint(points[0].y)} → ${formatPoint(points[points.length - 1].y)}`}
              />
            )}
            {metric === 'e1rm' ? (
              <Text variant="footnote" color="textTertiary">
                {t('records.estimateNote')}
              </Text>
            ) : null}
          </Card>
          {points.length > 0 ? (
            <>
              <Button title={showValues ? t('stats.hideValues') : t('stats.showValues')} variant="ghost" size="sm" onPress={() => setShowValues((v) => !v)} />
              {showValues ? (
                <Card padded={false}>
                  {[...points].reverse().map((p) => (
                    <ListRow key={p.x} title={format(new Date(p.x), 'PP', { locale: dateLocale(i18n.language) })} value={formatPoint(p.y)} />
                  ))}
                </Card>
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}

      {tab === 'history' ? (
        <View style={styles.section}>
          {history.isLoading ? <LoadingView /> : null}
          {(history.data?.pages.flat() ?? []).length === 0 && !history.isLoading ? <EmptyState compact title={t('exercises.noHistory')} /> : null}
          {(history.data?.pages.flat() ?? []).map((row) => (
            <Card key={row.id} onPress={() => router.push(`/workout/${row.workout.id}`)} accessibilityLabel={row.workout.title} style={styles.historyCard}>
              <Text variant="subheadMedium">{row.workout.title}</Text>
              <Text variant="footnote" color="textSecondary">
                {format(new Date(row.workout.started_at), 'PPP', { locale: dateLocale(i18n.language) })}
              </Text>
              {[...row.workout_sets]
                .sort((a, b) => a.position - b.position)
                .map((s) => (
                  <Text key={s.position} variant="body" tabular color={s.set_type === 'warmup' ? 'textTertiary' : 'text'}>
                    {tracking === 'duration'
                      ? formatDuration(s.duration_seconds ?? 0)
                      : s.weight_kg !== null && s.weight_kg > 0
                        ? `${formatWeight(s.weight_kg, units)} × ${s.reps ?? 0}`
                        : `${s.reps ?? 0} ${t('units.reps')}`}
                  </Text>
                ))}
            </Card>
          ))}
          {history.hasNextPage ? (
            <Button title={t('common.more')} variant="secondary" loading={history.isFetchingNextPage} onPress={() => void history.fetchNextPage()} />
          ) : null}
        </View>
      ) : null}

      {tab === 'records' ? (
        <View style={styles.section}>
          {bests.length === 0 ? <EmptyState compact icon={Trophy} title={t('records.empty')} /> : null}
          {bests.length > 0 ? (
            <Card padded={false}>
              {bests
                .sort((a, b) => a.record_type.localeCompare(b.record_type))
                .map((r) => (
                  <ListRow
                    key={r.record_type}
                    title={t(`records.${r.record_type}`)}
                    subtitle={shortDate(r.achieved_at, i18n.language)}
                    value={recordValue(r.record_type, Number(r.value))}
                    onPress={() => router.push(`/workout/${r.workout_id}`)}
                  />
                ))}
            </Card>
          ) : null}
          {bests.some((b) => b.record_type === 'estimated_1rm') ? (
            <Text variant="footnote" color="textTertiary">
              {t('records.estimateNote')}
            </Text>
          ) : null}
          {(recordHistory.data ?? []).length > 0 ? (
            <View style={styles.section}>
              <Text variant="title3">{t('records.history')}</Text>
              <Card padded={false}>
                {(recordHistory.data ?? []).map((r) => (
                  <ListRow
                    key={r.id}
                    title={t(`records.${r.record_type}`)}
                    subtitle={`${shortDate(r.achieved_at, i18n.language)} · ${t('records.previous', { value: recordValue(r.record_type, Number(r.previous_value)) })}`}
                    value={recordValue(r.record_type, Number(r.value))}
                  />
                ))}
              </Card>
            </View>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 8, gap: 16 },
  header: { gap: 8 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  section: { gap: 12 },
  musclesText: { marginTop: 8 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepNumber: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  flex: { flex: 1 },
  safety: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  historyCard: { gap: 4 },
});
