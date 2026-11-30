import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Chip, ChipScroller, Screen, Text, TextField, toast } from '@/components/ui';
import { MAIN_MUSCLES } from '@/features/training/components/ExerciseList';
import { useCreateCustomExercise } from '@/features/training/hooks';
import type { Equipment, MuscleGroup, TrackingType } from '@/features/training/types';
import { errorKey } from '@/lib/errors';

const EQUIPMENT: Equipment[] = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'smith_machine', 'ez_bar', 'other'];
const TRACKING: TrackingType[] = ['weight_reps', 'reps_only', 'weighted_bodyweight', 'assisted_bodyweight', 'duration'];
const ALL_MUSCLES: MuscleGroup[] = [...MAIN_MUSCLES, 'traps', 'lower_back', 'adductors', 'full_body', 'cardio'];

export default function NewExerciseScreen() {
  const { t } = useTranslation();
  const create = useCreateCustomExercise();
  const [name, setName] = useState('');
  const [primary, setPrimary] = useState<MuscleGroup | null>(null);
  const [secondary, setSecondary] = useState<MuscleGroup[]>([]);
  const [equipment, setEquipment] = useState<Equipment>('barbell');
  const [tracking, setTracking] = useState<TrackingType>('weight_reps');
  const [description, setDescription] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const save = async () => {
    setSubmitted(true);
    if (!name.trim() || !primary) return;
    try {
      await create.mutateAsync({
        name,
        primaryMuscle: primary,
        secondaryMuscles: secondary.filter((m) => m !== primary),
        equipment,
        trackingType: tracking,
        description,
      });
      toast.success(t('common.saved'));
      router.back();
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  return (
    <Screen scroll edges={['bottom']} padded={false} contentStyle={styles.content}>
      <View style={styles.padded}>
        <TextField
          label={t('exercises.name')}
          value={name}
          onChangeText={setName}
          maxLength={80}
          error={submitted && !name.trim() ? t('validation.required') : undefined}
        />
      </View>
      <Group title={t('exercises.primaryMuscle')} error={submitted && !primary ? t('validation.required') : undefined}>
        {ALL_MUSCLES.map((m) => (
          <Chip key={m} label={t(`muscles.${m}`)} selected={primary === m} onPress={() => setPrimary(m)} />
        ))}
      </Group>
      <Group title={t('exercises.secondaryMuscles')}>
        {ALL_MUSCLES.filter((m) => m !== primary).map((m) => (
          <Chip
            key={m}
            label={t(`muscles.${m}`)}
            selected={secondary.includes(m)}
            onPress={() => setSecondary((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]))}
          />
        ))}
      </Group>
      <Group title={t('exercises.equipment')}>
        {EQUIPMENT.map((e) => (
          <Chip key={e} label={t(`equipment.${e}`)} selected={equipment === e} onPress={() => setEquipment(e)} />
        ))}
      </Group>
      <Group title={t('exercises.trackingType')}>
        {TRACKING.map((tt) => (
          <Chip key={tt} label={t(`tracking.${tt}`)} selected={tracking === tt} onPress={() => setTracking(tt)} />
        ))}
      </Group>
      <View style={styles.padded}>
        <TextField label={`${t('exercises.description')} (${t('common.optional')})`} value={description} onChangeText={setDescription} multiline maxLength={2000} />
        <Button title={t('common.save')} size="lg" fullWidth loading={create.isPending} onPress={() => void save()} />
      </View>
    </Screen>
  );
}

function Group({ title, error, children }: { title: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Text variant="subheadMedium" color="textSecondary" style={styles.groupTitle}>
        {title}
      </Text>
      <ChipScroller>{children}</ChipScroller>
      {error ? (
        <Text variant="footnote" color="danger" style={styles.groupTitle}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 16, gap: 20 },
  padded: { paddingHorizontal: 16, gap: 16 },
  group: { gap: 8 },
  groupTitle: { paddingHorizontal: 16 },
});
