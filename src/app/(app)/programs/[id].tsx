import { differenceInCalendarWeeks } from 'date-fns';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Archive, CheckCircle2, Ellipsis, Pencil, Play, Trash2, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ActionSheet, Button, Card, ErrorState, IconButton, ListRow, LoadingView, Pill, Screen, Text, confirm, toast, type SheetAction } from '@/components/ui';
import { useAuth, useMyProfile } from '@/features/auth/AuthProvider';
import { usePreferences } from '@/features/settings/preferences-store';
import { deleteProgram, exerciseName, setProgramStatus } from '@/features/training/api';
import { durationInMinutes, summarizeTargets } from '@/features/training/program-targets';
import { formatDuration, isoWeekday } from '@/features/training/calc';
import { useLanguage, usePrograms, useProgram } from '@/features/training/hooks';
import { planFromProgramDay, useStartWorkout } from '@/features/training/start';
import { errorKey } from '@/lib/errors';
import { queryClient, queryKeys } from '@/lib/query-client';
import { useTheme } from '@/theme/ThemeProvider';

export default function ProgramDetailScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const lang = useLanguage();
  const units = usePreferences((s) => s.units);
  const { user } = useAuth();
  const me = useMyProfile();
  const { id } = useLocalSearchParams<{ id: string }>();
  const program = useProgram(id);
  const allPrograms = usePrograms();
  const startWorkout = useStartWorkout();
  const [menu, setMenu] = useState(false);

  if (program.isLoading) return <LoadingView />;
  if (program.error || !program.data) return <ErrorState error={program.error} onRetry={() => void program.refetch()} />;
  const p = program.data;
  const isOwner = p.owner_id === user?.id;
  const owner = p.owner as { display_name: string } | null;
  const student = p.student as { display_name: string } | null;
  const copies = (allPrograms.data ?? []).filter((c) => c.source_program_id === p.id && c.owner_id === user?.id && c.assigned_to);
  const weekdays = t('programs.weekdays', { returnObjects: true }) as string[];
  const today = isoWeekday();
  const currentWeek =
    p.start_date && p.duration_weeks ? Math.min(p.duration_weeks, Math.max(1, differenceInCalendarWeeks(new Date(), new Date(p.start_date), { weekStartsOn: 1 }) + 1)) : null;

  const changeStatus = async (status: 'active' | 'completed' | 'archived') => {
    try {
      await setProgramStatus(p.id, status);
      await Promise.all([program.refetch(), queryClient.invalidateQueries({ queryKey: queryKeys.programs })]);
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const remove = async () => {
    const ok = await confirm({ title: t('programs.delete'), message: p.name, confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    try {
      await deleteProgram(p.id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.programs });
      router.back();
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const actions: SheetAction[] = [
    ...(isOwner ? [{ label: t('programs.edit'), icon: Pencil, onPress: () => router.push(`/programs/edit?id=${p.id}`) }] : []),
    ...(isOwner && me.data?.is_coach && !p.assigned_to
      ? [{ label: t('coach.assignProgram'), icon: UserPlus, onPress: () => router.push(`/coach/assign?programId=${p.id}`) }]
      : []),
    ...(p.status !== 'active' ? [{ label: t('programs.activate'), icon: Play, onPress: () => void changeStatus('active') }] : []),
    ...(p.status !== 'completed' ? [{ label: t('programs.complete'), icon: CheckCircle2, onPress: () => void changeStatus('completed') }] : []),
    ...(p.status !== 'archived' ? [{ label: t('programs.archive'), icon: Archive, onPress: () => void changeStatus('archived') }] : []),
    ...(isOwner ? [{ label: t('programs.delete'), icon: Trash2, destructive: true, onPress: () => void remove() }] : []),
  ];

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: '', headerRight: () => <IconButton icon={Ellipsis} accessibilityLabel={t('common.more')} onPress={() => setMenu(true)} /> }} />
      <View style={styles.header}>
        <View style={styles.row}>
          <Pill label={t(`programs.status.${p.status}`)} tone={p.status === 'active' ? 'accent' : 'neutral'} />
          {currentWeek && p.duration_weeks ? <Pill label={t('programs.weekOf', { current: currentWeek, total: p.duration_weeks })} /> : null}
        </View>
        <Text variant="title1">{p.name}</Text>
        {!isOwner && owner ? (
          <Text variant="subhead" color="textSecondary">
            {t('programs.assignedBy', { name: owner.display_name })}
          </Text>
        ) : null}
        {isOwner && student ? (
          <Text variant="subhead" color="textSecondary">
            {t('programs.assignedTo', { name: student.display_name })}
          </Text>
        ) : null}
        {p.description ? <Text variant="body" color="textSecondary">{p.description}</Text> : null}
      </View>
      {isOwner ? (
        // Retour de test n°6 : la modification ne doit pas être cachée dans le menu « ⋯ ».
        <View style={styles.editBlock}>
          <Button title={t('programs.edit')} icon={Pencil} variant="tinted" fullWidth onPress={() => router.push(`/programs/edit?id=${p.id}`)} />
          {student ? (
            <Text variant="footnote" color="textTertiary">
              {t('programs.editAssignedHint', { name: student.display_name })}
            </Text>
          ) : null}
        </View>
      ) : null}
      {isOwner && !p.assigned_to && copies.length > 0 ? (
        <Card style={styles.copies}>
          <Text variant="subheadMedium">{t('programs.copiesTitle')}</Text>
          {copies.map((copy) => (
            <ListRow
              key={copy.id}
              title={(copy.student as { display_name: string } | null)?.display_name ?? copy.name}
              value={t('programs.openStudentProgram')}
              onPress={() => router.push(`/programs/${copy.id}`)}
            />
          ))}
          <Text variant="footnote" color="textTertiary">
            {t('programs.templateHint')}
          </Text>
        </Card>
      ) : null}

      {weekdays.map((label, index) => {
        const weekday = index + 1;
        const day = p.program_days.find((d) => d.weekday === weekday);
        const isToday = weekday === today;
        return (
          <Card key={weekday} style={[styles.day, isToday && { borderColor: colors.accentText, borderWidth: 1.5 }]}>
            <View style={styles.row}>
              <Text variant="overline" color={isToday ? 'accentText' : 'textSecondary'} uppercase style={styles.flex}>
                {label}
              </Text>
              {!day ? <Text variant="subhead" color="textTertiary">{t('programs.rest')}</Text> : null}
            </View>
            {day ? (
              <>
                <Text variant="title3">{day.title}</Text>
                {day.notes ? <Text variant="footnote" color="textSecondary">{day.notes}</Text> : null}
                {[...day.program_exercises]
                  .sort((a, b) => a.position - b.position)
                  .map((pe) => (
                    <View key={pe.id} style={styles.exercise}>
                      <Text variant="bodyMedium">{pe.exercise ? exerciseName(pe.exercise, lang) : ''}</Text>
                      <Text variant="footnote" color="textSecondary" tabular>
                        {[
                          // Retours n°27-28 : séries détaillées, durées, charge seulement si utile.
                          pe.exercise
                            ? summarizeTargets(pe, pe.exercise.tracking_type, units, durationInMinutes(pe.exercise.primary_muscle, pe.exercise.tracking_type), t('units.reps'))
                            : null,
                          pe.rest_seconds ? t('workout.rest', { time: formatDuration(pe.rest_seconds) }) : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                      {pe.instructions ? (
                        <Text variant="footnote" color="textTertiary">
                          {pe.instructions}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                <Button
                  title={t('programs.startDay')}
                  icon={Play}
                  size="sm"
                  variant={isToday ? 'primary' : 'secondary'}
                  onPress={() => void startWorkout({ title: day.title, programId: p.id, programDayId: day.id, plan: planFromProgramDay(day, lang) })}
                />
              </>
            ) : null}
          </Card>
        );
      })}

      <ActionSheet visible={menu} onClose={() => setMenu(false)} actions={actions} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  copies: { gap: 8 },
  editBlock: { gap: 6 },
  content: { paddingTop: 8, gap: 12 },
  header: { gap: 8, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  day: { gap: 8 },
  exercise: { gap: 2 },
});
