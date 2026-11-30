import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { Award, Flag, HeartPulse, Lock, Plus } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, ErrorState, LoadingView, Section, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchAchievements, fetchChallenges } from '@/features/challenges/api';
import { ChallengeCard } from '@/features/challenges/components/ChallengeCard';
import { exerciseName } from '@/features/training/api';
import { useLanguage } from '@/features/training/hooks';
import { queryKeys } from '@/lib/query-client';
import { useTheme } from '@/theme/ThemeProvider';
import { layout } from '@/theme/tokens';
import { useMountTime } from '@/hooks/useNow';

export default function ChallengesScreen() {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const lang = useLanguage();
  const { user } = useAuth();
  const challenges = useQuery({ queryKey: queryKeys.challenges, enabled: !!user, queryFn: () => fetchChallenges(user!.id) });
  const achievements = useQuery({ queryKey: ['achievements', user?.id], enabled: !!user, queryFn: () => fetchAchievements(user!.id) });

  const now = useMountTime();
  const groups = useMemo(() => {
    const all = challenges.data ?? [];
    const isJoined = (c: (typeof all)[number]) => c.my?.[0]?.status === 'joined';
    return {
      mine: all.filter((c) => isJoined(c) && Date.parse(c.ends_at) > now),
      available: all.filter((c) => !isJoined(c) && Date.parse(c.ends_at) > now),
      past: all.filter((c) => isJoined(c) && Date.parse(c.ends_at) <= now),
    };
  }, [challenges.data, now]);

  if (challenges.isLoading) return <LoadingView />;
  if (challenges.error) return <ErrorState error={challenges.error} onRetry={() => void challenges.refetch()} />;

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={challenges.isRefetching} onRefresh={() => void challenges.refetch()} tintColor={colors.textSecondary} />}
    >
      <Stack.Screen
        options={{
          title: t('challenges.title'),
          headerRight: () => <Button title={t('common.create')} icon={Plus} variant="ghost" size="sm" onPress={() => router.push('/challenges/new')} />,
        }}
      />
      <Card style={styles.health}>
        <HeartPulse size={18} color={colors.accentText} />
        <Text variant="footnote" color="textSecondary" style={styles.flex}>
          {t('challenges.healthNote')}
        </Text>
      </Card>

      {groups.mine.length === 0 && groups.available.length === 0 ? <EmptyState compact icon={Flag} title={t('challenges.none')} /> : null}
      {groups.mine.length > 0 ? (
        <Section title={t('challenges.mine')}>
          {groups.mine.map((c) => (
            <ChallengeCard key={c.id} challenge={c} />
          ))}
        </Section>
      ) : null}
      {groups.available.length > 0 ? (
        <Section title={t('challenges.available')}>
          {groups.available.map((c) => (
            <ChallengeCard key={c.id} challenge={c} />
          ))}
        </Section>
      ) : null}
      {groups.past.length > 0 ? (
        <Section title={t('challenges.ended')}>
          {groups.past.map((c) => (
            <ChallengeCard key={c.id} challenge={c} />
          ))}
        </Section>
      ) : null}

      <Section title={t('challenges.badges')}>
        <View style={styles.badges}>
          {(achievements.data ?? []).map((a) => {
            const unlocked = !!a.unlocked_at;
            const label = exerciseName({ name: a.name, translations: a.translations }, lang);
            const desc = ((a.translations as Record<string, { description?: string }> | null)?.[lang]?.description ?? a.description) as string;
            return (
              <View
                key={a.id}
                accessible
                accessibilityLabel={`${label}. ${desc}`}
                style={[
                  styles.badge,
                  { borderRadius: radius.md, backgroundColor: unlocked ? (a.tier >= 3 ? colors.recordMuted : colors.accentMuted) : colors.surface, borderColor: colors.border },
                ]}
              >
                {unlocked ? <Award size={22} color={a.tier >= 3 ? colors.record : colors.accentText} /> : <Lock size={20} color={colors.textTertiary} />}
                <Text variant="caption" align="center" color={unlocked ? 'text' : 'textTertiary'} numberOfLines={2}>
                  {label}
                </Text>
                <Text variant="caption" align="center" color="textTertiary" numberOfLines={3} style={styles.badgeDesc}>
                  {desc}
                </Text>
              </View>
            );
          })}
        </View>
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 18, paddingBottom: 40, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  health: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  flex: { flex: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badge: { width: '31%', flexGrow: 1, padding: 10, gap: 4, alignItems: 'center', borderWidth: StyleSheet.hairlineWidth },
  badgeDesc: { fontSize: 10, lineHeight: 13 },
});
