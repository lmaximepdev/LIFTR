import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { Button, Screen, Text, TextField } from '@/components/ui';
import { requestPasswordReset } from '@/features/auth/api';
import { forgotSchema, type ForgotValues } from '@/features/auth/schemas';
import { errorKey } from '@/lib/errors';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const [sent, setSent] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setSubmitError(null);
    try {
      await requestPasswordReset(email);
      // Message identique que le compte existe ou non (pas d'énumération des comptes).
      setSent(true);
    } catch (error) {
      setSubmitError(t(errorKey(error)));
    }
  });

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen scroll contentStyle={styles.content}>
        <Text variant="title1">{t('auth.forgotTitle')}</Text>
        <Text variant="body" color="textSecondary">
          {t('auth.forgotBody')}
        </Text>
        <View style={styles.form}>
          <Controller
            control={control}
            name="email"
            render={({ field, fieldState }) => (
              <TextField
                label={t('auth.email')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
              />
            )}
          />
          {sent ? (
            <Text variant="subhead" color="success" accessibilityLiveRegion="polite">
              {t('auth.resetLinkSent')}
            </Text>
          ) : null}
          {submitError ? (
            <Text variant="subhead" color="danger">
              {submitError}
            </Text>
          ) : null}
          <Button title={t('auth.sendResetLink')} size="lg" fullWidth loading={formState.isSubmitting} onPress={() => void onSubmit()} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: 88, gap: 16 },
  form: { gap: 16, marginTop: 8 },
});
