import { Stack } from 'expo-router';
import { BellRing } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { NumericInput } from '@/components/ui/NumericInput';
import { Button, Card, Chip, Divider, LoadingView, Screen, Section, SwitchRow, Text, toast } from '@/components/ui';
import { useMySettings } from '@/features/auth/AuthProvider';
import { useUpdateSettings } from '@/features/settings/hooks';
import { useReminders } from '@/features/settings/reminders-store';
import { errorKey } from '@/lib/errors';
import { applyTrainingReminders, hasNotificationPermission, requestNotificationPermission } from '@/services/notifications/local';
import { pushAvailability, registerForPush } from '@/services/notifications/push';

const CATEGORIES = ['social', 'comments', 'coaching', 'programs', 'challenges', 'friend_activity'] as const;

export default function NotificationSettingsScreen() {
  const { t } = useTranslation();
  const settings = useMySettings();
  const updateSettings = useUpdateSettings();
  const reminders = useReminders();
  const [permission, setPermission] = useState<boolean | null>(null);
  const availability = pushAvailability();
  const weekdays = t('programs.weekdays', { returnObjects: true }) as string[];

  useEffect(() => {
    void hasNotificationPermission().then(setPermission);
  }, []);

  if (!settings.data) return <LoadingView />;
  const prefs = (settings.data.push_preferences ?? {}) as Record<string, boolean>;

  const enablePush = async () => {
    try {
      const result = await registerForPush(true);
      setPermission(result === 'registered');
      if (result === 'denied') toast.error(t('notificationSettings.denied'));
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  };

  const updateReminders = async (patch: Partial<typeof reminders>) => {
    reminders.update(patch);
    const next = { ...useReminders.getState(), ...patch };
    if (next.enabled && !(await requestNotificationPermission())) {
      reminders.update({ enabled: false });
      toast.error(t('notificationSettings.denied'));
      return;
    }
    await applyTrainingReminders(next, { title: t('notificationSettings.reminderTitle'), body: t('notificationSettings.reminderBody') }).catch((e) => toast.error(t(errorKey(e))));
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('settings.notifications') }} />
      <Section title={t('notificationSettings.pushTitle')}>
        <Text variant="footnote" color="textSecondary">
          {t('notificationSettings.pushHint')}
        </Text>
        {availability !== 'available' ? (
          <Card>
            <Text variant="subhead" color="textSecondary">
              {t('notificationSettings.unavailable')}
            </Text>
          </Card>
        ) : permission === false ? (
          <Button title={t('notificationSettings.enable')} icon={BellRing} onPress={() => void enablePush()} />
        ) : null}
        <Card padded={false}>
          {CATEGORIES.map((category, index) => (
            <View key={category}>
              {index > 0 ? <Divider inset={16} /> : null}
              <SwitchRow
                title={t(`notificationSettings.categories.${category}`)}
                value={prefs[category] !== false && !(category === 'friend_activity' && prefs[category] === undefined)}
                onValueChange={(value) => updateSettings.mutate({ push_preferences: { ...prefs, [category]: value } })}
              />
            </View>
          ))}
        </Card>
      </Section>

      <Section title={t('notificationSettings.remindersTitle')}>
        <Text variant="footnote" color="textSecondary">
          {t('notificationSettings.remindersHint')}
        </Text>
        <Card padded={false}>
          <SwitchRow title={t('notificationSettings.reminderEnabled')} value={reminders.enabled} onValueChange={(enabled) => void updateReminders({ enabled })} />
          {reminders.enabled ? (
            <View style={styles.reminderBody}>
              <View style={styles.days}>
                {weekdays.map((label, index) => {
                  const day = index + 1;
                  const selected = reminders.weekdays.includes(day);
                  return (
                    <Chip
                      key={label}
                      label={label.slice(0, 3)}
                      selected={selected}
                      onPress={() => void updateReminders({ weekdays: selected ? reminders.weekdays.filter((d) => d !== day) : [...reminders.weekdays, day].sort() })}
                    />
                  );
                })}
              </View>
              <View style={styles.time}>
                <Text variant="bodyMedium" style={styles.flex}>
                  {t('notificationSettings.reminderTime')}
                </Text>
                <View style={styles.timeInput}>
                  <NumericInput value={reminders.hour} onChange={(v) => void updateReminders({ hour: Math.min(23, Math.max(0, v ?? 0)) })} accessibilityLabel="h" maxLength={2} />
                </View>
                <Text variant="bodySemibold">:</Text>
                <View style={styles.timeInput}>
                  <NumericInput value={reminders.minute} onChange={(v) => void updateReminders({ minute: Math.min(59, Math.max(0, v ?? 0)) })} accessibilityLabel="min" maxLength={2} />
                </View>
              </View>
            </View>
          ) : null}
        </Card>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 20 },
  reminderBody: { padding: 16, gap: 14 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  time: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timeInput: { width: 64 },
  flex: { flex: 1 },
});
