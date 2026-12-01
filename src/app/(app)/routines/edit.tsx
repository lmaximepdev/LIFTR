import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ArrowDown, ArrowUp, Flame, Minus, Play, Plus, Trash2 } from 'lucide-react-native';
import { useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { NumericInput } from '@/components/ui/NumericInput';
import { Button, Card, ErrorState, IconButton, LoadingView, Pill, Screen, Text, TextField, confirm, toast } from '@/components/ui';
import { usePreferences } from '@/features/settings/preferences-store';
import { exerciseName } from '@/features/training/api';
import { formatDuration, fromDisplayWeight, toDisplayWeight } from '@/features/training/calc';
import { useEditorStore, type DraftRoutineExercise } from '@/features/training/editor-store';
import { useDeleteTemplate, useLanguage, useSaveTemplate, useTemplates } from '@/features/training/hooks';
import { planFromTemplate, useStartWorkout } from '@/features/training/start';
import { AppError, errorKey } from '@/lib/errors';
import { uuid } from '@/lib/uuid';

export default function RoutineEditorScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const templates = useTemplates();
  const existing = id ? templates.data?.find((tpl) => tpl.id === id) : undefined;
  if (id && !existing) {
    return templates.isLoading ? (
      <LoadingView />
    ) : (
      <ErrorState error={templates.error ?? new AppError('notFound')} onRetry={() => void templates.refetch()} />
    );
  }
  // L'éditeur s'initialise une seule fois avec la routine chargée : un
  // rafraîchissement en arrière-plan n'écrase jamais les modifications en cours.
  return <RoutineEditor key={id ?? 'new'} id={id} existing={existing ?? null} />;
}

type TemplateData = NonNullable<ReturnType<typeof useTemplates>['data']>[number];

function draftRoutine(existing: TemplateData | null, lang: string): DraftRoutineExercise[] {
  if (!existing) return [];
  return existing.template_exercises
    .filter((te) => te.exercise)
    .map((te) => ({
      key: uuid(),
      exercise: {
        id: te.exercise!.id,
        name: exerciseName(te.exercise!, lang),
        trackingType: te.exercise!.tracking_type,
        primaryMuscle: te.exercise!.primary_muscle,
      },
      restSeconds: te.rest_seconds,
      notes: te.notes ?? '',
      isWarmup: !!te.is_warmup,
      sets: (Array.isArray(te.sets) ? (te.sets as { reps?: number | null; weight_kg?: number | null }[]) : []).map((s) => ({
        reps: s.reps ?? null,
        weightKg: s.weight_kg ?? null,
      })),
    }));
}

function RoutineEditor({ id, existing }: { id?: string; existing: TemplateData | null }) {
  const { t } = useTranslation();
  const lang = useLanguage();
  const units = usePreferences((s) => s.units);
  const save = useSaveTemplate();
  const remove = useDeleteTemplate();
  const startWorkout = useStartWorkout();
  const items = useEditorStore((s) => s.routine);
  const [name, setName] = useState(existing?.name ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [initialItems] = useState(() => draftRoutine(existing, lang));

  // Le brouillon partagé avec le sélecteur d'exercices est initialisé avant l'affichage.
  useLayoutEffect(() => {
    useEditorStore.getState().setRoutine(initialItems);
  }, [initialItems]);

  const onSave = async () => {
    if (!name.trim()) {
      toast.error(t('validation.required'));
      return;
    }
    try {
      await save.mutateAsync({
        id,
        name,
        notes,
        exercises: items.map((item) => ({
          exercise_id: item.exercise.id,
          rest_seconds: item.restSeconds,
          notes: item.notes,
          is_warmup: !!item.isWarmup,
          sets: item.sets.map((s) => ({ type: item.isWarmup ? 'warmup' : 'normal', reps: s.reps, weight_kg: s.weightKg })),
        })),
      });
      toast.success(t('common.saved'));
      router.back();
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const onDelete = async () => {
    if (!id) return;
    const ok = await confirm({ title: t('routines.delete'), message: t('routines.deleteConfirm'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    await remove.mutateAsync(id);
    router.back();
  };

  const update = useEditorStore.getState().updateRoutineItem;

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: id ? t('routines.editTitle') : t('routines.newTitle') }} />
      <TextField label={t('routines.name')} value={name} onChangeText={setName} placeholder={t('routines.namePlaceholder')} maxLength={80} />
      <TextField label={`${t('workout.notes')} (${t('common.optional')})`} value={notes} onChangeText={setNotes} multiline maxLength={1000} />

      {items.map((item, index) => (
        <Card key={item.key} style={styles.card}>
          <View style={styles.row}>
            <Text variant="title3" color="accentText" style={styles.flex} numberOfLines={2}>
              {item.exercise.name}
            </Text>
            {item.isWarmup ? <Pill label={t('workout.warmup')} icon={Flame} /> : null}
            {index > 0 ? <IconButton icon={ArrowUp} size={18} accessibilityLabel={t('workout.moveUp')} onPress={() => useEditorStore.getState().moveRoutineItem(item.key, -1)} /> : null}
            {index < items.length - 1 ? (
              <IconButton icon={ArrowDown} size={18} accessibilityLabel={t('workout.moveDown')} onPress={() => useEditorStore.getState().moveRoutineItem(item.key, 1)} />
            ) : null}
            <IconButton icon={Trash2} size={18} color="danger" accessibilityLabel={t('workout.removeExercise')} onPress={() => useEditorStore.getState().removeRoutineItem(item.key)} />
          </View>
          <View style={styles.row}>
            <Text variant="subhead" color="textSecondary" style={styles.flex}>
              {t('workout.restTime')}
            </Text>
            <IconButton icon={Minus} size={16} variant="filled" accessibilityLabel="−15 s" onPress={() => update(item.key, { restSeconds: Math.max(0, (item.restSeconds ?? 0) - 15) })} />
            <Text variant="bodySemibold" tabular style={styles.rest}>
              {formatDuration(item.restSeconds ?? 0)}
            </Text>
            <IconButton icon={Plus} size={16} variant="filled" accessibilityLabel="+15 s" onPress={() => update(item.key, { restSeconds: Math.min(3600, (item.restSeconds ?? 0) + 15) })} />
          </View>
          {item.sets.map((set, setIndex) => (
            <View key={setIndex} style={styles.row}>
              <Text variant="subheadMedium" color="textSecondary" style={styles.setLabel}>
                {setIndex + 1}
              </Text>
              {item.exercise.trackingType !== 'reps_only' && item.exercise.trackingType !== 'duration' ? (
                <NumericInput
                  decimal
                  value={toDisplayWeight(set.weightKg, units)}
                  placeholder={units}
                  accessibilityLabel={`${t('workout.weight')} ${setIndex + 1}`}
                  onChange={(v) => update(item.key, { sets: item.sets.map((s, i) => (i === setIndex ? { ...s, weightKg: fromDisplayWeight(v, units) } : s)) })}
                />
              ) : null}
              <NumericInput
                value={set.reps}
                placeholder={item.exercise.trackingType === 'duration' ? 's' : t('workout.reps')}
                accessibilityLabel={`${t('workout.reps')} ${setIndex + 1}`}
                onChange={(v) => update(item.key, { sets: item.sets.map((s, i) => (i === setIndex ? { ...s, reps: v } : s)) })}
              />
              <IconButton
                icon={Minus}
                size={16}
                accessibilityLabel={t('workout.deleteSet')}
                onPress={() => update(item.key, { sets: item.sets.filter((_, i) => i !== setIndex) })}
              />
            </View>
          ))}
          <Button
            title={t('workout.addSet')}
            icon={Plus}
            size="sm"
            variant="secondary"
            onPress={() => update(item.key, { sets: [...item.sets, item.sets[item.sets.length - 1] ?? { reps: 10, weightKg: null }] })}
          />
        </Card>
      ))}

      <Button title={t('workout.addWarmup')} icon={Flame} variant="secondary" fullWidth onPress={() => router.push('/exercises/picker?mode=routine&warmup=1')} />
      <Button title={t('workout.addExercises')} icon={Plus} variant="secondary" size="lg" fullWidth onPress={() => router.push('/exercises/picker?mode=routine')} />
      <Button title={t('common.save')} size="lg" fullWidth loading={save.isPending} onPress={() => void onSave()} />
      {existing ? (
        <Button
          title={t('training.startRoutine')}
          icon={Play}
          variant="outline"
          fullWidth
          onPress={() => void startWorkout({ title: existing.name, templateId: existing.id, plan: planFromTemplate(existing, lang) })}
        />
      ) : null}
      {id ? <Button title={t('routines.delete')} variant="danger" fullWidth onPress={() => void onDelete()} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 14 },
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  rest: { minWidth: 48, textAlign: 'center' },
  setLabel: { width: 20, textAlign: 'center' },
});
