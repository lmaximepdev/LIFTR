import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Card, EmptyState, ErrorState, LoadingView, Screen, SegmentedControl, Text } from '@/components/ui';
import { fetchLeaderboard } from '@/features/challenges/api';
import { usePreferences } from '@/features/settings/preferences-store';
import { formatVolume } from '@/features/training/calc';
import { useTheme } from '@/theme/ThemeProvider';

/** Classement basé uniquement sur des données réelles et la confidentialité de chacun. */
export default function LeaderboardScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const units = usePreferences((s) => s.units);
  const [scope, setScope] = useState<'following' | 'global'>('following');
  const [metric, setMetric] = useState<'workouts' | 'volume'>('workouts');
  const [days, setDays] = useState<'7' | '30'>('7');
  const board = useQuery({ queryKey: ['leaderboard', scope, metric, days], queryFn: () => fetchLeaderboard(scope, metric, Number(days)) });

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('challenges.leaderboardTitle') }} />
      <SegmentedControl value={scope} onChange={setScope} options={[{ value: 'following', label: t('challenges.scopeFollowing') }, { value: 'global', label: t('challenges.scopeGlobal') }]} />
      <View style={styles.filters}>
        <SegmentedControl style={styles.flex} value={metric} onChange={setMetric} options={[{ value: 'workouts', label: t('challenges.metricWorkouts') }, { value: 'volume', label: t('challenges.metricVolume') }]} />
        <SegmentedControl style={styles.flex} value={days} onChange={setDays} options={[{ value: '7', label: t('challenges.period7') }, { value: '30', label: t('challenges.period30') }]} />
      </View>
      {board.isLoading ? (
        <LoadingView />
      ) : board.error ? (
        <ErrorState error={board.error} onRetry={() => void board.refetch()} />
      ) : (board.data ?? []).length === 0 ? (
        <EmptyState icon={Trophy} title={t('explore.noResults')} />
      ) : (
        <Card padded={false}>
          {(board.data ?? []).map((row) => (
            <Pressable
              key={row.user_id}
              accessibilityRole="link"
              accessibilityLabel={`${row.rank}. ${row.display_name}`}
              onPress={() => router.push(`/user/${row.username}`)}
              style={[styles.row, row.is_me && { backgroundColor: colors.accentMuted }]}
            >
              <Text variant="bodySemibold" style={styles.rank} tabular color={Number(row.rank) <= 3 ? 'record' : 'textSecondary'}>
                {row.rank}
              </Text>
              <Avatar path={row.avatar_path} name={row.display_name} size={36} />
              <Text variant="bodyMedium" style={styles.flex} numberOfLines={1}>
                {row.is_me ? t('challenges.you') : row.display_name}
              </Text>
              <Text variant="subheadMedium" tabular>
                {metric === 'volume' ? formatVolume(Number(row.value), units, i18n.language) : t('units.workouts', { count: Number(row.value) })}
              </Text>
            </Pressable>
          ))}
        </Card>
      )}
      <Text variant="footnote" color="textTertiary">
        {t('challenges.leaderboardNote')}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 14 },
  filters: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  rank: { width: 26, textAlign: 'center' },
});
