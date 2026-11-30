import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { Button, Card, ListRow, Screen, Section, TextField, toast } from '@/components/ui';
import { updatePassword } from '@/features/auth/api';
import { useAuth } from '@/features/auth/AuthProvider';
import { resetSchema, type ResetValues } from '@/features/auth/schemas';
import { errorKey } from '@/lib/errors';

export default function AccountSettingsScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { control, handleSubmit, reset, formState } = useForm<ResetValues>({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirm: '' } });

  const onSubmit = handleSubmit(async ({ password }) => {
    try {
      await updatePassword(password);
      reset();
      toast.success(t('auth.passwordUpdated'));
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  });

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('settings.account') }} />
      <Card padded={false}>
        <ListRow title={t('settings.email')} value={user?.email ?? ''} />
      </Card>
      <Section title={t('settings.changePassword')}>
        <Controller
          control={control}
          name="password"
          render={({ field, fieldState }) => (
            <TextField label={t('auth.newPassword')} value={field.value} onChangeText={field.onChange} secureToggle autoComplete="new-password" error={fieldState.error ? t(fieldState.error.message ?? '') : undefined} />
          )}
        />
        <Controller
          control={control}
          name="confirm"
          render={({ field, fieldState }) => (
            <TextField label={t('auth.confirmPassword')} value={field.value} onChangeText={field.onChange} secureToggle autoComplete="new-password" error={fieldState.error ? t(fieldState.error.message ?? '') : undefined} />
          )}
        />
        <Button title={t('auth.updatePassword')} loading={formState.isSubmitting} onPress={() => void onSubmit()} />
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { paddingTop: 12, gap: 20 } });
