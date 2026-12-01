import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Divider, LoadingView, Screen, Section, SegmentedControl, SwitchRow, Text, toast } from '@/components/ui';
import { useAuth, useMyProfile, useMySettings } from '@/features/auth/AuthProvider';
import { useUpdateProfilePrivacy, useUpdateSettings } from '@/features/settings/hooks';
import { fetchBlocked } from '@/features/social/api';
import { UserRow } from '@/features/social/components/UserRow';
import { useBlockMutation } from '@/features/social/hooks';
import { errorKey } from '@/lib/errors';
import type { Database } from '@/types/database';

type Visibility = Database['public']['Enums']['visibility'];

export default function PrivacySettingsScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const profile = useMyProfile();
  const settings = useMySettings();
  const updateSettings = useUpdateSettings();
  const updateProfile = useUpdateProfilePrivacy();
  const blockMutation = useBlockMutation();
  const blocked = useQuery({ queryKey: ['blocked'], enabled: !!user, queryFn: () => fetchBlocked(user!.id) });

  if (!settings.data || !profile.data) return <LoadingView />;
  const s = settings.data;
  const visibilityOptions = (['public', 'followers', 'private'] as Visibility[]).map((v) => ({ value: v, label: t(`settings.visibility.${v}`) }));
  const onError = (error: unknown) => toast.error(t(errorKey(error)));

  const visibilityRow = (title: string, value: Visibility, key: 'default_post_visibility' | 'workouts_visibility' | 'records_visibility' | 'body_metrics_visibility') => (
    <View style={styles.block}>
      <Text variant="bodyMedium">{title}</Text>
      <SegmentedControl value={value} onChange={(v) => updateSettings.mutate({ [key]: v }, { onError })} options={visibilityOptions} />
    </View>
  );

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('settings.privacy') }} />
      <Card padded={false}>
        <SwitchRow
          title={t('settings.privateAccount')}
          subtitle={t('settings.privateAccountHint')}
          value={profile.data.is_private}
          onValueChange={(v) => updateProfile.mutate({ is_private: v }, { onError })}
        />
      </Card>
      <Card padded={false}>
        {visibilityRow(t('settings.defaultPostVisibility'), s.default_post_visibility, 'default_post_visibility')}
        <Divider inset={16} />
        {visibilityRow(t('settings.workoutsVisibility'), s.workouts_visibility, 'workouts_visibility')}
        <Divider inset={16} />
        {visibilityRow(t('settings.recordsVisibility'), s.records_visibility, 'records_visibility')}
        <Divider inset={16} />
        {visibilityRow(t('settings.bodyMetricsVisibility'), s.body_metrics_visibility, 'body_metrics_visibility')}
      </Card>
      <Card padded={false}>
        <SwitchRow
          title={t('settings.allowComparisons')}
          subtitle={t('settings.allowComparisonsHint')}
          value={s.allow_comparisons}
          onValueChange={(v) => updateSettings.mutate({ allow_comparisons: v }, { onError })}
        />
        <Divider inset={16} />
        <SwitchRow title={t('settings.discoverable')} value={s.discoverable} onValueChange={(v) => updateSettings.mutate({ discoverable: v }, { onError })} />
      </Card>
      <Card style={styles.messagesCard}>
        <Text variant="bodyMedium">{t('settings.messagesFrom')}</Text>
        <SegmentedControl
          value={(s.messages_from ?? 'following') as 'everyone' | 'following' | 'nobody'}
          onChange={(v) => updateSettings.mutate({ messages_from: v }, { onError })}
          options={[
            { value: 'everyone', label: t('settings.messagesFromEveryone') },
            { value: 'following', label: t('settings.messagesFromFollowing') },
            { value: 'nobody', label: t('settings.messagesFromNobody') },
          ]}
        />
        <Text variant="footnote" color="textTertiary">
          {t('settings.messagesFromHint')}
        </Text>
      </Card>
      <Section title={t('settings.blockedUsers')}>
        <Card padded={false}>
          {(blocked.data ?? []).length === 0 ? (
            <Text variant="subhead" color="textSecondary" style={styles.empty}>
              {t('settings.noBlocked')}
            </Text>
          ) : (
            (blocked.data ?? []).map((b) => {
              const u = b.user as unknown as { id: string; username: string; display_name: string; avatar_path: string | null; is_coach: boolean; is_private: boolean } | null;
              return u ? (
                <UserRow
                  key={u.id}
                  user={u}
                  right={
                    <Button
                      title={t('publicProfile.unblock')}
                      size="sm"
                      variant="secondary"
                      onPress={() => blockMutation.mutate({ targetId: u.id, block: false }, { onSuccess: () => void blocked.refetch(), onError })}
                    />
                  }
                />
              ) : null;
            })
          )}
        </Card>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  messagesCard: { gap: 10 },
  content: { paddingTop: 12, gap: 16 },
  block: { padding: 16, gap: 10 },
  empty: { padding: 16 },
});
