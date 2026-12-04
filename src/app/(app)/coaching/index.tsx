import { router, Stack } from 'expo-router';
import { GraduationCap, Plus, Ruler, Video } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import {
  Avatar,
  Button,
  Card,
  Chip,
  ChipScroller,
  Divider,
  EmptyState,
  ListRow,
  LoadingView,
  Pill,
  Screen,
  Section,
  SegmentedControl,
  SwitchRow,
  Text,
  confirm,
  toast,
} from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { BodyProgress } from '@/features/body/components/BodyProgress';
import { CheckinPhotoGallery } from '@/features/body/components/CheckinPhotos';
import { useCheckins } from '@/features/body/hooks';
import { endCoaching, respondCoaching, updateSharing } from '@/features/coaching/api';
import { useCoachingOverview, useInvalidateCoaching, useSubmissions } from '@/features/coaching/hooks';
import { usePrograms } from '@/features/training/hooks';
import { relativeTime } from '@/lib/dates';
import { errorKey } from '@/lib/errors';

type Tab = 'program' | 'checkins' | 'videos' | 'sharing';

/**
 * Côté élève : mes coachs (on peut en avoir plusieurs, y compris quand on est soi-même coach),
 * et pour chacun : programme, bilans, vidéos, partage (retours n°15 et 16).
 */
export default function MyCoachingScreen() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const overview = useCoachingOverview();
  const invalidate = useInvalidateCoaching();
  const submissions = useSubmissions('student');
  const programs = usePrograms();
  const checkins = useCheckins(user?.id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('program');
  const coaches = useMemo(() => overview.asStudent.filter((r) => r.status === 'active'), [overview.asStudent]);
  const pending = overview.asStudent.filter((r) => r.status === 'pending');
  const active = coaches.find((r) => r.id === selectedId) ?? coaches[0] ?? null;
  const assigned = useMemo(
    () => (programs.data ?? []).filter((p) => p.assigned_to === user?.id && p.owner_id !== user?.id && p.owner_id === active?.coach_id),
    [programs.data, user?.id, active?.coach_id],
  );
  const videos = (submissions.data ?? []).filter((s) => s.coach_id === active?.coach_id);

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

  const share = (patch: Partial<{ workouts: boolean; records: boolean; bodyMetrics: boolean }>) =>
    active &&
    void run(() =>
      updateSharing(active.id, {
        workouts: patch.workouts ?? active.share_workouts,
        records: patch.records ?? active.share_records,
        bodyMetrics: patch.bodyMetrics ?? active.share_body_metrics,
      }),
    );

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: coaches.length > 1 ? t('coach.myCoaches') : t('coach.myCoach') }} />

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
          {coaches.length > 1 ? (
            <ChipScroller>
              {coaches.map((r) => (
                <Chip key={r.id} label={r.coach?.display_name ?? '—'} selected={r.id === active.id} onPress={() => setSelectedId(r.id)} />
              ))}
            </ChipScroller>
          ) : null}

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

          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { value: 'program', label: t('coach.tabProgram') },
              { value: 'checkins', label: t('coach.tabCheckins') },
              { value: 'videos', label: t('coach.tabVideos') },
              { value: 'sharing', label: t('coach.tabSharing') },
            ]}
          />

          {tab === 'program' ? (
            assigned.length === 0 ? (
              <Card>
                <Text variant="subhead" color="textSecondary">
                  {t('coach.noProgramFromCoach')}
                </Text>
              </Card>
            ) : (
              <Card padded={false}>
                {assigned.map((p) => (
                  <ListRow key={p.id} title={p.name} value={t(`programs.status.${p.status}`)} onPress={() => router.push(`/programs/${p.id}`)} />
                ))}
              </Card>
            )
          ) : null}

          {tab === 'checkins' ? (
            <View style={styles.tab}>
              <Card style={styles.shareLine}>
                <Text variant="subhead" color={active.share_body_metrics ? 'accentText' : 'textSecondary'} style={styles.flex}>
                  {active.share_body_metrics ? t('body.shared') : t('body.notSharedWithCoach')}
                </Text>
                {!active.share_body_metrics ? <Button title={t('coach.shareNow')} size="sm" variant="tinted" onPress={() => share({ bodyMetrics: true })} /> : null}
              </Card>
              <Button title={t('body.new')} icon={Plus} fullWidth onPress={() => router.push('/body/edit')} testID="coaching-new-checkin" />
              {(checkins.data ?? []).length === 0 ? (
                <EmptyState compact icon={Ruler} title={t('body.empty')} message={t('body.emptyHint')} />
              ) : (
                <>
                  <BodyProgress checkins={checkins.data ?? []} />
                  <CheckinPhotoGallery checkins={checkins.data ?? []} />
                  <Button title={t('body.history')} variant="secondary" fullWidth onPress={() => router.push('/body')} />
                </>
              )}
            </View>
          ) : null}

          {tab === 'videos' ? (
            <View style={styles.tab}>
              <Button title={t('video.send')} icon={Video} size="lg" fullWidth onPress={() => router.push({ pathname: '/coaching/send-video', params: { relationshipId: active.id } })} />
              {videos.length === 0 ? (
                <Card>
                  <Text variant="subhead" color="textSecondary">
                    {t('coach.noVideos')}
                  </Text>
                </Card>
              ) : (
                <Card padded={false}>
                  {videos.map((s) => (
                    <ListRow key={s.id} icon={Video} title={s.title} subtitle={relativeTime(s.created_at, i18n.language)} value={t(`video.status.${s.status}`)} onPress={() => router.push(`/video/${s.id}`)} />
                  ))}
                </Card>
              )}
            </View>
          ) : null}

          {tab === 'sharing' ? (
            <View style={styles.tab}>
              <Section title={t('coach.sharing')}>
                <Card padded={false}>
                  <SwitchRow title={t('coach.shareWorkouts')} value={active.share_workouts} onValueChange={(v) => share({ workouts: v })} />
                  <Divider inset={16} />
                  <SwitchRow title={t('coach.shareRecords')} value={active.share_records} onValueChange={(v) => share({ records: v })} />
                  <Divider inset={16} />
                  <SwitchRow title={t('coach.shareBodyMetrics')} value={active.share_body_metrics} onValueChange={(v) => share({ bodyMetrics: v })} />
                </Card>
              </Section>
              <Button title={t('coach.end')} variant="danger" fullWidth onPress={() => void end()} />
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 18 },
  pending: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, gap: 4 },
  coachCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  tab: { gap: 14 },
  shareLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
