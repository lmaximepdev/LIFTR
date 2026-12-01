import { router } from 'expo-router';
import { BarChart3, CalendarDays, Check, ChevronRight, Dumbbell, History, ListChecks, Play, Plus, RefreshCw, Ruler, Trophy } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, Pill, Section, StatTile, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { usePreferences } from '@/features/settings/preferences-store';
import { useActiveWorkout } from '@/features/training/active-workout-store';
import { exerciseName } from '@/features/training/api';
import { activeElapsedSeconds, formatDuration, formatVolume, isoWeekday } from '@/features/training/calc';
import { WeekStrip } from '@/features/training/components/WeekStrip';
import { useLanguage, usePrograms, useTemplates, useTrainingStats, useWeekWorkouts } from '@/features/training/hooks';
import { planFromProgramDay, planFromTemplate, useStartWorkout } from '@/features/training/start';
import { workoutsByWeekday } from '@/features/training/week';
import { useNow } from '@/hooks/useNow';
import { processSyncQueue, usePendingWorkouts, useSyncQueue } from '@/services/sync/sync-queue';
import { useTheme } from '@/theme/ThemeProvider';
import { layout } from '@/theme/tokens';

export default function TrainingScreen() {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const lang = useLanguage();
  const units = usePreferences((s) => s.units);
  const { user } = useAuth();
  const startWorkout = useStartWorkout();
  const workout = useActiveWorkout((s) => s.workout);
  const now = useNow(1000, !!workout && !workout.pausedAt);
  const templates = useTemplates();
  const programs = usePrograms();
  const stats = useTrainingStats(1);
  const pending = usePendingWorkouts(user?.id);
  const syncing = useSyncQueue((s) => s.syncing);

  const activePrograms = useMemo(
    () => (programs.data ?? []).filter((p) => p.status === 'active' && (p.assigned_to === user?.id || (p.owner_id === user?.id && !p.assigned_to))),
    [programs.data, user?.id],
  );
  const today = isoWeekday();
  const thisWeek = stats.data?.weeks[stats.data.weeks.length - 1];
  // Jours de la semaine déjà réalisés (serveur + séances encore en attente d'envoi) : retour n°18.
  const weekWorkouts = useWeekWorkouts();
  const byDay = useMemo(
    () =>
      workoutsByWeekday([
        ...(weekWorkouts.data ?? []),
        ...pending.map((p) => ({ id: p.payload.id, started_at: p.payload.started_at, program_id: p.payload.program_id, program_day_id: p.payload.program_day_id })),
      ]),
    [weekWorkouts.data, pending],
  );
  const doneDays = useMemo(() => new Set(byDay.keys()), [byDay]);

  const refresh = () => {
    void templates.refetch();
    void programs.refetch();
    void stats.refetch();
    void weekWorkouts.refetch();
    void processSyncQueue();
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={templates.isRefetching} onRefresh={refresh} tintColor={colors.textSecondary} />}
      >
        <View style={styles.header}>
          <Text variant="title1" accessibilityRole="header">
            {t('training.title')}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('training.history')} onPress={() => router.push('/history')} hitSlop={layout.hitSlop}>
            <History size={24} color={colors.text} />
          </Pressable>
        </View>

        {workout ? (
          <Card style={[styles.activeCard, { borderColor: colors.accent }]}>
            <View style={styles.rowBetween}>
              <Pill label={workout.pausedAt ? t('workout.paused') : t('training.inProgress')} tone={workout.pausedAt ? 'neutral' : 'accent'} />
              <Text variant="statLarge" tabular>
                {formatDuration(activeElapsedSeconds(workout, now))}
              </Text>
            </View>
            <Text variant="title3" numberOfLines={1}>
              {workout.title}
            </Text>
            <Button title={t('training.resume')} icon={Play} onPress={() => router.push('/workout/active')} fullWidth />
          </Card>
        ) : (
          <Button title={t('training.startEmpty')} icon={Plus} size="lg" fullWidth onPress={() => void startWorkout()} />
        )}

        {pending.length > 0 ? (
          <Card style={styles.pendingCard}>
            <View style={styles.rowBetween}>
              <Text variant="subheadMedium" style={styles.flex}>
                {t('training.pendingSync', { count: pending.length })}
              </Text>
              <Button
                title={syncing ? t('workout.syncing') : t('common.retry')}
                icon={RefreshCw}
                size="sm"
                variant="secondary"
                loading={syncing}
                onPress={() => {
                  useSyncQueue.getState().retryFailed();
                  void processSyncQueue();
                }}
              />
            </View>
            <Text variant="footnote" color="textSecondary">
              {t('common.offlineHint')}
            </Text>
          </Card>
        ) : null}

        {activePrograms.length === 0 ? (
          <Card>
            <WeekStrip planned={new Set()} done={doneDays} today={today} />
          </Card>
        ) : null}

        <View style={styles.statsRow}>
          <Card style={styles.flex}>
            <StatTile label={t('training.thisWeek')} value={String(thisWeek?.workouts ?? 0)} unit={t('units.workouts', { count: thisWeek?.workouts ?? 0 }).replace(/^\d+\s/, '')} />
          </Card>
          <Card style={styles.flex}>
            <StatTile label={t('workout.volume')} value={formatVolume(thisWeek?.volume_kg ?? 0, units, i18n.language)} />
          </Card>
        </View>

        {activePrograms.map((program) => {
          const day = program.program_days.find((d) => d.weekday === today);
          const dayDone = !!day && (byDay.get(today) ?? []).some((w) => w.program_day_id === day.id);
          const owner = program.owner as { display_name: string } | null;
          return (
            <Section key={program.id} title={t('training.activeProgram')}>
              <Card>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={program.name}
                  onPress={() => router.push(`/programs/${program.id}`)}
                  style={styles.rowBetween}
                >
                  <View style={styles.flex}>
                    <Text variant="title3" numberOfLines={1}>
                      {program.name}
                    </Text>
                    {program.assigned_to && owner ? (
                      <Text variant="footnote" color="textSecondary">
                        {t('programs.assignedBy', { name: owner.display_name })}
                      </Text>
                    ) : null}
                  </View>
                  <ChevronRight size={20} color={colors.textTertiary} />
                </Pressable>
                <WeekStrip planned={new Set(program.program_days.map((d) => d.weekday))} done={doneDays} today={today} />
                {day ? (
                  <>
                    <Text variant="subheadMedium">{t('training.todayIs', { title: day.title })}</Text>
                    <Text variant="footnote" color="textSecondary" numberOfLines={2}>
                      {day.program_exercises.map((pe) => (pe.exercise ? exerciseName(pe.exercise, lang) : '')).join(' · ')}
                    </Text>
                    {dayDone ? (
                      <View style={styles.doneRow} testID="today-done">
                        <Check size={16} color={colors.success} strokeWidth={3} />
                        <Text variant="subheadMedium" style={{ color: colors.success }}>
                          {t('training.todayDone')}
                        </Text>
                      </View>
                    ) : null}
                    <Button
                      title={dayDone ? t('training.redoDay') : t('programs.startDay')}
                      icon={Play}
                      size="sm"
                      variant={dayDone ? 'secondary' : 'primary'}
                      onPress={() =>
                        void startWorkout({
                          title: day.title,
                          programId: program.id,
                          programDayId: day.id,
                          plan: planFromProgramDay(day, lang),
                        })
                      }
                    />
                  </>
                ) : (
                  <Text variant="subhead" color="textSecondary">
                    {t('training.restDay')}
                  </Text>
                )}
              </Card>
            </Section>
          );
        })}

        <Section
          title={t('training.routines')}
          action={<Button title={t('training.newRoutine')} icon={Plus} variant="ghost" size="sm" onPress={() => router.push('/routines/edit')} />}
        >
          {(templates.data ?? []).length === 0 ? (
            <Card>
              <Text variant="subhead" color="textSecondary">
                {t('training.noRoutines')}
              </Text>
            </Card>
          ) : (
            (templates.data ?? []).map((template) => (
              <Card key={template.id}>
                <View style={styles.rowBetween}>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={template.name}
                    onPress={() => router.push(`/routines/edit?id=${template.id}`)}
                    style={styles.flex}
                  >
                    <Text variant="title3" numberOfLines={1}>
                      {template.name}
                    </Text>
                    <Text variant="footnote" color="textSecondary" numberOfLines={2}>
                      {template.template_exercises.map((te) => (te.exercise ? exerciseName(te.exercise, lang) : '')).join(' · ')}
                    </Text>
                  </Pressable>
                  <Button
                    title={t('training.startRoutine')}
                    icon={Play}
                    size="sm"
                    onPress={() => void startWorkout({ title: template.name, templateId: template.id, plan: planFromTemplate(template, lang) })}
                  />
                </View>
              </Card>
            ))
          )}
        </Section>

        <View style={styles.grid}>
          {[
            { icon: History, label: t('training.history'), href: '/history' },
            { icon: Dumbbell, label: t('training.exercises'), href: '/exercises' },
            { icon: Trophy, label: t('training.records'), href: '/records' },
            { icon: BarChart3, label: t('training.stats'), href: '/stats' },
            { icon: CalendarDays, label: t('training.programs'), href: '/programs' },
            { icon: ListChecks, label: t('training.routines'), href: '/routines' },
            { icon: Ruler, label: t('body.title'), href: '/body' },
          ].map(({ icon: Icon, label, href }) => (
            <Pressable
              key={href}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => router.push(href as never)}
              style={({ pressed }) => [
                styles.tile,
                { backgroundColor: pressed ? colors.surfacePressed : colors.surface, borderColor: colors.border, borderRadius: radius.lg },
              ]}
            >
              <Icon size={22} color={colors.accentText} />
              <Text variant="subheadMedium">{label}</Text>
            </Pressable>
          ))}
        </View>

        <Text variant="footnote" color="textTertiary" align="center">
          {t('training.weeklyGoalHint')}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, gap: 20, paddingBottom: 32, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flex: { flex: 1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  activeCard: { gap: 12, borderWidth: 1.5 },
  pendingCard: { gap: 8 },
  statsRow: { flexDirection: 'row', gap: 12 },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { width: '47.5%', flexGrow: 1, padding: 16, gap: 10, borderWidth: StyleSheet.hairlineWidth },
});
