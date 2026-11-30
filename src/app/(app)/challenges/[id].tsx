import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Stack, useLocalSearchParams } from 'expo-router';
import { HeartPulse } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Avatar, Button, Card, ErrorState, LoadingView, Screen, Section, Text, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchChallenge, fetchChallengeLeaderboard, joinChallenge, leaveChallenge, localizedChallenge } from '@/features/challenges/api';
import { exerciseName } from '@/features/training/api';
import { formatNumber } from '@/features/training/calc';
import { useLanguage } from '@/features/training/hooks';
import { dateLocale } from '@/lib/dates';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';
import { useTheme } from '@/theme/ThemeProvider';
import { useMountTime } from '@/hooks/useNow';

export default function ChallengeDetailScreen() {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const lang = useLanguage();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const now = useMountTime();
  const { id } = useLocalSearchParams<{ id: string }>();
  const challenge = useQuery({ queryKey: queryKeys.challenge(id), enabled: !!user, queryFn: () => fetchChallenge(id, user!.id) });
  const board = useQuery({ queryKey: ['challenge-board', id], queryFn: () => fetchChallengeLeaderboard(id) });

  if (challenge.isLoading) return <LoadingView />;
  if (challenge.error || !challenge.data) return <ErrorState error={challenge.error} onRetry={() => void challenge.refetch()} />;
  const c = challenge.data;
  const { title, description } = localizedChallenge(c, lang);
  const mine = c.my?.[0];
  const joined = mine?.status === 'joined';
  const ended = Date.parse(c.ends_at) <= now;
  const progress = Math.min(1, Number(mine?.progress ?? 0) / Number(c.target_value));
  const fmtDate = (iso: string) => format(new Date(iso), 'PPP', { locale: dateLocale(i18n.language) });

  const refresh = () =>
    Promise.all([challenge.refetch(), board.refetch(), queryClient.invalidateQueries({ queryKey: queryKeys.challenges })]);

  const toggle = async () => {
    try {
      if (joined) await leaveChallenge(c.id);
      else await joinChallenge(c.id);
      await refresh();
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('challenges.title') }} />
      <Text variant="title1">{title}</Text>
      {description ? <Text variant="body" color="textSecondary">{description}</Text> : null}
      <Card style={styles.facts}>
        <Text variant="subhead">
          {t('challenges.target')} : {formatNumber(Number(c.target_value), i18n.language)} · {t(`challenges.metric.${c.metric}`)}
          {c.exercise ? ` · ${exerciseName(c.exercise, lang)}` : ''}
          {c.weekly_target ? ` (${c.weekly_target}/${t('units.weekShort')})` : ''}
        </Text>
        <Text variant="footnote" color="textSecondary">
          {fmtDate(c.starts_at)} → {fmtDate(c.ends_at)} · {t('challenges.participants', { count: c.participant_count })}
        </Text>
      </Card>

      {joined ? (
        <Card style={styles.facts}>
          <Text variant="subheadMedium">{t('challenges.progress')}</Text>
          <View style={[styles.track, { backgroundColor: colors.surfaceElevated, borderRadius: radius.xs }]}>
            <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: colors.accent, borderRadius: radius.xs }]} />
          </View>
          <Text variant="stat" tabular>
            {formatNumber(Number(mine?.progress ?? 0), i18n.language)} / {formatNumber(Number(c.target_value), i18n.language)}
          </Text>
          {mine?.completed_at ? <Text variant="subheadMedium" color="success">{t('challenges.completed')} 🎉</Text> : null}
        </Card>
      ) : null}

      {!ended ? <Button title={joined ? t('challenges.leave') : t('challenges.join')} variant={joined ? 'secondary' : 'primary'} size="lg" fullWidth onPress={() => void toggle()} /> : null}

      <Card style={styles.health}>
        <HeartPulse size={18} color={colors.accentText} />
        <Text variant="footnote" color="textSecondary" style={styles.flex}>
          {t('challenges.healthNote')}
        </Text>
      </Card>

      <Section title={t('challenges.leaderboard')}>
        <Card padded={false}>
          {(board.data ?? []).length === 0 ? (
            <Text variant="subhead" color="textSecondary" style={styles.empty}>
              {t('challenges.none')}
            </Text>
          ) : (
            (board.data ?? []).map((row) => (
              <View key={row.user_id} style={[styles.row, row.is_me && { backgroundColor: colors.accentMuted }]}>
                <Text variant="bodySemibold" style={styles.rank} tabular>
                  {row.rank}
                </Text>
                <Avatar path={row.avatar_path} name={row.display_name} size={32} />
                <Text variant="bodyMedium" style={styles.flex} numberOfLines={1}>
                  {row.is_me ? t('challenges.you') : row.display_name}
                </Text>
                <Text variant="subheadMedium" tabular>
                  {formatNumber(Number(row.progress), i18n.language)}
                  {row.completed_at ? ' ✓' : ''}
                </Text>
              </View>
            ))
          )}
        </Card>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 14 },
  facts: { gap: 8 },
  track: { height: 10, overflow: 'hidden' },
  fill: { height: 10 },
  health: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  flex: { flex: 1 },
  empty: { padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  rank: { width: 28, textAlign: 'center' },
});
