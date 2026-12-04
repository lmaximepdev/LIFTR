/** Saisie d'un bilan : date, poids, masse grasse, tours, note (retour n°16). */
import { format as formatDate, subDays } from 'date-fns';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Camera, ChevronLeft, ChevronRight, ImagePlus, Lock, Trash2, X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, IconButton, LoadingView, Screen, Section, Text, TextField, confirm, toast } from '@/components/ui';
import { NumericInput } from '@/components/ui/NumericInput';
import { useAuth } from '@/features/auth/AuthProvider';
import { useMetricFormatter } from '@/features/body/components/BodyProgress';
import { addCheckinPhoto, deleteCheckinPhoto, MAX_CHECKIN_PHOTOS } from '@/features/body/api';
import { CheckinPhotoStrip } from '@/features/body/components/CheckinPhotos';
import { bodyKeys, useCheckins, useDeleteCheckin, useSaveCheckin } from '@/features/body/hooks';
import { BODY_METRICS, dayTimestamp, isMetricValueValid, type BodyCheckin, type BodyMetricKey, type CheckinPhoto } from '@/features/body/metrics';
import { usePreferences } from '@/features/settings/preferences-store';
import { fromDisplayWeight, toDisplayWeight } from '@/features/training/calc';
import { shortDate } from '@/lib/dates';
import { errorKey } from '@/lib/errors';
import type { LocalMediaFile } from '@/services/media/types';
import { useTheme } from '@/theme/ThemeProvider';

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
  const { colors, radius } = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const [photos, setPhotos] = useState<CheckinPhoto[]>(existing?.photos ?? []);
  const [staged, setStaged] = useState<LocalMediaFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const remaining = MAX_CHECKIN_PHOTOS - photos.length - staged.length;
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
    void (async () => {
      setUploading(true);
      try {
        const id = await save.mutateAsync({ input: { ...input, measured_on: day, notes: notes.trim() || null }, replacingId: existing?.id ?? sameDay?.id });
        // Photos (retour n°30) : envoyées une fois le bilan enregistré.
        let failed = 0;
        for (const file of staged) {
          try {
            await addCheckinPhoto(userId, id, file);
          } catch {
            failed += 1;
          }
        }
        await queryClient.invalidateQueries({ queryKey: bodyKeys.checkins(userId) });
        if (failed > 0) toast.error(t('body.photoUploadFailed', { count: failed }));
        else toast.success(t('body.saved'));
        router.back();
      } catch (error) {
        toast.error(t(errorKey(error)));
      } finally {
        setUploading(false);
      }
    })();
  };

  const pickPhotos = async (source: 'camera' | 'library') => {
    if (remaining <= 0) return;
    const permission = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : { granted: true };
    if (!permission.granted) {
      toast.error(t('body.cameraDenied'));
      return;
    }
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: remaining, quality: 1 });
    if (result.canceled) return;
    const files: LocalMediaFile[] = result.assets.slice(0, remaining).map((a) => ({
      uri: a.uri,
      kind: 'image',
      mimeType: a.mimeType ?? 'image/jpeg',
      width: a.width,
      height: a.height,
      sizeBytes: a.fileSize ?? null,
    }));
    setStaged((prev) => [...prev, ...files]);
  };

  const removeSavedPhoto = async (photo: CheckinPhoto) => {
    const ok = await confirm({ title: t('body.removePhoto'), message: t('body.removePhotoConfirm'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    try {
      await deleteCheckinPhoto(photo);
      setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      await queryClient.invalidateQueries({ queryKey: bodyKeys.checkins(userId) });
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const askDelete = async () => {
    if (!existing) return;
    const ok = await confirm({ title: t('body.deleteConfirm'), message: shortDate(dayTimestamp(existing.measured_on), i18n.language), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (ok) remove.mutate(existing, { onSuccess: () => router.back(), onError: (error) => toast.error(t(errorKey(error))) });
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

      <Section title={t('body.photos')}>
        <Card style={styles.photos}>
          <View style={styles.privacy}>
            <Lock size={14} color={colors.textTertiary} />
            <Text variant="caption" color="textTertiary" style={styles.flex}>
              {t('body.photosPrivacy')}
            </Text>
          </View>
          <CheckinPhotoStrip photos={photos} onRemove={(photo) => void removeSavedPhoto(photo)} />
          {staged.length > 0 ? (
            <View style={styles.staged}>
              {staged.map((file, i) => (
                <View key={file.uri}>
                  <Image source={{ uri: file.uri }} style={[styles.stagedImage, { borderRadius: radius.sm }]} contentFit="cover" />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('body.removePhoto')}
                    onPress={() => setStaged((prev) => prev.filter((_, j) => j !== i))}
                    hitSlop={8}
                    style={[styles.remove, { backgroundColor: colors.overlay }]}
                  >
                    <X size={14} color="#FFFFFF" />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
          <View style={styles.photoButtons}>
            <Button title={t('body.takePhoto')} icon={Camera} size="sm" variant="secondary" disabled={remaining <= 0} onPress={() => void pickPhotos('camera')} />
            <Button title={t('body.choosePhotos')} icon={ImagePlus} size="sm" variant="secondary" disabled={remaining <= 0} onPress={() => void pickPhotos('library')} />
          </View>
          <Text variant="caption" color="textTertiary">
            {t('body.photosLimit', { count: MAX_CHECKIN_PHOTOS })}
          </Text>
        </Card>
      </Section>

      <TextField label={`${t('body.notes')} (${t('common.optional')})`} value={notes} onChangeText={setNotes} placeholder={t('body.notesPlaceholder')} multiline maxLength={1000} />
      <Button title={t('common.save')} size="lg" fullWidth loading={save.isPending || uploading} onPress={submit} testID="body-save" />
      {existing ? <Button title={t('common.delete')} icon={Trash2} variant="danger" fullWidth onPress={() => void askDelete()} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 16 },
  photos: { gap: 12 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  staged: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stagedImage: { width: 76, height: 101 },
  remove: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  photoButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateText: { flex: 1, alignItems: 'center' },
  fields: { gap: 10 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  input: { width: 96 },
  unit: { width: 26 },
});
