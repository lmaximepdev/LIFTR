import { Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { NumericInput } from '@/components/ui/NumericInput';
import { Button, Card, Divider, ListRow, Screen, Section, SegmentedControl, SwitchRow, Text, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useUpdateSettings } from '@/features/settings/hooks';
import { usePreferences, type LanguagePreference } from '@/features/settings/preferences-store';
import { upsertBodyweight } from '@/features/training/api';
import { formatDuration, formatWeight, fromDisplayWeight } from '@/features/training/calc';
import { useBodyweight } from '@/features/training/hooks';
import { resolveLanguage } from '@/lib/i18n';
import { errorKey } from '@/lib/errors';
import type { ThemePreference } from '@/theme/tokens';

const REST_OPTIONS = [60, 90, 120, 180];

export default function PreferencesScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const prefs = usePreferences();
  const updateSettings = useUpdateSettings();
  const bodyweight = useBodyweight();
  const [weightInput, setWeightInput] = useState<number | null>(null);

  const setUnits = (units: 'kg' | 'lb') => {
    prefs.setUnits(units);
    updateSettings.mutate({ units });
  };
  const setTheme = (theme: ThemePreference) => {
    prefs.setTheme(theme);
    updateSettings.mutate({ theme });
  };
  const setLanguage = (language: LanguagePreference) => {
    prefs.setLanguage(language);
    updateSettings.mutate({ locale: language === 'system' ? resolveLanguage('system') : language });
  };

  const saveBodyweight = async () => {
    const kg = fromDisplayWeight(weightInput, prefs.units);
    if (!kg || kg < 20 || kg > 400 || !user) return toast.error(t('validation.number'));
    try {
      await upsertBodyweight(user.id, new Date().toISOString().slice(0, 10), kg);
      setWeightInput(null);
      await bodyweight.refetch();
      toast.success(t('common.saved'));
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const latest = bodyweight.data?.[0];
  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('settings.preferences') }} />
      <Section title={t('settings.units')}>
        <SegmentedControl value={prefs.units} onChange={setUnits} options={[{ value: 'kg', label: t('units.kgLong') }, { value: 'lb', label: t('units.lbLong') }]} />
      </Section>
      <Section title={t('settings.theme')}>
        <SegmentedControl
          value={prefs.theme}
          onChange={setTheme}
          options={[
            { value: 'system', label: t('settings.themeSystem') },
            { value: 'dark', label: t('settings.themeDark') },
            { value: 'light', label: t('settings.themeLight') },
          ]}
        />
      </Section>
      <Section title={t('settings.language')}>
        <SegmentedControl
          value={prefs.language}
          onChange={setLanguage}
          options={[
            { value: 'system', label: t('settings.languageSystem') },
            { value: 'fr', label: 'Français' },
            { value: 'en', label: 'English' },
          ]}
        />
      </Section>
      <Section title={t('settings.bodyFigure')}>
        <SegmentedControl
          value={prefs.bodyFigure}
          onChange={prefs.setBodyFigure}
          options={[
            { value: 'male', label: t('settings.bodyFigureMale') },
            { value: 'female', label: t('settings.bodyFigureFemale') },
          ]}
        />
      </Section>

      <Section title={t('settings.workoutSection')}>
        <Card padded={false}>
          <View style={styles.restRow}>
            <Text variant="bodyMedium">{t('settings.defaultRest')}</Text>
            <SegmentedControl
              value={String(prefs.defaultRestSeconds)}
              onChange={(v) => prefs.setDefaultRestSeconds(Number(v))}
              options={REST_OPTIONS.map((s) => ({ value: String(s), label: formatDuration(s) }))}
            />
          </View>
          <Divider inset={16} />
          <SwitchRow title={t('settings.autoRest')} value={prefs.autoStartRestTimer} onValueChange={prefs.setAutoStartRestTimer} />
          <Divider inset={16} />
          <SwitchRow title={t('settings.askRpe')} subtitle={t('settings.askRpeHint')} value={prefs.askRpe} onValueChange={prefs.setAskRpe} />
          <Divider inset={16} />
          <SwitchRow title={t('settings.keepAwake')} value={prefs.keepScreenAwake} onValueChange={prefs.setKeepScreenAwake} />
          <Divider inset={16} />
          <SwitchRow title={t('settings.haptics')} value={prefs.haptics} onValueChange={prefs.setHaptics} />
        </Card>
      </Section>
      <Section title={t('settings.bodyweight')}>
        <Card style={styles.bodyweight}>
          {latest ? <ListRow title={latest.measured_on} value={formatWeight(latest.bodyweight_kg, prefs.units)} /> : null}
          <View style={styles.bodyweightRow}>
            <NumericInput decimal value={weightInput} onChange={setWeightInput} placeholder={prefs.units} accessibilityLabel={t('settings.bodyweight')} />
            <Button title={t('common.save')} size="sm" onPress={() => void saveBodyweight()} />
          </View>
          <Text variant="footnote" color="textTertiary">
            {t('settings.bodyweightHint')}
          </Text>
        </Card>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 20 },
  restRow: { padding: 16, gap: 10 },
  bodyweight: { gap: 10 },
  bodyweightRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
