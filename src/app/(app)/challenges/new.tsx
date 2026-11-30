import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { NumericInput } from '@/components/ui/NumericInput';
import { Button, Card, Chip, ChipScroller, Screen, Section, SegmentedControl, Sheet, Text, TextField, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { createChallenge, fetchMutualFollows, type ChallengeMetric } from '@/features/challenges/api';
import { ExerciseList } from '@/features/training/components/ExerciseList';
import type { Exercise } from '@/features/training/types';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';

const METRICS: ChallengeMetric[] = ['workout_count', 'total_volume_kg', 'exercise_reps', 'weekly_consistency'];
const DURATIONS = [7, 14, 30];

export default function NewChallengeScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [scope, setScope] = useState<'friends' | 'individual'>('friends');
  const [title, setTitle] = useState('');
  const [metric, setMetric] = useState<ChallengeMetric>('workout_count');
  const [target, setTarget] = useState<number | null>(8);
  const [weekly, setWeekly] = useState<number | null>(3);
  const [days, setDays] = useState(14);
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [picking, setPicking] = useState(false);
  const [invited, setInvited] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const friends = useQuery({ queryKey: ['mutual-follows'], enabled: !!user && scope === 'friends', queryFn: () => fetchMutualFollows(user!.id) });

  const save = async () => {
    if (title.trim().length < 3 || !target || target <= 0) return toast.error(t('validation.required'));
    if (metric === 'exercise_reps' && !exercise) return toast.error(t('video.exercise'));
    setSaving(true);
    try {
      const id = await createChallenge({
        scope,
        title: title.trim(),
        metric,
        target_value: target,
        exercise_id: metric === 'exercise_reps' ? exercise?.id : null,
        weekly_target: metric === 'weekly_consistency' ? weekly ?? 3 : null,
        ends_at: new Date(Date.now() + days * 86400000).toISOString(),
        invite_user_ids: scope === 'friends' ? invited : [],
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.challenges });
      toast.success(t('challenges.created'));
      router.replace(`/challenges/${id}`);
    } catch (error) {
      toast.error(t(errorKey(error)));
      setSaving(false);
    }
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('challenges.create') }} />
      <SegmentedControl
        value={scope}
        onChange={setScope}
        options={[
          { value: 'friends', label: t('challenges.scope.friends') },
          { value: 'individual', label: t('challenges.scope.individual') },
        ]}
      />
      <TextField label={t('challenges.titleLabel')} value={title} onChangeText={setTitle} maxLength={80} />
      <Section title={t('challenges.target')}>
        <ChipScroller>
          {METRICS.map((m) => (
            <Chip key={m} label={t(`challenges.metric.${m}`)} selected={metric === m} onPress={() => setMetric(m)} />
          ))}
        </ChipScroller>
        <View style={styles.row}>
          <Text variant="bodyMedium" style={styles.flex}>
            {t(`challenges.metric.${metric}`)}
          </Text>
          <View style={styles.small}>
            <NumericInput value={target} onChange={setTarget} accessibilityLabel={t('challenges.target')} maxLength={7} />
          </View>
        </View>
        {metric === 'weekly_consistency' ? (
          <View style={styles.row}>
            <Text variant="bodyMedium" style={styles.flex}>
              {t('units.workouts', { count: weekly ?? 3 })} / {t('units.weekShort')}
            </Text>
            <View style={styles.small}>
              <NumericInput value={weekly} onChange={(v) => setWeekly(v === null ? null : Math.min(6, Math.max(1, v)))} accessibilityLabel="weekly" maxLength={1} />
            </View>
          </View>
        ) : null}
        {metric === 'exercise_reps' ? <Button title={exercise?.name ?? t('video.exercise')} variant="outline" onPress={() => setPicking(true)} /> : null}
      </Section>
      <Section title={t('challenges.duration')}>
        <SegmentedControl value={String(days)} onChange={(v) => setDays(Number(v))} options={DURATIONS.map((d) => ({ value: String(d), label: `${d} j` }))} />
      </Section>
      {scope === 'friends' ? (
        <Section title={t('challenges.inviteFriends')}>
          <Card padded={false} style={styles.friends}>
            {(friends.data ?? []).length === 0 ? (
              <Text variant="subhead" color="textSecondary" style={styles.empty}>
                {t('explore.noResults')}
              </Text>
            ) : (
              <View style={styles.chips}>
                {(friends.data ?? []).map((f) => (
                  <Chip
                    key={f.id}
                    label={f.display_name}
                    selected={invited.includes(f.id)}
                    onPress={() => setInvited((list) => (list.includes(f.id) ? list.filter((x) => x !== f.id) : [...list, f.id]))}
                  />
                ))}
              </View>
            )}
          </Card>
        </Section>
      ) : null}
      <Text variant="footnote" color="textTertiary">
        {t('challenges.healthNote')}
      </Text>
      <Button title={t('common.create')} size="lg" fullWidth loading={saving} onPress={() => void save()} />
      <Sheet visible={picking} onClose={() => setPicking(false)} title={t('video.exercise')}>
        <View style={styles.sheetList}>
          <ExerciseList
            onPress={(e) => {
              setExercise(e);
              setPicking(false);
            }}
          />
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  small: { width: 100 },
  friends: { padding: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  empty: { padding: 4 },
  sheetList: { height: 480 },
});
