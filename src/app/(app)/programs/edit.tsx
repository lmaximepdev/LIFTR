import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Flame, Minus, Plus, Trash2 } from 'lucide-react-native';
import { useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { NumericInput } from '@/components/ui/NumericInput';
import { Button, Card, Chip, ErrorState, IconButton, LoadingView, Pill, Screen, Text, TextField, toast } from '@/components/ui';
import { createProgramForStudent } from '@/features/coaching/api';
import { usePreferences } from '@/features/settings/preferences-store';
import { exerciseName } from '@/features/training/api';
import { fromDisplayWeight, toDisplayWeight } from '@/features/training/calc';
import {
  expandToSetTargets,
  isRepsRangeValid,
  programExercisePayload,
  useEditorStore,
  type DraftProgramDay,
  type DraftProgramExercise,
} from '@/features/training/editor-store';
import { durationInMinutes, setTargetsOf, targetFields, type SetTarget } from '@/features/training/program-targets';
import { useLanguage, useProgram, useSaveProgram } from '@/features/training/hooks';
import { AppError, errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';
import { uuid } from '@/lib/uuid';
import { useTheme } from '@/theme/ThemeProvider';
import type { Json } from '@/types/database';

export default function ProgramEditorScreen() {
  const { id, studentId, studentName } = useLocalSearchParams<{ id?: string; studentId?: string; studentName?: string }>();
  const program = useProgram(id);
  if (id && !program.data) {
    return program.isLoading ? <LoadingView /> : <ErrorState error={program.error ?? new AppError('notFound')} onRetry={() => void program.refetch()} />;
  }
  // L'éditeur s'initialise une seule fois avec les données chargées : un
  // rafraîchissement en arrière-plan n'écrase jamais les modifications en cours.
  return <ProgramEditor key={id ?? 'new'} id={id} program={program.data ?? null} student={!id && studentId ? { id: studentId, name: studentName ?? '' } : null} />;
}

type ProgramData = NonNullable<ReturnType<typeof useProgram>['data']>;

function draftDays(program: ProgramData | null, lang: string): DraftProgramDay[] {
  if (!program) return [];
  return [...program.program_days]
    .sort((a, b) => a.weekday - b.weekday)
    .map((d) => ({
      weekday: d.weekday,
      title: d.title,
      notes: d.notes ?? '',
      exercises: [...d.program_exercises]
        .sort((a, b) => a.position - b.position)
        .filter((pe) => pe.exercise)
        .map((pe) => ({
          key: uuid(),
          exercise: { id: pe.exercise!.id, name: exerciseName(pe.exercise!, lang), trackingType: pe.exercise!.tracking_type, primaryMuscle: pe.exercise!.primary_muscle },
          targetSets: pe.target_sets,
          repsMin: pe.target_reps_min,
          repsMax: pe.target_reps_max,
          repsRange: pe.target_reps_max !== null && pe.target_reps_max !== pe.target_reps_min,
          weightKg: pe.target_weight_kg,
          restSeconds: pe.rest_seconds,
          instructions: pe.instructions ?? '',
          isWarmup: !!pe.is_warmup,
          durationSeconds: pe.target_duration_seconds ?? null,
          perSet: Array.isArray(pe.set_targets) && pe.set_targets.length > 0,
          setTargets: Array.isArray(pe.set_targets) && pe.set_targets.length > 0 ? setTargetsOf(pe) : [],
        })),
    }));
}

function ProgramEditor({ id, program, student }: { id?: string; program: ProgramData | null; student: { id: string; name: string } | null }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { colors, radius, typography } = useTheme();
  const lang = useLanguage();
  const units = usePreferences((s) => s.units);
  const save = useSaveProgram();
  const days = useEditorStore((s) => s.programDays);
  const [name, setName] = useState(program?.name ?? '');
  const [description, setDescription] = useState(program?.description ?? '');
  const [weeks, setWeeks] = useState<number | null>(program ? program.duration_weeks : 8);
  const [initialDays] = useState(() => draftDays(program, lang));
  const weekdayLabels = t('programs.weekdays', { returnObjects: true }) as string[];

  // Le brouillon partagé avec le sélecteur d'exercices est initialisé avant l'affichage.
  useLayoutEffect(() => {
    useEditorStore.getState().setProgramDays(initialDays);
  }, [initialDays]);

  const toggleDay = (weekday: number) => {
    const store = useEditorStore.getState();
    if (days.some((d) => d.weekday === weekday)) {
      store.setProgramDays(days.filter((d) => d.weekday !== weekday));
    } else {
      store.setProgramDays([...days, { weekday, title: weekdayLabels[weekday - 1], notes: '', exercises: [] }].sort((a, b) => a.weekday - b.weekday));
    }
  };

  const updateDay = (weekday: number, patch: Partial<(typeof days)[number]>) =>
    useEditorStore.getState().setProgramDays(days.map((d) => (d.weekday === weekday ? { ...d, ...patch } : d)));

  const updateExercise = (weekday: number, key: string, patch: Partial<DraftProgramExercise>) =>
    updateDay(weekday, { exercises: days.find((d) => d.weekday === weekday)!.exercises.map((e) => (e.key === key ? { ...e, ...patch } : e)) });

  const onSave = async () => {
    if (!name.trim() || days.some((d) => !d.title.trim())) {
      toast.error(t('validation.required'));
      return;
    }
    if (days.some((d) => d.exercises.some((e) => !isRepsRangeValid(e)))) {
      toast.error(t('programs.repsRangeInvalid'));
      return;
    }
    try {
      const payload = {
        id,
        name,
        description,
        duration_weeks: weeks,
        status: program?.status ?? 'active',
        start_date: program?.start_date ?? new Date().toISOString().slice(0, 10),
        days: days.map((d) => ({
          weekday: d.weekday,
          title: d.title,
          notes: d.notes,
          exercises: d.exercises.map((e) => ({
            exercise_id: e.exercise.id,
            ...programExercisePayload(e),
            rest_seconds: e.restSeconds,
            instructions: e.instructions,
            is_warmup: !!e.isWarmup,
          })),
        })),
      };
      // Retour n°17 : programme créé directement pour un élève (il n'apparaît pas dans « Mes programmes »).
      const savedId = student
        ? await createProgramForStudent(student.id, { ...payload, id: undefined } as unknown as Json)
        : await save.mutateAsync(payload);
      if (student) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.programs }),
          queryClient.invalidateQueries({ queryKey: queryKeys.coaching }),
        ]);
      }
      toast.success(t('common.saved'));
      router.replace(`/programs/${savedId}`);
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: id ? t('programs.edit') : student ? t('programs.newFor', { name: student.name }) : t('programs.new') }} />
      <TextField label={t('programs.name')} value={name} onChangeText={setName} maxLength={80} />
      <TextField label={`${t('programs.description')} (${t('common.optional')})`} value={description} onChangeText={setDescription} multiline maxLength={2000} />
      <View style={styles.row}>
        <Text variant="subheadMedium" color="textSecondary" style={styles.flex}>
          {t('programs.durationWeeks')}
        </Text>
        <View style={styles.weeks}>
          <NumericInput value={weeks} onChange={(v) => setWeeks(v === null ? null : Math.min(52, Math.max(1, v)))} accessibilityLabel={t('programs.durationWeeks')} maxLength={2} />
        </View>
      </View>

      <View style={styles.dayChips}>
        {weekdayLabels.map((label, index) => (
          <Chip key={label} label={label.slice(0, 3)} selected={days.some((d) => d.weekday === index + 1)} onPress={() => toggleDay(index + 1)} />
        ))}
      </View>

      {days.map((day) => (
        <Card key={day.weekday} style={styles.card}>
          <Text variant="overline" color="accentText" uppercase>
            {weekdayLabels[day.weekday - 1]}
          </Text>
          <TextField label={t('programs.dayTitle')} value={day.title} onChangeText={(title) => updateDay(day.weekday, { title })} maxLength={60} />
          {day.exercises.map((exercise) => (
            <View key={exercise.key} style={[styles.exercise, { borderColor: colors.border, borderRadius: radius.md }]}>
              <View style={styles.row}>
                <Text variant="bodySemibold" style={styles.flex} numberOfLines={2}>
                  {exercise.exercise.name}
                </Text>
                {exercise.isWarmup ? <Pill label={t('workout.warmup')} icon={Flame} /> : null}
                <IconButton
                  icon={Trash2}
                  size={18}
                  color="danger"
                  accessibilityLabel={t('workout.removeExercise')}
                  onPress={() => updateDay(day.weekday, { exercises: day.exercises.filter((e) => e.key !== exercise.key) })}
                />
              </View>
              <TargetsEditor exercise={exercise} units={units} onChange={(patch) => updateExercise(day.weekday, exercise.key, patch)} />
              <TextInput
                value={exercise.instructions}
                onChangeText={(instructions) => updateExercise(day.weekday, exercise.key, { instructions })}
                placeholder={t('programs.instructions')}
                placeholderTextColor={colors.textTertiary}
                multiline
                maxLength={1000}
                accessibilityLabel={t('programs.instructions')}
                style={[typography.subhead, styles.instructions, { color: colors.text, backgroundColor: colors.surfaceElevated, borderRadius: radius.sm }]}
              />
            </View>
          ))}
          <View style={styles.dayButtons}>
            <Button title={t('workout.warmup')} icon={Flame} size="sm" variant="secondary" onPress={() => router.push(`/exercises/picker?mode=program&day=${day.weekday}&warmup=1`)} />
            <Button title={t('workout.addExercises')} icon={Plus} size="sm" variant="secondary" onPress={() => router.push(`/exercises/picker?mode=program&day=${day.weekday}`)} />
          </View>
        </Card>
      ))}

      <Button title={t('common.save')} size="lg" fullWidth loading={save.isPending} onPress={() => void onSave()} />
    </Screen>
  );
}

/**
 * Cibles d'un exercice (retours n°27 et 28) : seulement les champs utiles (durée en minutes pour le
 * cardio, pas de charge pour le poids du corps), séries identiques ou détaillées une par une.
 */
function TargetsEditor({ exercise, units, onChange }: { exercise: DraftProgramExercise; units: 'kg' | 'lb'; onChange: (patch: Partial<DraftProgramExercise>) => void }) {
  const { t } = useTranslation();
  const tracking = exercise.exercise.trackingType;
  const fields = targetFields(tracking);
  const minutes = durationInMinutes(exercise.exercise.primaryMuscle, tracking);
  const loadLabel = fields.load === 'extra' ? t('programs.extraLoad', { unit: units }) : fields.load === 'assist' ? t('programs.assistLoad', { unit: units }) : units;
  const durationLabel = minutes ? t('programs.durationMin') : t('programs.durationSec');

  const durationInput = (value: number | null, set: (seconds: number | null) => void, label: string) =>
    minutes ? (
      <NumericInput
        decimal
        value={value === null ? null : Math.round((value / 60) * 100) / 100}
        onChange={(v) => set(v === null ? null : Math.max(1, Math.round(v * 60)))}
        accessibilityLabel={label}
        maxLength={5}
      />
    ) : (
      <NumericInput value={value} onChange={(v) => set(v === null ? null : Math.max(1, v))} accessibilityLabel={label} maxLength={5} />
    );
  const repsInput = (value: number | null, set: (reps: number | null) => void, label: string) => (
    <NumericInput value={value} onChange={(v) => set(v === null ? null : Math.min(100, Math.max(1, v)))} accessibilityLabel={label} maxLength={3} />
  );
  const loadInput = (value: number | null, set: (kg: number | null) => void, label: string) => (
    <NumericInput decimal value={toDisplayWeight(value, units)} onChange={(v) => set(fromDisplayWeight(v, units))} accessibilityLabel={label} />
  );

  if (exercise.perSet && exercise.setTargets && exercise.setTargets.length > 0) {
    const targets = exercise.setTargets;
    const updateSet = (index: number, patch: Partial<SetTarget>) => onChange({ setTargets: targets.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
    return (
      <View style={styles.perSet} testID="per-set-targets">
        <View style={styles.row}>
          <Text variant="caption" color="textTertiary" style={styles.setCol}>
            {t('workout.setShort')}
          </Text>
          {fields.reps ? (
            <Text variant="caption" color="textTertiary" style={styles.flex}>
              {t('workout.reps')}
            </Text>
          ) : null}
          {fields.load ? (
            <Text variant="caption" color="textTertiary" style={styles.flex}>
              {loadLabel}
            </Text>
          ) : null}
          {fields.duration ? (
            <Text variant="caption" color="textTertiary" style={styles.flex}>
              {durationLabel}
            </Text>
          ) : null}
          <View style={styles.removeCol} />
        </View>
        {targets.map((target, index) => (
          <View key={index} style={styles.row}>
            <Text variant="subheadMedium" color="textSecondary" style={styles.setCol}>
              {index + 1}
            </Text>
            {fields.reps ? <View style={styles.flex}>{repsInput(target.reps, (reps) => updateSet(index, { reps }), `${t('programs.targetReps')} ${index + 1}`)}</View> : null}
            {fields.load ? <View style={styles.flex}>{loadInput(target.weightKg, (weightKg) => updateSet(index, { weightKg }), `${loadLabel} ${index + 1}`)}</View> : null}
            {fields.duration ? (
              <View style={styles.flex}>{durationInput(target.durationSeconds, (durationSeconds) => updateSet(index, { durationSeconds }), `${durationLabel} ${index + 1}`)}</View>
            ) : null}
            <IconButton
              icon={Minus}
              size={16}
              disabled={targets.length <= 1}
              accessibilityLabel={t('workout.deleteSet')}
              onPress={() => onChange({ setTargets: targets.filter((_, i) => i !== index) })}
            />
          </View>
        ))}
        <View style={styles.toggles}>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            disabled={targets.length >= 20}
            onPress={() => onChange({ setTargets: [...targets, { ...targets[targets.length - 1] }] })}
          >
            <Text variant="footnote" color="accentText">
              + {t('workout.addSet')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() =>
              onChange({
                perSet: false,
                targetSets: targets.length,
                repsMin: targets[0].reps,
                repsMax: null,
                repsRange: false,
                weightKg: targets[0].weightKg,
                durationSeconds: targets[0].durationSeconds,
              })
            }
          >
            <Text variant="footnote" color="accentText">
              {t('programs.sameSets')}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <>
      <View style={styles.row}>
        <Field label={t('workout.sets')}>
          <NumericInput value={exercise.targetSets} onChange={(v) => onChange({ targetSets: Math.min(20, Math.max(1, v ?? 1)) })} accessibilityLabel={t('workout.sets')} maxLength={2} />
        </Field>
        {fields.reps ? (
          <Field label={exercise.repsRange ? `${t('workout.reps')} min` : t('workout.reps')}>
            {repsInput(exercise.repsMin, (repsMin) => onChange({ repsMin }), exercise.repsRange ? `${t('programs.targetReps')} min` : t('programs.targetReps'))}
          </Field>
        ) : null}
        {fields.reps && exercise.repsRange ? <Field label="max">{repsInput(exercise.repsMax, (repsMax) => onChange({ repsMax }), `${t('programs.targetReps')} max`)}</Field> : null}
        {fields.load ? <Field label={loadLabel}>{loadInput(exercise.weightKg, (weightKg) => onChange({ weightKg }), t('programs.targetWeight'))}</Field> : null}
        {fields.duration ? <Field label={durationLabel}>{durationInput(exercise.durationSeconds ?? null, (durationSeconds) => onChange({ durationSeconds }), durationLabel)}</Field> : null}
      </View>
      <View style={styles.toggles}>
        {fields.reps ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => onChange(exercise.repsRange ? { repsRange: false, repsMax: null } : { repsRange: true, repsMax: null })}
            hitSlop={8}
          >
            <Text variant="footnote" color="accentText">
              {exercise.repsRange ? t('programs.singleReps') : t('programs.repsRange')}
            </Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => onChange({ perSet: true, setTargets: expandToSetTargets(exercise) })} testID="per-set-toggle">
          <Text variant="footnote" color="accentText">
            {t('programs.perSet')}
          </Text>
        </Pressable>
      </View>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text variant="caption" color="textTertiary" numberOfLines={1}>
        {label}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  toggles: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  perSet: { gap: 8 },
  setCol: { width: 36, textAlign: 'center' },
  removeCol: { width: 36 },
  content: { paddingTop: 12, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  flex: { flex: 1 },
  weeks: { width: 80 },
  dayChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { gap: 10 },
  exercise: { gap: 8, padding: 10, borderWidth: StyleSheet.hairlineWidth },
  field: { flex: 1, gap: 4 },
  instructions: { minHeight: 40, padding: 8 },
});
