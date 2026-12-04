import { router, Stack } from 'expo-router';
import { Pencil, Plus, Trash2, UserPlus, Video } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, IconButton, LoadingView, Pill, Screen, Section, Text, confirm, toast } from '@/components/ui';
import { useAuth, useMyProfile } from '@/features/auth/AuthProvider';
import { respondCoaching } from '@/features/coaching/api';
import { useCoachingOverview, useInvalidateCoaching, useSubmissions } from '@/features/coaching/hooks';
import { UserRow } from '@/features/social/components/UserRow';
import { deleteProgram } from '@/features/training/api';
import { usePrograms } from '@/features/training/hooks';
import { relativeTime } from '@/lib/dates';
import { errorKey } from '@/lib/errors';

/** Espace coach : demandes, élèves, vidéos à analyser, programmes à attribuer. */
export default function CoachDashboardScreen() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const me = useMyProfile();
  const overview = useCoachingOverview();
  const submissions = useSubmissions('coach');
  const programs = usePrograms();
  const invalidate = useInvalidateCoaching();

  const pending = overview.asCoach.filter((r) => r.status === 'pending');
  const students = overview.asCoach.filter((r) => r.status === 'active');
  const toReview = (submissions.data ?? []).filter((s) => s.status === 'pending_review');
  const myPrograms = useMemo(() => (programs.data ?? []).filter((p) => p.owner_id === user?.id && !p.assigned_to), [programs.data, user?.id]);

  if (overview.isLoading || me.isLoading) return <LoadingView />;
  if (!me.data?.is_coach) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('coach.space') }} />
        <EmptyState title={t('coach.become')} message={t('coach.becomeIntro')} actionLabel={t('coach.become')} onAction={() => router.replace('/coach/profile')} />
      </Screen>
    );
  }

  const removeProgram = async (id: string, name: string) => {
    const ok = await confirm({ title: t('programs.delete'), message: name, confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    try {
      await deleteProgram(id);
      await programs.refetch();
      toast.success(t('common.deleted'));
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const respond = async (id: string, accept: boolean) => {
    try {
      await respondCoaching(id, accept);
      await invalidate();
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen
        options={{
          title: t('coach.space'),
          headerRight: () => <Button title={t('coach.editProfile')} icon={Pencil} variant="ghost" size="sm" onPress={() => router.push('/coach/profile')} />,
        }}
      />

      {pending.length > 0 ? (
        <Section title={t('coach.requests')}>
          <Card padded={false}>
            {pending.map((r) => {
              const other = r.coach_id === user?.id ? r.student : r.coach;
              if (!other) return null;
              const incoming = r.initiated_by !== user?.id;
              return (
                <View key={r.id}>
                  <UserRow
                    user={other}
                    subtitle={relativeTime(r.created_at, i18n.language)}
                    right={
                      incoming ? (
                        <View style={styles.actions}>
                          <Button title={t('coach.accept')} size="sm" onPress={() => void respond(r.id, true)} />
                          <Button title={t('coach.decline')} size="sm" variant="secondary" onPress={() => void respond(r.id, false)} />
                        </View>
                      ) : (
                        <Pill label={t('coach.pending')} />
                      )
                    }
                  />
                  {r.message ? (
                    <Text variant="footnote" color="textSecondary" style={styles.message}>
                      « {r.message} »
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </Card>
        </Section>
      ) : null}

      <Section title={`${t('coach.toReview')} (${toReview.length})`}>
        {toReview.length === 0 ? (
          <Card>
            <Text variant="subhead" color="textSecondary">
              {t('coach.noVideos')}
            </Text>
          </Card>
        ) : (
          toReview.map((s) => (
            <Card key={s.id} onPress={() => router.push(`/video/${s.id}`)} accessibilityLabel={s.title} style={styles.videoCard}>
              <Video size={20} color="#FFC83D" />
              <View style={styles.flex}>
                <Text variant="bodySemibold" numberOfLines={1}>
                  {s.title}
                </Text>
                <Text variant="footnote" color="textSecondary">
                  {s.student?.display_name} · {relativeTime(s.created_at, i18n.language)}
                </Text>
              </View>
            </Card>
          ))
        )}
      </Section>

      <Section title={`${t('coach.students')} (${students.length})`}>
        <Card padded={false}>
          {students.length === 0 ? (
            <Text variant="subhead" color="textSecondary" style={styles.empty}>
              {t('coach.noStudents')}
            </Text>
          ) : (
            students.map((r) =>
              r.student ? (
                <UserRow
                  key={r.id}
                  user={r.student}
                  subtitle={t('coach.since', { date: relativeTime(r.responded_at ?? r.created_at, i18n.language) })}
                  right={<Button title={t('common.seeAll')} size="sm" variant="secondary" onPress={() => router.push(`/coach/student/${r.student_id}`)} />}
                />
              ) : null,
            )
          )}
        </Card>
      </Section>

      <Section
        title={t('coach.programs')}
        action={<Button title={t('programs.new')} icon={Plus} variant="ghost" size="sm" onPress={() => router.push('/programs/edit')} />}
      >
        {myPrograms.length === 0 ? (
          <Card>
            <Text variant="subhead" color="textSecondary">
              {t('programs.empty')}
            </Text>
          </Card>
        ) : (
          myPrograms.map((p) => (
            // Retour n°29 : ouvrir, modifier, attribuer ou supprimer un programme depuis l'espace coach.
            <Card key={p.id} style={styles.programCard} onPress={() => router.push(`/programs/${p.id}`)} accessibilityLabel={p.name} testID={`coach-program-${p.id}`}>
              <View style={styles.programHeader}>
                <View style={styles.flex}>
                  <Text variant="bodySemibold">{p.name}</Text>
                  <Text variant="footnote" color="textSecondary" numberOfLines={1}>
                    {p.program_days.map((d) => d.title).join(' · ') || t('programs.rest')}
                  </Text>
                </View>
                <IconButton icon={Trash2} size={18} color="danger" accessibilityLabel={t('programs.delete')} onPress={() => void removeProgram(p.id, p.name)} />
              </View>
              <View style={styles.programActions}>
                <Button title={t('programs.edit')} icon={Pencil} size="sm" variant="secondary" onPress={() => router.push(`/programs/edit?id=${p.id}`)} />
                <Button title={t('coach.assignProgram')} icon={UserPlus} size="sm" variant="secondary" onPress={() => router.push(`/coach/assign?programId=${p.id}`)} />
              </View>
            </Card>
          ))
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 20 },
  actions: { flexDirection: 'row', gap: 6 },
  message: { paddingHorizontal: 72, paddingBottom: 10 },
  videoCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  empty: { padding: 16 },
  programCard: { gap: 10 },
  programHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  programActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
