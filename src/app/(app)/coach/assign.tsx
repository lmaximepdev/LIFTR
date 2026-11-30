import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { Button, Card, EmptyState, ListRow, LoadingView, Screen, Section, Text, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { assignProgram } from '@/features/coaching/api';
import { useCoachingOverview } from '@/features/coaching/hooks';
import { usePrograms } from '@/features/training/hooks';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';

/** Attribuer un programme (copie personnalisée) à un élève actif. */
export default function AssignProgramScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ programId?: string; studentId?: string }>();
  const overview = useCoachingOverview();
  const programs = usePrograms();
  const [programId, setProgramId] = useState<string | undefined>(params.programId);
  const [studentId, setStudentId] = useState<string | undefined>(params.studentId);
  const [saving, setSaving] = useState(false);

  const students = overview.asCoach.filter((r) => r.status === 'active' && r.student);
  const templates = useMemo(() => (programs.data ?? []).filter((p) => p.owner_id === user?.id && !p.assigned_to), [programs.data, user?.id]);

  if (overview.isLoading || programs.isLoading) return <LoadingView />;

  const assign = async () => {
    if (!programId || !studentId) return;
    setSaving(true);
    try {
      const newId = await assignProgram(programId, studentId, new Date().toISOString().slice(0, 10));
      await queryClient.invalidateQueries({ queryKey: queryKeys.programs });
      const student = students.find((s) => s.student_id === studentId)?.student;
      toast.success(t('coach.assigned', { name: student?.display_name ?? '' }));
      router.replace(`/programs/${newId}`);
    } catch (error) {
      toast.error(t(errorKey(error)));
      setSaving(false);
    }
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('coach.assignProgram') }} />
      <Section title={t('programs.title')}>
        {templates.length === 0 ? (
          <EmptyState compact title={t('programs.empty')} actionLabel={t('programs.new')} onAction={() => router.push('/programs/edit')} />
        ) : (
          <Card padded={false}>
            {templates.map((p) => (
              <ListRow key={p.id} title={p.name} subtitle={p.program_days.map((d) => d.title).join(' · ')} right={programId === p.id ? <Text color="accentText">✓</Text> : undefined} onPress={() => setProgramId(p.id)} chevron={false} />
            ))}
          </Card>
        )}
      </Section>
      <Section title={t('coach.chooseStudent')}>
        {students.length === 0 ? (
          <Card>
            <Text variant="subhead" color="textSecondary">
              {t('coach.noStudents')}
            </Text>
          </Card>
        ) : (
          <Card padded={false}>
            {students.map((r) => (
              <ListRow
                key={r.id}
                title={r.student!.display_name}
                subtitle={`@${r.student!.username}`}
                right={studentId === r.student_id ? <Text color="accentText">✓</Text> : undefined}
                onPress={() => setStudentId(r.student_id)}
                chevron={false}
              />
            ))}
          </Card>
        )}
      </Section>
      <Button title={t('coach.assignProgram')} size="lg" fullWidth disabled={!programId || !studentId} loading={saving} onPress={() => void assign()} />
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { paddingTop: 12, gap: 20 } });
