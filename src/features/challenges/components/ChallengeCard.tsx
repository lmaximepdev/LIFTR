import { router } from 'expo-router';
import { CheckCircle2, Flag, Users } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, Pill, Text } from '@/components/ui';
import { formatNumber } from '@/features/training/calc';
import { useLanguage } from '@/features/training/hooks';
import { relativeTime } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { useMountTime } from '@/hooks/useNow';

import { localizedChallenge, type ChallengeRow } from '../api';

export function ChallengeCard({ challenge }: { challenge: ChallengeRow }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const lang = useLanguage();
  const now = useMountTime();
  const { title } = localizedChallenge(challenge, lang);
  const mine = challenge.my?.[0];
  const joined = mine?.status === 'joined';
  const progress = Math.min(1, Number(mine?.progress ?? 0) / Number(challenge.target_value));
  const started = Date.parse(challenge.starts_at) <= now;
  const ended = Date.parse(challenge.ends_at) <= now;

  return (
    <Card onPress={() => router.push(`/challenges/${challenge.id}`)} accessibilityLabel={title} style={styles.card}>
      <View style={styles.header}>
        <Flag size={18} color={colors.accentText} />
        <Text variant="title3" style={styles.flex} numberOfLines={2}>
          {title}
        </Text>
        {mine?.completed_at ? <Pill label={t('challenges.completed')} tone="accent" icon={CheckCircle2} /> : null}
      </View>
      <View style={styles.meta}>
        <Pill label={t(`challenges.scope.${challenge.scope}`)} />
        <View style={styles.participants}>
          <Users size={14} color={colors.textSecondary} />
          <Text variant="footnote" color="textSecondary">
            {t('challenges.participants', { count: challenge.participant_count })}
          </Text>
        </View>
        <Text variant="footnote" color="textSecondary">
          {ended
            ? t('challenges.ended')
            : started
              ? t('challenges.endsIn', { date: relativeTime(challenge.ends_at, i18n.language) })
              : t('challenges.startsOn', { date: relativeTime(challenge.starts_at, i18n.language) })}
        </Text>
      </View>
      {joined ? (
        <View style={styles.progressBlock}>
          <View style={[styles.track, { backgroundColor: colors.surfaceElevated, borderRadius: radius.xs }]}>
            <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: colors.accent, borderRadius: radius.xs }]} />
          </View>
          <Text variant="caption" color="textSecondary" tabular>
            {formatNumber(Number(mine?.progress ?? 0), i18n.language)} / {formatNumber(Number(challenge.target_value), i18n.language)} · {t(`challenges.metric.${challenge.metric}`)}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  participants: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  progressBlock: { gap: 6 },
  track: { height: 8, overflow: 'hidden' },
  fill: { height: 8 },
});
