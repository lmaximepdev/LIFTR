import Constants from 'expo-constants';
import { router, Stack } from 'expo-router';
import { Bell, Database, FileText, GraduationCap, LogOut, Palette, Shield, UserRound } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { Card, Divider, ListRow, Screen, Section, Text, confirm } from '@/components/ui';
import { signOut } from '@/features/auth/api';
import { useMyProfile } from '@/features/auth/AuthProvider';
import { useActiveWorkout } from '@/features/training/active-workout-store';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const me = useMyProfile();

  const onSignOut = async () => {
    const hasWorkout = !!useActiveWorkout.getState().workout;
    const ok = await confirm({
      title: t('auth.signOut'),
      message: hasWorkout ? `${t('auth.signOutConfirm')}\n\n${t('workout.discardConfirm')}` : t('auth.signOutConfirm'),
      confirmLabel: t('auth.signOut'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (ok) await signOut();
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('settings.title') }} />
      <Section>
        <Card padded={false}>
          <ListRow icon={UserRound} title={t('settings.account')} onPress={() => router.push('/settings/account')} />
          <Divider inset={62} />
          <ListRow icon={Palette} title={t('settings.preferences')} onPress={() => router.push('/settings/preferences')} />
          <Divider inset={62} />
          <ListRow icon={Shield} title={t('settings.privacy')} onPress={() => router.push('/settings/privacy')} />
          <Divider inset={62} />
          <ListRow icon={Bell} title={t('settings.notifications')} onPress={() => router.push('/settings/notifications')} />
        </Card>
      </Section>
      <Section>
        <Card padded={false}>
          <ListRow
            icon={GraduationCap}
            title={me.data?.is_coach ? t('settings.coachSpace') : t('settings.becomeCoach')}
            onPress={() => router.push(me.data?.is_coach ? '/coach' : '/coach/profile')}
          />
          <Divider inset={62} />
          <ListRow icon={GraduationCap} title={t('coach.myCoach')} onPress={() => router.push('/coaching')} />
        </Card>
      </Section>
      <Section>
        <Card padded={false}>
          <ListRow icon={Database} title={t('settings.data')} onPress={() => router.push('/settings/data')} />
          <Divider inset={62} />
          <ListRow icon={FileText} title={t('settings.terms')} onPress={() => router.push('/legal/terms')} />
          <Divider inset={62} />
          <ListRow icon={FileText} title={t('settings.privacyPolicy')} onPress={() => router.push('/legal/privacy')} />
          <Divider inset={62} />
          <ListRow icon={FileText} title={t('settings.licenses')} onPress={() => router.push('/settings/licenses')} />
        </Card>
      </Section>
      <Card padded={false}>
        <ListRow icon={LogOut} title={t('auth.signOut')} destructive onPress={() => void onSignOut()} />
      </Card>
      <Text variant="footnote" color="textTertiary" align="center">
        LIFTR · {t('common.version', { version: Constants.expoConfig?.version ?? '1.0.0' })}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { paddingTop: 12, gap: 16 } });
