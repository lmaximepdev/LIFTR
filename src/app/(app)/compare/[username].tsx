import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Info } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Avatar, Card, ErrorState, LoadingView, Screen, Text } from '@/components/ui';
import { useMyProfile } from '@/features/auth/AuthProvider';
import { usePreferences } from '@/features/settings/preferences-store';
import { compareWithUser } from '@/features/social/api';
import { useProfile } from '@/features/social/hooks';
import { exerciseName } from '@/features/training/api';
import { formatWeight } from '@/features/training/calc';
import { useLanguage } from '@/features/training/hooks';
import { queryKeys } from '@/lib/query-client';
import { useTheme } from '@/theme/ThemeProvider';

/** Comparaison de records entre deux sportifs (consentement des deux côtés). */
export default function CompareScreen() {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const lang = useLanguage();
  const units = usePreferences((s) => s.units);
  const { username } = useLocalSearchParams<{ username: string }>();
  const me = useMyProfile();
  const other = useProfile(username);
  const otherId = other.data?.profile.id;
  const compare = useQuery({ queryKey: queryKeys.compare(otherId ?? 'none'), enabled: !!otherId, queryFn: () => compareWithUser(otherId!) });

  if (other.isLoading || compare.isLoading) return <LoadingView />;
  if (compare.error || !compare.data || !other.data) return <ErrorState error={compare.error ?? other.error} />;
  const { lifts, me: myBody, other: theirBody } = compare.data;

  const ratio = (value: number | null, bodyweight: number | null) => (value && bodyweight ? `${(value / bodyweight).toFixed(2)}×` : null);

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('compare.title') }} />
      <Card style={[styles.disclaimer, { backgroundColor: colors.surfaceElevated }]}>
        <Info size={18} color={colors.info} />
        <Text variant="footnote" color="textSecondary" style={styles.flex}>
          {t('compare.disclaimer')}
        </Text>
      </Card>
      <View style={styles.heads}>
        <View style={styles.head}>
          <Avatar path={me.data?.avatar_path} name={me.data?.display_name} size={48} />
          <Text variant="subheadMedium">{t('compare.you')}</Text>
        </View>
        <View style={styles.head}>
          <Avatar path={other.data.profile.avatar_path} name={other.data.profile.display_name} size={48} />
          <Text variant="subheadMedium" numberOfLines={1}>
            {other.data.profile.display_name}
          </Text>
        </View>
      </View>
      {lifts.map((lift) => {
        const isBodyweight = lift.tracking_type !== 'weight_reps';
        const mine = isBodyweight ? lift.me.max_reps : lift.me.max_weight;
        const theirs = isBodyweight ? lift.other.max_reps : lift.other.max_weight;
        const fmt = (v: number | null) => (v === null ? '–' : isBodyweight ? `${v} ${t('units.reps')}` : formatWeight(v, units));
        const max = Math.max(mine ?? 0, theirs ?? 0, 1);
        return (
          <Card key={lift.exercise_id} style={styles.lift}>
            <Text variant="title3">{exerciseName({ name: lift.name, translations: lift.translations as never }, lang)}</Text>
            {mine === null && theirs === null ? (
              <Text variant="footnote" color="textTertiary">
                {t('compare.noLift')}
              </Text>
            ) : (
              [
                { label: t('compare.you'), value: mine, e1rm: lift.me.estimated_1rm, body: myBody.bodyweight_kg },
                { label: other.data.profile.display_name, value: theirs, e1rm: lift.other.estimated_1rm, body: theirBody.bodyweight_kg },
              ].map((row) => (
                <View key={row.label} style={styles.rowBlock}>
                  <View style={styles.row}>
                    <Text variant="footnote" color="textSecondary" style={styles.flex} numberOfLines={1}>
                      {row.label}
                    </Text>
                    <Text variant="subheadMedium" tabular>
                      {fmt(row.value)}
                    </Text>
                  </View>
                  <View style={[styles.track, { backgroundColor: colors.surfaceElevated, borderRadius: radius.xs }]}>
                    <View style={[styles.fill, { width: `${((row.value ?? 0) / max) * 100}%`, backgroundColor: colors.chartSeries, borderRadius: radius.xs }]} />
                  </View>
                  <Text variant="caption" color="textTertiary">
                    {[
                      !isBodyweight && row.e1rm ? `1RM ${formatWeight(row.e1rm, units)} (${t('compare.estimated')})` : null,
                      !isBodyweight && ratio(row.value, row.body) ? `${t('compare.bodyweightRatio')} ${ratio(row.value, row.body)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              ))
            )}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 14 },
  disclaimer: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  heads: { flexDirection: 'row', justifyContent: 'space-around' },
  head: { alignItems: 'center', gap: 6, maxWidth: '45%' },
  lift: { gap: 10 },
  rowBlock: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  track: { height: 10, overflow: 'hidden' },
  fill: { height: 10 },
});
