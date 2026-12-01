import { useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { BadgeCheck, LogOut, Plus, ShieldQuestion, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { NumericInput } from '@/components/ui/NumericInput';
import { Button, Card, Chip, IconButton, LoadingView, Screen, Section, SwitchRow, Text, TextField, confirm, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { addCertification, deleteCertification, deleteCoachProfile, saveCoachProfile } from '@/features/coaching/api';
import { useCoachProfile, useInvalidateCoaching } from '@/features/coaching/hooks';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';
import { useTheme } from '@/theme/ThemeProvider';

const SPECIALTIES = [
  'strength', 'hypertrophy', 'powerlifting', 'bodybuilding', 'weight_loss', 'beginners', 'athletic_performance',
  'mobility', 'calisthenics', 'olympic_weightlifting', 'senior_fitness', 'women_fitness', 'injury_prevention',
] as const;

export default function CoachProfileScreen() {
  const { user } = useAuth();
  const coach = useCoachProfile();
  if (coach.isLoading || !user) return <LoadingView />;
  // Formulaire initialisé une seule fois avec les données chargées : un
  // rafraîchissement en arrière-plan n'écrase jamais la saisie en cours.
  return <CoachProfileForm key={coach.data ? 'edit' : 'new'} userId={user.id} coach={coach.data ?? null} />;
}

type CoachProfileData = NonNullable<ReturnType<typeof useCoachProfile>['data']>;

function CoachProfileForm({ userId, coach }: { userId: string; coach: CoachProfileData | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const invalidateCoaching = useInvalidateCoaching();
  const exists = !!coach;
  const [professionalName, setProfessionalName] = useState(coach?.professional_name ?? '');
  const [headline, setHeadline] = useState(coach?.headline ?? '');
  const [bio, setBio] = useState(coach?.bio ?? '');
  const [specialties, setSpecialties] = useState<string[]>(coach?.specialties ?? []);
  const [experience, setExperience] = useState<number | null>(coach?.experience_years ?? null);
  const [accepting, setAccepting] = useState(coach?.accepting_students ?? true);
  const [saving, setSaving] = useState(false);
  const [cert, setCert] = useState({ name: '', issuer: '', year: null as number | null });

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.coachProfile(userId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.myProfile(userId) }),
      queryClient.invalidateQueries({ queryKey: ['profile'] }),
    ]);

  // Retour n°14 : arrêter d'être coach (fin des suivis côté serveur, profil coach supprimé).
  const stop = async () => {
    const ok = await confirm({
      title: t('coach.stopConfirmTitle'),
      message: t('coach.stopConfirmBody'),
      confirmLabel: t('coach.stop'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteCoachProfile();
      await Promise.all([refresh(), invalidateCoaching()]);
      toast.success(t('coach.stopped'));
      router.dismissTo('/profile');
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveCoachProfile(
        userId,
        {
          professional_name: professionalName.trim() || null,
          headline: headline.trim() || null,
          bio: bio.trim() || null,
          specialties,
          experience_years: experience,
          accepting_students: accepting,
        },
        exists,
      );
      await refresh();
      toast.success(t('common.saved'));
      if (!exists) router.replace('/coach');
    } catch (error) {
      toast.error(t(errorKey(error)));
    } finally {
      setSaving(false);
    }
  };

  const addCert = async () => {
    if (cert.name.trim().length < 2) return toast.error(t('validation.required'));
    try {
      await addCertification(userId, { name: cert.name.trim(), issuer: cert.issuer.trim() || null, year: cert.year });
      setCert({ name: '', issuer: '', year: null });
      await refresh();
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: exists ? t('coach.editProfile') : t('coach.become') }} />
      {!exists ? (
        <Text variant="body" color="textSecondary">
          {t('coach.becomeIntro')}
        </Text>
      ) : null}
      <TextField label={`${t('coach.professionalName')} (${t('common.optional')})`} value={professionalName} onChangeText={setProfessionalName} maxLength={60} />
      <TextField label={t('coach.headline')} value={headline} onChangeText={setHeadline} placeholder={t('coach.headlinePlaceholder')} maxLength={120} />
      <TextField label={t('coach.bio')} value={bio} onChangeText={setBio} multiline maxLength={2000} />
      <Section title={t('coach.specialtiesTitle')}>
        <View style={styles.chips}>
          {SPECIALTIES.map((s) => (
            <Chip
              key={s}
              label={t(`coach.specialties.${s}`)}
              selected={specialties.includes(s)}
              onPress={() => setSpecialties((list) => (list.includes(s) ? list.filter((x) => x !== s) : list.length < 8 ? [...list, s] : list))}
            />
          ))}
        </View>
      </Section>
      <View style={styles.row}>
        <Text variant="bodyMedium" style={styles.flex}>
          {t('coach.experience')}
        </Text>
        <View style={styles.small}>
          <NumericInput value={experience} onChange={(v) => setExperience(v === null ? null : Math.min(70, v))} accessibilityLabel={t('coach.experience')} maxLength={2} />
        </View>
      </View>
      <Card padded={false}>
        <SwitchRow title={t('coach.accepting')} value={accepting} onValueChange={setAccepting} />
      </Card>
      <Button title={exists ? t('common.save') : t('coach.become')} size="lg" fullWidth loading={saving} onPress={() => void save()} />

      {exists ? (
        <Section title={t('coach.certifications')}>
          {(coach?.coach_certifications ?? []).map((c) => (
            <Card key={c.id} style={styles.certRow}>
              {c.verification_status === 'verified' ? <BadgeCheck size={18} color={colors.success} /> : <ShieldQuestion size={18} color={colors.textTertiary} />}
              <View style={styles.flex}>
                <Text variant="subheadMedium">{[c.name, c.issuer, c.year].filter(Boolean).join(' · ')}</Text>
                <Text variant="caption" color={c.verification_status === 'verified' ? 'success' : 'textTertiary'}>
                  {c.verification_status === 'verified' ? t('coach.verified') : t('coach.declared')}
                </Text>
              </View>
              <IconButton
                icon={Trash2}
                size={18}
                color="danger"
                accessibilityLabel={t('common.delete')}
                onPress={() => void deleteCertification(c.id).then(refresh).catch((e) => toast.error(t(errorKey(e))))}
              />
            </Card>
          ))}
          <Card style={styles.certForm}>
            <TextField label={t('coach.certName')} value={cert.name} onChangeText={(name) => setCert((c) => ({ ...c, name }))} maxLength={120} />
            <TextField label={t('coach.certIssuer')} value={cert.issuer} onChangeText={(issuer) => setCert((c) => ({ ...c, issuer }))} maxLength={120} />
            <View style={styles.row}>
              <Text variant="bodyMedium" style={styles.flex}>
                {t('coach.certYear')}
              </Text>
              <View style={styles.small}>
                <NumericInput value={cert.year} onChange={(year) => setCert((c) => ({ ...c, year }))} accessibilityLabel={t('coach.certYear')} maxLength={4} />
              </View>
            </View>
            <Button title={t('coach.addCertification')} icon={Plus} variant="secondary" onPress={() => void addCert()} />
            <Text variant="footnote" color="textTertiary">
              {t('coach.declared')}
            </Text>
          </Card>
        </Section>
      ) : null}

      {exists ? (
        <Section title={t('coach.stopTitle')}>
          <Card style={styles.certForm}>
            <Text variant="subhead" color="textSecondary">
              {t('coach.stopBody')}
            </Text>
            <Button title={t('coach.stop')} icon={LogOut} variant="danger" fullWidth testID="coach-stop" onPress={() => void stop()} />
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  small: { width: 90 },
  certRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  certForm: { gap: 12 },
});
