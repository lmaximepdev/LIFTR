import { router, Stack } from 'expo-router';
import { GraduationCap, Video } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Avatar, Button, Card, Divider, EmptyState, ListRow, LoadingView, Pill, Screen, Section, SwitchRow, Text, confirm, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { endCoaching, respondCoaching, updateSharing } from '@/features/coaching/api';
import { useCoachingOverview, useInvalidateCoaching, useSubmissions } from '@/features/coaching/hooks';
import { usePrograms } from '@/features/training/hooks';
import { relativeTime } from '@/lib/dates';
import { errorKey } from '@/lib/errors';

/** Côté élève : mon coach, ce qu'il peut voir, mes programmes attribués et mes vidéos. */
export default function MyCoachingScreen() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const overview = useCoachingOverview();
  const invalidate = useInvalidateCoaching();
  const submissions = useSubmissions('student');
  const programs = usePrograms();
  const active = overview.activeCoach;
  const pending = overview.asStudent.filter((r) => r.status === 'pending');
  const assigned = useMemo(() => (programs.data ?? []).filter((p) => p.assigned_to === user?.id && p.owner_id !== user?.id), [programs.data, user?.id]);

  if (overview.isLoading) return <LoadingView />;

  const run = async (fn: () => Promise<void>) => {
    try {
      await fn();
      await invalidate();
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const end = async () => {
    if (!active) return;
    const ok = await confirm({ title: t('coach.end'), message: t('coach.endConfirm'), confirmLabel: t('coach.end'), cancelLabel: t('common.cancel'), destructive: true });
    if (ok) await run(() => endCoaching(active.id));
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('coach.myCoach') }} />

      {pending.map((r) =>
        r.coach ? (
          <Card key={r.id} style={styles.pending}>
            <View style={styles.row}>
              <Avatar path={r.coach.avatar_path} name={r.coach.display_name} size={44} />
              <View style={styles.flex}>
                <Text variant="bodySemibold">{r.coach.display_name}</Text>
                <Text variant="footnote" color="textSecondary">
                  {r.initiated_by === user?.id ? t('coach.requestSent') : t('activity.types.coach_invite', { name: r.coach.display_name })}
                </Text>
              </View>
            </View>
            {r.message ? <Text variant="subhead">« {r.message} »</Text> : null}
            {r.initiated_by === user?.id ? (
              <Button title={t('common.cancel')} variant="secondary" size="sm" onPress={() => void run(() => endCoaching(r.id))} />
            ) : (
              <View style={styles.row}>
                <Button title={t('coach.accept')} size="sm" onPress={() => void run(() => respondCoaching(r.id, true))} />
                <Button title={t('coach.decline')} variant="secondary" size="sm" onPress={() => void run(() => respondCoaching(r.id, false))} />
              </View>
            )}
          </Card>
        ) : null,
      )}

      {!active ? (
        <EmptyState icon={GraduationCap} title={t('coach.noCoach')} actionLabel={t('explore.coaches')} onAction={() => router.push('/explore')} />
      ) : (
        <>
          <Card style={styles.coachCard} onPress={() => active.coach && router.push(`/user/${active.coach.username}`)} accessibilityLabel={active.coach?.display_name}>
            <Avatar path={active.coach?.avatar_path} name={active.coach?.display_name} size={56} />
            <View style={styles.flex}>
              <Pill label={t('coach.activeRole')} tone="accent" />
              <Text variant="title3">{active.coach?.display_name}</Text>
              <Text variant="footnote" color="textSecondary">
                {t('coach.since', { date: relativeTime(active.responded_at ?? active.created_at, i18n.language) })}
              </Text>
            </View>
          </Card>

          <Button title={t('video.send')} icon={Video} size="lg" fullWidth onPress={() => router.push('/coaching/send-video')} />

          <Section title={t('coach.sharing')}>
            <Card padded={false}>
              <SwitchRow
                title={t('coach.shareWorkouts')}
                value={active.share_workouts}
                onValueChange={(v) => void run(() => updateSharing(active.id, { workouts: v, records: active.share_records, bodyMetrics: active.share_body_metrics }))}
              />
              <Divider inset={16} />
              <SwitchRow
                title={t('coach.shareRecords')}
                value={active.share_records}
                onValueChange={(v) => void run(() => updateSharing(active.id, { workouts: active.share_workouts, records: v, bodyMetrics: active.share_body_metrics }))}
              />
              <Divider inset={16} />
              <SwitchRow
                title={t('coach.shareBodyMetrics')}
                value={active.share_body_metrics}
                onValueChange={(v) => void run(() => updateSharing(active.id, { workouts: active.share_workouts, records: active.share_records, bodyMetrics: v }))}
              />
            </Card>
          </Section>
        </>
      )}

      {assigned.length > 0 ? (
        <Section title={t('programs.assigned')}>
          <Card padded={false}>
            {assigned.map((p) => (
              <ListRow key={p.id} title={p.name} value={t(`programs.status.${p.status}`)} onPress={() => router.push(`/programs/${p.id}`)} />
            ))}
          </Card>
        </Section>
      ) : null}

      <Section title={t('coach.videos')}>
        {(submissions.data ?? []).length === 0 ? (
          <Card>
            <Text variant="subhead" color="textSecondary">
              {t('coach.noVideos')}
            </Text>
          </Card>
        ) : (
          <Card padded={false}>
            {(submissions.data ?? []).map((s) => (
              <ListRow key={s.id} icon={Video} title={s.title} subtitle={relativeTime(s.created_at, i18n.language)} value={t(`video.status.${s.status}`)} onPress={() => router.push(`/video/${s.id}`)} />
            ))}
          </Card>
        )}
      </Section>

      {active ? <Button title={t('coach.end')} variant="danger" fullWidth onPress={() => void end()} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 18 },
  pending: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, gap: 4 },
  coachCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
});
