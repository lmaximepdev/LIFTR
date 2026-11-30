import { zodResolver } from '@hookform/resolvers/zod';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { Button, Screen, Text, TextField } from '@/components/ui';
import { signIn } from '@/features/auth/api';
import { signInSchema, type SignInValues } from '@/features/auth/schemas';
import { errorKey } from '@/lib/errors';

export default function SignInScreen() {
  const { t } = useTranslation();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await signIn(values.email, values.password);
      // La navigation est gérée par la garde du layout racine.
    } catch (error) {
      setSubmitError(t(errorKey(error)));
    }
  });

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen scroll contentStyle={styles.content}>
        <Text variant="display">{t('auth.signIn')}</Text>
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
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                returnKeyType="next"
              />
            )}
          />
          <Controller
            control={control}
            name="password"
            render={({ field, fieldState }) => (
              <TextField
                label={t('auth.password')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={fieldState.error ? t(fieldState.error.message ?? '') : undefined}
                secureToggle
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={() => void onSubmit()}
              />
            )}
          />
          <Link href="/forgot-password" style={styles.forgot}>
            <Text variant="subheadMedium" color="accentText">
              {t('auth.forgotPassword')}
            </Text>
          </Link>
          {submitError ? (
            <Text variant="subhead" color="danger" accessibilityLiveRegion="polite">
              {submitError}
            </Text>
          ) : null}
          <Button title={t('auth.signIn')} size="lg" loading={formState.isSubmitting} onPress={() => void onSubmit()} fullWidth />
        </View>
        <View style={styles.footer}>
          <Text variant="subhead" color="textSecondary">
            {t('auth.noAccount')}
          </Text>
          <Button title={t('auth.signUp')} variant="ghost" size="sm" onPress={() => router.replace('/sign-up')} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: 88, gap: 28 },
  form: { gap: 16 },
  forgot: { alignSelf: 'flex-end' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
});
