import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { KeyRound } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, EmptyState, LoadingView, Screen, Text, TextField, toast } from '@/components/ui';
import { exchangeAuthCode, updatePassword } from '@/features/auth/api';
import { useAuth } from '@/features/auth/AuthProvider';
import { resetSchema, type ResetValues } from '@/features/auth/schemas';
import { errorKey } from '@/lib/errors';

/** Ouvert depuis le lien « mot de passe oublié » : liftr://reset-password?code=… */
export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ code?: string; error_description?: string }>();
  const { session } = useAuth();
  const [state, setState] = useState<'exchanging' | 'ready' | 'invalid'>(session && !params.code ? 'ready' : 'exchanging');
  const { control, handleSubmit, formState } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirm: '' },
  });

  useEffect(() => {
    if (state !== 'exchanging') return;
    exchangeAuthCode({ code: params.code, error_description: params.error_description })
      .then(() => setState('ready'))
      .catch(() => setState('invalid'));
  }, [params.code, params.error_description, state]);

  const onSubmit = handleSubmit(async ({ password }) => {
    try {
      await updatePassword(password);
      toast.success(t('auth.passwordUpdated'));
      router.replace('/');
    } catch (error) {
      toast.error(t(errorKey(error)));
    }
  });

  if (state === 'exchanging') return <LoadingView />;
  if (state === 'invalid') {
    return (
      <Screen>
        <EmptyState icon={KeyRound} title={t('auth.linkInvalid')} actionLabel={t('auth.forgotTitle')} onAction={() => router.replace('/forgot-password')} />
      </Screen>
    );
  }

  return (
    <Screen scroll contentStyle={styles.content}>
      <Text variant="title1">{t('auth.newPasswordTitle')}</Text>
      <View style={styles.form}>
        <Controller
          control={control}
          name="password"
          render={({ field, fieldState }) => (
            <TextField
              label={t('auth.newPassword')}
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
              secureToggle
              autoComplete="new-password"
              textContentType="newPassword"
            />
          )}
        />
        <Controller
          control={control}
          name="confirm"
          render={({ field, fieldState }) => (
            <TextField
              label={t('auth.confirmPassword')}
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
              secureToggle
              autoComplete="new-password"
            />
          )}
        />
        <Button title={t('auth.updatePassword')} size="lg" fullWidth loading={formState.isSubmitting} onPress={() => void onSubmit()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 48, gap: 20 },
  form: { gap: 16 },
});
