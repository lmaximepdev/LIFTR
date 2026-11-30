import { useQueryClient } from '@tanstack/react-query';
import { Globe, Lock } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Logo } from '@/components/brand/Logo';
import { Button, SegmentedControl, Screen, Text, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { usePreferences, type Units } from '@/features/settings/preferences-store';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/query-client';
import { supabase } from '@/services/supabase/client';
import { useTheme } from '@/theme/ThemeProvider';

export default function OnboardingScreen() {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [units, setUnits] = useState<Units>(usePreferences.getState().units);
  const [isPrivate, setIsPrivate] = useState(false);
  const [saving, setSaving] = useState(false);

  const finish = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const settings = await supabase.from('user_settings').update({ units }).eq('user_id', user.id);
      if (settings.error) throw settings.error;
      const profile = await supabase
        .from('profiles')
        .update({ is_private: isPrivate, onboarded_at: new Date().toISOString() })
        .eq('id', user.id);
      if (profile.error) throw profile.error;
      usePreferences.getState().setUnits(units);
      await queryClient.invalidateQueries({ queryKey: queryKeys.myProfile(user.id) });
    } catch (error) {
      toast.error(t(errorKey(error)));
      setSaving(false);
    }
  };

  const options = [
    { value: false, icon: Globe, title: t('onboarding.publicTitle'), body: t('onboarding.publicBody') },
    { value: true, icon: Lock, title: t('onboarding.privateTitle'), body: t('onboarding.privateBody') },
  ];

  return (
    <Screen scroll contentStyle={styles.content}>
      <Logo size={30} />
      <View style={styles.header}>
        <Text variant="display">{t('onboarding.title')}</Text>
        <Text variant="body" color="textSecondary">
          {t('onboarding.subtitle')}
        </Text>
      </View>

      <View style={styles.block}>
        <Text variant="title3">{t('onboarding.unitsTitle')}</Text>
        <SegmentedControl
          value={units}
          onChange={setUnits}
          options={[
            { value: 'kg', label: t('units.kgLong') },
            { value: 'lb', label: t('units.lbLong') },
          ]}
        />
        <Text variant="footnote" color="textTertiary">
          {t('onboarding.unitsHint')}
        </Text>
      </View>

      <View style={styles.block}>
        <Text variant="title3">{t('onboarding.privacyTitle')}</Text>
        {options.map(({ value, icon: Icon, title, body }) => {
          const selected = isPrivate === value;
          return (
            <Pressable
              key={title}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setIsPrivate(value)}
              style={[
                styles.option,
                {
                  borderRadius: radius.lg,
                  borderColor: selected ? colors.accent : colors.border,
                  backgroundColor: selected ? colors.accentMuted : colors.surface,
                },
              ]}
            >
              <Icon size={22} color={selected ? colors.accentText : colors.textSecondary} />
              <View style={styles.optionText}>
                <Text variant="bodySemibold">{title}</Text>
                <Text variant="footnote" color="textSecondary">
                  {body}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <Button title={t('onboarding.start')} size="lg" fullWidth loading={saving} onPress={finish} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 24, gap: 28 },
  header: { gap: 6 },
  block: { gap: 12 },
  option: { flexDirection: 'row', gap: 14, padding: 16, borderWidth: 1.5, alignItems: 'center' },
  optionText: { flex: 1, gap: 2 },
});
