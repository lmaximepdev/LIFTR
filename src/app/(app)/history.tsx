import { FlashList } from '@shopify/flash-list';
import { Stack } from 'expo-router';
import { History } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, CardSkeleton, Chip, ChipScroller, EmptyState, ErrorState } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import type { HistoryFilters, WorkoutListItem } from '@/features/training/api';
import { MAIN_MUSCLES } from '@/features/training/components/ExerciseList';
import { WorkoutCard } from '@/features/training/components/WorkoutCard';
import { usePrograms, useWorkoutHistory } from '@/features/training/hooks';
import type { MuscleGroup } from '@/features/training/types';
import { usePendingWorkouts } from '@/services/sync/sync-queue';
import { useTheme } from '@/theme/ThemeProvider';
import { useMountTime } from '@/hooks/useNow';

type Period = 'all' | '30' | '90' | '365';

export default function HistoryScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { user } = useAuth();
  const [period, setPeriod] = useState<Period>('all');
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const [programId, setProgramId] = useState<string | null>(null);
  const programs = usePrograms();

  const openedAt = useMountTime();
  const filters = useMemo<HistoryFilters>(
    () => ({
      since: period === 'all' ? null : new Date(openedAt - Number(period) * 86400000).toISOString(),
      muscle,
      programId,
    }),
    [period, muscle, programId, openedAt],
  );
  const history = useWorkoutHistory(filters);
  const pending = usePendingWorkouts(user?.id);
  const hasFilters = period !== 'all' || muscle !== null || programId !== null;

  const items = useMemo(() => {
    const server = history.data?.pages.flat() ?? [];
    // Les séances pas encore synchronisées s'affichent en tête (aucune perte visible).
    const local: (WorkoutListItem & { pending?: boolean })[] = hasFilters
      ? []
      : pending
          .filter((p) => !server.some((s) => s.id === p.id))
          .map((p) => ({
            id: p.id,
            title: p.payload.title,
            started_at: p.payload.started_at,
            ended_at: p.payload.ended_at,
            duration_seconds: (Date.parse(p.payload.ended_at) - Date.parse(p.payload.started_at)) / 1000,
            total_volume_kg: p.payload.exercises.reduce(
              (sum, e) => sum + e.sets.reduce((s, set) => s + (set.set_type === 'warmup' ? 0 : (set.weight_kg ?? 0) * (set.reps ?? 0)), 0),
              0,
            ),
            total_sets: p.payload.exercises.reduce((sum, e) => sum + e.sets.length, 0),
            total_reps: 0,
            exercise_count: p.payload.exercises.length,
            muscle_groups: [],
            program_id: p.payload.program_id,
            workout_exercises: [],
            pending: true,
          }));
    return [...local, ...server];
  }, [history.data, pending, hasFilters]);

  return (
    <SafeAreaView edges={['bottom']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: t('history.title') }} />
      <View style={styles.filters}>
        <ChipScroller>
          {(['all', '30', '90', '365'] as Period[]).map((p) => (
            <Chip
              key={p}
              label={p === 'all' ? t('history.allTime') : p === '30' ? t('history.last30') : p === '90' ? t('history.last90') : t('history.lastYear')}
              selected={period === p}
              onPress={() => setPeriod(p)}
            />
          ))}
        </ChipScroller>
        <ChipScroller>
          {MAIN_MUSCLES.map((m) => (
            <Chip key={m} label={t(`muscles.${m}`)} selected={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
          ))}
        </ChipScroller>
        {(programs.data ?? []).length > 0 ? (
          <ChipScroller>
            {(programs.data ?? []).map((p) => (
              <Chip key={p.id} label={p.name} selected={programId === p.id} onPress={() => setProgramId(programId === p.id ? null : p.id)} />
            ))}
          </ChipScroller>
        ) : null}
        {hasFilters ? (
          <Button
            title={t('history.clearFilters')}
            variant="ghost"
            size="sm"
            onPress={() => {
              setPeriod('all');
              setMuscle(null);
              setProgramId(null);
            }}
          />
        ) : null}
      </View>
      {history.isLoading ? (
        <View style={styles.list}>
          <CardSkeleton />
          <CardSkeleton />
        </View>
      ) : history.error ? (
        <ErrorState error={history.error} onRetry={() => void history.refetch()} />
      ) : (
        <FlashList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          onEndReached={() => {
            if (history.hasNextPage && !history.isFetchingNextPage) void history.fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          refreshControl={<RefreshControl refreshing={history.isRefetching} onRefresh={() => void history.refetch()} tintColor={colors.textSecondary} />}
          ListEmptyComponent={<EmptyState icon={History} title={hasFilters ? t('history.emptyFiltered') : t('history.empty')} />}
          renderItem={({ item }) => <WorkoutCard workout={item} pending={'pending' in item && !!item.pending} />}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  filters: { gap: 8, paddingTop: 8, paddingBottom: 4 },
  list: { padding: 16, gap: 12 },
  separator: { height: 12 },
});
