/** Saisie d'un bilan : date, poids, masse grasse, tours, note (retour n°16). */
import { format as formatDate, subDays } from 'date-fns';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Card, IconButton, LoadingView, Screen, Section, Text, TextField, confirm, toast } from '@/components/ui';
import { NumericInput } from '@/components/ui/NumericInput';
import { useAuth } from '@/features/auth/AuthProvider';
import { useMetricFormatter } from '@/features/body/components/BodyProgress';
import { useCheckins, useDeleteCheckin, useSaveCheckin } from '@/features/body/hooks';
import { BODY_METRICS, dayTimestamp, isMetricValueValid, type BodyCheckin, type BodyMetricKey } from '@/features/body/metrics';
import { usePreferences } from '@/features/settings/preferences-store';
import { fromDisplayWeight, toDisplayWeight } from '@/features/training/calc';
import { shortDate } from '@/lib/dates';
import { errorKey } from '@/lib/errors';

const today = () => formatDate(new Date(), 'yyyy-MM-dd');

export default function EditCheckinScreen() {
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const checkins = useCheckins(user?.id);
  if (id && checkins.isLoading) return <LoadingView />;
  const existing = id ? (checkins.data ?? []).find((c) => c.id === id) ?? null : null;
  return <CheckinForm key={existing?.id ?? 'new'} existing={existing} others={checkins.data ?? []} />;
}

function CheckinForm({ existing, others }: { existing: BodyCheckin | null; others: BodyCheckin[] }) {
  const { t, i18n } = useTranslation();
  const units = usePreferences((s) => s.units);
  const { unitOf } = useMetricFormatter();
  const save = useSaveCheckin();
  const remove = useDeleteCheckin();
  const [day, setDay] = useState(existing?.measured_on ?? today());
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [values, setValues] = useState<Record<BodyMetricKey, number | null>>(() =>
    Object.fromEntries(
      BODY_METRICS.map((m) => {
        const raw = existing?.[m.key] ?? null;
        return [m.key, raw === null ? null : m.key === 'bodyweight_kg' ? toDisplayWeight(Number(raw), units) : Number(raw)];
      }),
    ) as Record<BodyMetricKey, number | null>,
  );
  const sameDay = others.find((c) => c.measured_on === day && c.id !== existing?.id);

  const shift = (days: number) => {
    const next = formatDate(subDays(new Date(dayTimestamp(day)), -days), 'yyyy-MM-dd');
    if (next <= today()) setDay(next);
  };

  const submit = () => {
    const input = Object.fromEntries(
      BODY_METRICS.map((m) => [m.key, m.key === 'bodyweight_kg' ? fromDisplayWeight(values[m.key], units) : values[m.key]]),
    ) as Record<BodyMetricKey, number | null>;
    if (Object.values(input).every((v) => v === null)) {
      toast.error(t('body.atLeastOne'));
      return;
    }
    const invalid = BODY_METRICS.find((m) => !isMetricValueValid(m.key, input[m.key]));
    if (invalid) {
      toast.error(t('body.outOfRange', { field: t(`body.metrics.${invalid.key}`) }));
      return;
    }
    save.mutate(
      { input: { ...input, measured_on: day, notes: notes.trim() || null }, replacingId: existing?.id ?? sameDay?.id },
      {
        onSuccess: () => {
          toast.success(t('body.saved'));
          router.back();
        },
        onError: (error) => toast.error(t(errorKey(error))),
      },
    );
  };

  const askDelete = async () => {
    if (!existing) return;
    const ok = await confirm({ title: t('body.deleteConfirm'), message: shortDate(dayTimestamp(existing.measured_on), i18n.language), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (ok) remove.mutate(existing.id, { onSuccess: () => router.back(), onError: (error) => toast.error(t(errorKey(error))) });
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: existing ? t('body.edit') : t('body.new') }} />
      <Card style={styles.dateRow}>
        <IconButton icon={ChevronLeft} accessibilityLabel={t('body.previousDay')} onPress={() => shift(-1)} />
        <View style={styles.dateText}>
          <Text variant="caption" color="textSecondary">
            {t('body.date')}
          </Text>
          <Text variant="bodySemibold">{day === today() ? t('common.today') : shortDate(dayTimestamp(day), i18n.language)}</Text>
        </View>
        <IconButton icon={ChevronRight} accessibilityLabel={t('body.nextDay')} disabled={day >= today()} onPress={() => shift(1)} />
      </Card>
      {sameDay && !existing ? (
        <Text variant="footnote" color="warning">
          {t('body.sameDayHint')}
        </Text>
      ) : null}

      <Section title={t('body.measurements')}>
        <Card style={styles.fields}>
          {BODY_METRICS.map((m) => (
            <View key={m.key} style={styles.fieldRow}>
              <Text variant="bodyMedium" style={styles.flex}>
                {t(`body.metrics.${m.key}`)}
              </Text>
              <View style={styles.input}>
                <NumericInput
                  decimal
                  value={values[m.key]}
                  onChange={(v) => setValues((prev) => ({ ...prev, [m.key]: v }))}
                  placeholder={unitOf(m.key)}
                  accessibilityLabel={`${t(`body.metrics.${m.key}`)} (${unitOf(m.key)})`}
                />
              </View>
              <Text variant="footnote" color="textTertiary" style={styles.unit}>
                {unitOf(m.key)}
              </Text>
            </View>
          ))}
        </Card>
        <Text variant="footnote" color="textTertiary">
          {t('body.howTo')}
        </Text>
      </Section>

      <TextField label={`${t('body.notes')} (${t('common.optional')})`} value={notes} onChangeText={setNotes} placeholder={t('body.notesPlaceholder')} multiline maxLength={1000} />
      <Button title={t('common.save')} size="lg" fullWidth loading={save.isPending} onPress={submit} testID="body-save" />
      {existing ? <Button title={t('common.delete')} icon={Trash2} variant="danger" fullWidth onPress={() => void askDelete()} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 16 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateText: { flex: 1, alignItems: 'center' },
  fields: { gap: 10 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  input: { width: 96 },
  unit: { width: 26 },
});
