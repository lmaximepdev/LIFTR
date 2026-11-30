import { router, Stack } from 'expo-router';
import { Trophy } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, EmptyState, ErrorState, ListRow, LoadingView, Screen, Text } from '@/components/ui';
import { usePreferences } from '@/features/settings/preferences-store';
import { formatDuration, formatWeight } from '@/features/training/calc';
import { useCurrentRecords, useExerciseLibrary } from '@/features/training/hooks';
import { shortDate } from '@/lib/dates';

export default function RecordsScreen() {
  const { t, i18n } = useTranslation();
  const units = usePreferences((s) => s.units);
  const records = useCurrentRecords();
  const library = useExerciseLibrary();

  const rows = useMemo(() => {
    const byExercise = new Map<string, { max?: number; e1rm?: number; reps?: number; duration?: number; date: string }>();
    for (const r of records.data ?? []) {
      const entry = byExercise.get(r.exercise_id) ?? { date: r.achieved_at };
      if (r.record_type === 'max_weight') entry.max = Number(r.value);
      if (r.record_type === 'estimated_1rm') entry.e1rm = Number(r.value);
      if (r.record_type === 'max_reps') entry.reps = Number(r.value);
      if (r.record_type === 'max_duration') entry.duration = Number(r.value);
      if (r.achieved_at > entry.date) entry.date = r.achieved_at;
      byExercise.set(r.exercise_id, entry);
    }
    return [...byExercise.entries()]
      .map(([exerciseId, entry]) => ({ exerciseId, exercise: library.byId.get(exerciseId), ...entry }))
      .filter((row) => row.exercise)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [records.data, library.byId]);

  if (records.isLoading || library.isLoading) return <LoadingView />;
  if (records.error) return <ErrorState error={records.error} onRetry={() => void records.refetch()} />;

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('records.title') }} />
      {rows.length === 0 ? (
        <EmptyState icon={Trophy} title={t('records.empty')} />
      ) : (
        <>
          <Card padded={false}>
            {rows.map((row) => (
              <ListRow
                key={row.exerciseId}
                title={row.exercise!.name}
                subtitle={[
                  row.e1rm ? `${t('records.estimated_1rm')} ${formatWeight(row.e1rm, units)}` : null,
                  row.reps && !row.max ? `${row.reps} ${t('units.reps')}` : null,
                  shortDate(row.date, i18n.language),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                value={row.max ? formatWeight(row.max, units) : row.duration ? formatDuration(row.duration) : row.reps ? `${row.reps} ${t('units.reps')}` : undefined}
                onPress={() => router.push(`/exercise/${row.exerciseId}`)}
              />
            ))}
          </Card>
          <View style={styles.note}>
            <Text variant="footnote" color="textTertiary">
              {t('records.estimateNote')}
            </Text>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 12 },
  note: { paddingHorizontal: 4 },
});
