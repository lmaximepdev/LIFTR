import { router, Stack } from 'expo-router';
import { CalendarDays, Plus } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, ErrorState, LoadingView, Pill, Screen, Section, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { usePrograms } from '@/features/training/hooks';

export default function ProgramsScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const programs = usePrograms();

  const groups = useMemo(() => {
    const all = programs.data ?? [];
    return {
      mine: all.filter((p) => p.owner_id === user?.id && (!p.assigned_to || p.assigned_to === user?.id)),
      fromCoach: all.filter((p) => p.assigned_to === user?.id && p.owner_id !== user?.id),
      // Retour de test n°6 : les programmes attribués à mes élèves (copies modifiables) étaient invisibles ici.
      myStudents: all.filter((p) => p.owner_id === user?.id && p.assigned_to && p.assigned_to !== user?.id),
    };
  }, [programs.data, user?.id]);

  if (programs.isLoading) return <LoadingView />;
  if (programs.error) return <ErrorState error={programs.error} onRetry={() => void programs.refetch()} />;

  const renderProgram = (program: NonNullable<typeof programs.data>[number]) => {
    const owner = program.owner as { display_name: string } | null;
    const student = program.student as { display_name: string } | null;
    return (
      <Card key={program.id} onPress={() => router.push(`/programs/${program.id}`)} accessibilityLabel={program.name} style={styles.card}>
        <View style={styles.row}>
          <Text variant="title3" style={styles.flex} numberOfLines={1}>
            {program.name}
          </Text>
          <Pill label={t(`programs.status.${program.status}`)} tone={program.status === 'active' ? 'accent' : 'neutral'} />
        </View>
        <Text variant="footnote" color="textSecondary">
          {program.program_days.map((d) => d.title).join(' · ') || t('programs.rest')}
        </Text>
        {program.assigned_to === user?.id && program.owner_id !== user?.id && owner ? (
          <Text variant="caption" color="textTertiary">
            {t('programs.assignedBy', { name: owner.display_name })}
          </Text>
        ) : null}
        {program.owner_id === user?.id && program.assigned_to && program.assigned_to !== user?.id && student ? (
          <Text variant="caption" color="accentText">
            {t('programs.assignedTo', { name: student.display_name })}
          </Text>
        ) : null}
      </Card>
    );
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen
        options={{
          title: t('programs.title'),
          headerRight: () => <Button title={t('common.create')} icon={Plus} variant="ghost" size="sm" onPress={() => router.push('/programs/edit')} />,
        }}
      />
      {groups.mine.length === 0 && groups.fromCoach.length === 0 && groups.myStudents.length === 0 ? (
        <EmptyState icon={CalendarDays} title={t('programs.empty')} actionLabel={t('programs.new')} onAction={() => router.push('/programs/edit')} />
      ) : null}
      {groups.fromCoach.length > 0 ? <Section title={t('programs.assigned')}>{groups.fromCoach.map(renderProgram)}</Section> : null}
      {groups.myStudents.length > 0 ? <Section title={t('programs.students')}>{groups.myStudents.map(renderProgram)}</Section> : null}
      {groups.mine.length > 0 ? <Section title={t('programs.mine')}>{groups.mine.map(renderProgram)}</Section> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 20 },
  card: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
