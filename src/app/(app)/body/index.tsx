/** Bilans : courbes d'évolution et historique (les miens, ou ceux d'un élève qui les partage). */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Lock, Plus, Ruler } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { Button, Card, EmptyState, ErrorState, ListRow, LoadingView, Screen, Section, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { BodyProgress, checkinSummary, useMetricFormatter } from '@/features/body/components/BodyProgress';
import { CheckinPhotoGallery } from '@/features/body/components/CheckinPhotos';
import { useCheckins } from '@/features/body/hooks';
import { dayTimestamp } from '@/features/body/metrics';
import { shortDate } from '@/lib/dates';

export default function BodyScreen() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { userId, name, shared } = useLocalSearchParams<{ userId?: string; name?: string; shared?: string }>();
  const mine = !userId || userId === user?.id;
  const target = mine ? user?.id : userId;
  const hidden = !mine && shared === '0';
  const checkins = useCheckins(target, !hidden);
  const list = checkins.data ?? [];
  const { format } = useMetricFormatter();

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: mine ? t('body.title') : t('body.titleOf', { name: name ?? '' }) }} />
      {mine ? <Button title={t('body.new')} icon={Plus} size="lg" fullWidth onPress={() => router.push('/body/edit')} testID="body-new" /> : null}
      {hidden ? (
        <EmptyState icon={Lock} title={t('body.notShared', { name: name ?? '' })} message={t('body.notSharedHint')} />
      ) : checkins.isLoading ? (
        <LoadingView />
      ) : checkins.error ? (
        <ErrorState error={checkins.error} onRetry={() => void checkins.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon={Ruler} title={mine ? t('body.empty') : t('body.emptyOther', { name: name ?? '' })} message={mine ? t('body.emptyHint') : undefined} />
      ) : (
        <>
          <BodyProgress checkins={list} />
          <CheckinPhotoGallery checkins={list} />
          <Section title={t('body.history')}>
            <Card padded={false}>
              {[...list].reverse().map((c) => (
                <ListRow
                  key={c.id}
                  title={shortDate(dayTimestamp(c.measured_on), i18n.language)}
                  subtitle={checkinSummary(c, format, t)}
                  onPress={mine ? () => router.push(`/body/edit?id=${c.id}`) : undefined}
                />
              ))}
            </Card>
            {mine ? (
              <Text variant="footnote" color="textTertiary">
                {t('body.howTo')}
              </Text>
            ) : null}
          </Section>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 16 },
});
