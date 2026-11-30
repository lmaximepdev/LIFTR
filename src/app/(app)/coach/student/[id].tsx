import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Lock, Plus, Video } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Avatar, Button, Card, EmptyState, ListRow, LoadingView, Pill, Screen, Section, Text, confirm, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { endCoaching } from '@/features/coaching/api';
import { useCoachingOverview, useInvalidateCoaching, useSubmissions } from '@/features/coaching/hooks';
import { usePreferences } from '@/features/settings/preferences-store';
import { fetchCurrentRecords, fetchWorkoutHistory } from '@/features/training/api';
import { formatWeight } from '@/features/training/calc';
import { WorkoutCard } from '@/features/training/components/WorkoutCard';
import { useExerciseLibrary, usePrograms } from '@/features/training/hooks';
import { relativeTime } from '@/lib/dates';
import { errorKey } from '@/lib/errors';

export default function StudentDetailScreen() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const units = usePreferences((s) => s.units);
  const { id } = useLocalSearchParams<{ id: string }>();
  const overview = useCoachingOverview();
  const invalidate = useInvalidateCoaching();
  const relationship = overview.asCoach.find((r) => r.student_id === id && r.status === 'active');
  const workouts = useQuery({
    queryKey: ['student-workouts', id],
    enabled: !!relationship?.share_workouts,
    queryFn: () => fetchWorkoutHistory(id, {}, null, 10),
  });
  const records = useQuery({ queryKey: ['records', id], enabled: !!relationship?.share_records, queryFn: () => fetchCurrentRecords(id) });
  const library = useExerciseLibrary();
  const submissions = useSubmissions('coach');
  const programs = usePrograms();
  const assigned = useMemo(() => (programs.data ?? []).filter((p) => p.assigned_to === id && p.owner_id === user?.id), [programs.data, id, user?.id]);
  const videos = (submissions.data ?? []).filter((s) => s.student_id === id);
  const topRecords = (records.data ?? []).filter((r) => r.record_type === 'max_weight').sort((a, b) => Number(b.value) - Number(a.value)).slice(0, 8);

  if (overview.isLoading) return <LoadingView />;
  if (!relationship?.student) {
    return (
      <Screen>
        <EmptyState icon={Lock} title={t('video.noCoachAccess')} />
      </Screen>
    );
  }
  const student = relationship.student;

  const end = async () => {
    const ok = await confirm({ title: t('coach.end'), message: t('coach.endConfirm'), confirmLabel: t('coach.end'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    try {
      await endCoaching(relationship.id);
      await invalidate();
      router.back();
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: student.display_name }} />
      <Card style={styles.header} onPress={() => router.push(`/user/${student.username}`)} accessibilityLabel={student.display_name}>
        <Avatar path={student.avatar_path} name={student.display_name} size={56} />
        <View style={styles.flex}>
          <Text variant="title3">{student.display_name}</Text>
          <Text variant="footnote" color="textSecondary">
            @{student.username} · {t('coach.since', { date: relativeTime(relationship.responded_at ?? relationship.created_at, i18n.language) })}
          </Text>
          <View style={styles.pills}>
            <Pill label={t('coach.shareWorkouts')} tone={relationship.share_workouts ? 'accent' : 'neutral'} />
            <Pill label={t('coach.shareRecords')} tone={relationship.share_records ? 'accent' : 'neutral'} />
            <Pill label={t('coach.shareBodyMetrics')} tone={relationship.share_body_metrics ? 'accent' : 'neutral'} />
          </View>
        </View>
      </Card>

      <Section title={t('coach.videos')}>
        {videos.length === 0 ? (
          <Card>
            <Text variant="subhead" color="textSecondary">
              {t('coach.noVideos')}
            </Text>
          </Card>
        ) : (
          <Card padded={false}>
            {videos.map((v) => (
              <ListRow key={v.id} icon={Video} title={v.title} subtitle={relativeTime(v.created_at, i18n.language)} value={t(`video.status.${v.status}`)} onPress={() => router.push(`/video/${v.id}`)} />
            ))}
          </Card>
        )}
      </Section>

      <Section
        title={t('programs.title')}
        action={<Button title={t('coach.assignProgram')} icon={Plus} variant="ghost" size="sm" onPress={() => router.push(`/coach/assign?studentId=${id}`)} />}
      >
        {assigned.length === 0 ? (
          <Card>
            <Text variant="subhead" color="textSecondary">
              {t('programs.empty')}
            </Text>
          </Card>
        ) : (
          <Card padded={false}>
            {assigned.map((p) => (
              <ListRow key={p.id} title={p.name} value={t(`programs.status.${p.status}`)} onPress={() => router.push(`/programs/${p.id}`)} />
            ))}
          </Card>
        )}
      </Section>

      <Section title={t('coach.studentRecords')}>
        {!relationship.share_records ? (
          <Card>
            <Text variant="subhead" color="textSecondary">
              {t('coach.notShared')}
            </Text>
          </Card>
        ) : topRecords.length === 0 ? (
          <Card>
            <Text variant="subhead" color="textSecondary">
              {t('records.empty')}
            </Text>
          </Card>
        ) : (
          <Card padded={false}>
            {topRecords.map((r) => (
              <ListRow key={r.exercise_id} title={library.byId.get(r.exercise_id)?.name ?? '—'} value={formatWeight(Number(r.value), units)} />
            ))}
          </Card>
        )}
      </Section>

      <Section title={t('coach.studentWorkouts')}>
        {!relationship.share_workouts ? (
          <Card>
            <Text variant="subhead" color="textSecondary">
              {t('coach.notShared')}
            </Text>
          </Card>
        ) : (workouts.data ?? []).length === 0 ? (
          <Card>
            <Text variant="subhead" color="textSecondary">
              {t('history.empty')}
            </Text>
          </Card>
        ) : (
          (workouts.data ?? []).map((w) => <WorkoutCard key={w.id} workout={w} />)
        )}
      </Section>

      <Button title={t('coach.end')} variant="danger" fullWidth onPress={() => void end()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 20 },
  header: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  flex: { flex: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
});
