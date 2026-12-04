import { Check, Gauge, Trophy } from 'lucide-react-native';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { NumericInput } from '@/components/ui/NumericInput';
import { Text } from '@/components/ui/Text';
import { triggerHaptic } from '@/components/ui/Button';
import { fromDisplayWeight, toDisplayWeight, formatDuration, isLivePersonalRecord, type KnownBests } from '@/features/training/calc';
import { formatRpe, rpeTone } from '@/features/training/rpe';
import type { ActiveSet, PreviousSet, TrackingType } from '@/features/training/types';
import { useTheme } from '@/theme/ThemeProvider';
import { layout } from '@/theme/tokens';

interface SetRowProps {
  set: ActiveSet;
  label: string;
  tracking: TrackingType;
  units: 'kg' | 'lb';
  previous?: PreviousSet;
  bests?: KnownBests;
  onChange: (patch: Partial<ActiveSet>) => void;
  onToggle: (fallback: Partial<Pick<ActiveSet, 'weightKg' | 'reps' | 'durationSeconds'>>) => void;
  onOpenMenu: () => void;
  /** Noter / modifier le ressenti (RPE) d'une série validée. */
  onEditRpe?: () => void;
  /** Cardio : durée saisie en minutes (convertie en secondes), sinon en secondes. */
  durationInMinutes?: boolean;
}

export function previousLabel(previous: PreviousSet | undefined, tracking: TrackingType, units: 'kg' | 'lb'): string {
  if (!previous) return '–';
  if (tracking === 'duration') return previous.duration_seconds ? formatDuration(previous.duration_seconds) : '–';
  const weight = toDisplayWeight(previous.weight_kg, units);
  if (tracking === 'reps_only') return previous.reps ? `${previous.reps}` : '–';
  if (weight === null || (tracking !== 'weight_reps' && weight === 0)) return previous.reps ? `${previous.reps}` : '–';
  const sign = tracking === 'weighted_bodyweight' ? '+' : tracking === 'assisted_bodyweight' ? '-' : '';
  return `${sign}${weight}×${previous.reps ?? '–'}`;
}

export const SetRow = memo(function SetRow({ set, label, tracking, units, previous, bests, onChange, onToggle, onOpenMenu, onEditRpe, durationInMinutes = false }: SetRowProps) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const showWeight = tracking === 'weight_reps' || tracking === 'weighted_bodyweight' || tracking === 'assisted_bodyweight';
  const showReps = tracking !== 'duration';
  const isPr = set.completed && isLivePersonalRecord(set, tracking, bests);

  const weightPlaceholder =
    toDisplayWeight(set.targetWeightKg ?? previous?.weight_kg ?? null, units)?.toString() ?? (tracking === 'weight_reps' ? units : '0');
  const repsPlaceholder =
    set.targetRepsMin && set.targetRepsMax && set.targetRepsMax !== set.targetRepsMin
      ? `${set.targetRepsMin}-${set.targetRepsMax}`
      : String(set.targetRepsMin ?? previous?.reps ?? '');

  const toggle = () => {
    triggerHaptic(set.completed ? 'light' : 'medium');
    onToggle({
      weightKg: previous?.weight_kg ?? null,
      reps: previous?.reps ?? null,
      durationSeconds: previous?.duration_seconds ?? null,
    });
  };

  const rpe = formatRpe(set.rpe);
  return (
    <View style={{ backgroundColor: set.completed ? colors.accentMuted : 'transparent', borderRadius: radius.sm }}>
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('workout.set')} ${label}, ${t('workout.setType')}`}
        onPress={onOpenMenu}
        hitSlop={layout.hitSlop}
        style={styles.setCell}
      >
        <Text variant="subheadMedium" color={set.setType === 'warmup' ? 'warning' : set.setType === 'normal' ? 'text' : 'info'} tabular>
          {label}
        </Text>
        {isPr ? <Trophy size={12} color={colors.record} accessibilityLabel={t('workout.pr')} /> : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('workout.previous')} ${previousLabel(previous, tracking, units)}`}
        onPress={() => {
          if (!previous) return;
          onChange({ weightKg: previous.weight_kg, reps: previous.reps, durationSeconds: previous.duration_seconds });
        }}
        style={styles.previousCell}
      >
        <Text variant="footnote" color="textTertiary" numberOfLines={1} tabular>
          {previousLabel(previous, tracking, units)}
        </Text>
      </Pressable>
      {showWeight ? (
        <NumericInput
          decimal
          value={toDisplayWeight(set.weightKg, units)}
          onChange={(v) => onChange({ weightKg: fromDisplayWeight(v, units) })}
          placeholder={weightPlaceholder}
          accessibilityLabel={`${t('workout.weight')} ${units}, ${t('workout.set')} ${label}`}
          completed={set.completed}
        />
      ) : null}
      {showReps ? (
        <NumericInput
          value={set.reps}
          onChange={(v) => onChange({ reps: v })}
          placeholder={repsPlaceholder}
          accessibilityLabel={`${t('workout.reps')}, ${t('workout.set')} ${label}`}
          completed={set.completed}
          maxLength={4}
        />
      ) : (
        durationInMinutes ? (
          <NumericInput
            decimal
            value={set.durationSeconds === null ? null : Math.round((set.durationSeconds / 60) * 100) / 100}
            onChange={(v) => onChange({ durationSeconds: v === null ? null : Math.round(v * 60) })}
            placeholder={(set.targetDurationSeconds ?? previous?.duration_seconds) ? String(Math.round(((set.targetDurationSeconds ?? previous?.duration_seconds ?? 0) / 60) * 10) / 10) : 'min'}
            accessibilityLabel={`${t('workout.time')} (min), ${t('workout.set')} ${label}`}
            completed={set.completed}
            maxLength={5}
          />
        ) : (
          <NumericInput
            value={set.durationSeconds}
            onChange={(v) => onChange({ durationSeconds: v })}
            placeholder={(set.targetDurationSeconds ?? previous?.duration_seconds) ? String(set.targetDurationSeconds ?? previous?.duration_seconds) : 's'}
            accessibilityLabel={`${t('workout.time')} (s), ${t('workout.set')} ${label}`}
            completed={set.completed}
            maxLength={5}
          />
        )
      )}
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: set.completed }}
        accessibilityLabel={`${t('workout.set')} ${label}`}
        onPress={toggle}
        hitSlop={layout.hitSlop}
        style={[
          styles.check,
          { borderRadius: radius.sm, backgroundColor: set.completed ? colors.accent : colors.surfaceElevated },
        ]}
      >
        <Check size={20} color={set.completed ? colors.onAccent : colors.textTertiary} strokeWidth={3} />
      </Pressable>
    </View>
    {set.completed && onEditRpe ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={rpe ? `RPE ${rpe}, ${t('rpe.edit')}` : t('rpe.add')}
        onPress={onEditRpe}
        hitSlop={6}
        style={styles.rpeLine}
      >
        <Gauge size={13} color={rpe ? colors[rpeTone(Number(set.rpe))] : colors.textTertiary} />
        <Text variant="caption" color={rpe ? 'textSecondary' : 'textTertiary'}>
          {rpe ? `RPE ${rpe}` : t('rpe.add')}
        </Text>
      </Pressable>
    ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 4 },
  setCell: { width: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  previousCell: { width: 64, alignItems: 'center' },
  check: { width: 44, height: 40, alignItems: 'center', justifyContent: 'center' },
  rpeLine: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end', paddingHorizontal: 8, paddingBottom: 4 },
});
