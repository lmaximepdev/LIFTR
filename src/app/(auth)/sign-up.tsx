import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { CircleCheck, CircleX, MailCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { Button, Checkbox, EmptyState, Screen, Text, TextField } from '@/components/ui';
import { LEGAL } from '@/constants/legal';
import { isUsernameAvailable, signUp } from '@/features/auth/api';
import { signUpSchema, USERNAME_REGEX, type SignUpValues } from '@/features/auth/schemas';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { errorKey } from '@/lib/errors';
import { useTheme } from '@/theme/ThemeProvider';

type Availability = 'idle' | 'checking' | 'available' | 'taken';

export default function SignUpScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [availability, setAvailability] = useState<Availability>('idle');

  const { control, handleSubmit, formState, watch, setError } = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { email: '', password: '', username: '', displayName: '', acceptTerms: false as never, acceptPrivacy: false as never, ageConfirmed: false as never },
  });

  const username = useDebouncedValue((watch('username') ?? '').trim().toLowerCase(), 400);
  useEffect(() => {
    let cancelled = false;
    if (!USERNAME_REGEX.test(username)) {
      setAvailability('idle');
      return;
    }
    setAvailability('checking');
    isUsernameAvailable(username)
      .then((ok) => !cancelled && setAvailability(ok ? 'available' : 'taken'))
      .catch(() => !cancelled && setAvailability('idle'));
    return () => {
      cancelled = true;
    };
  }, [username]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    if (availability === 'taken') {
      setError('username', { message: 'errors.usernameTaken' });
      return;
    }
    try {
      const { needsConfirmation } = await signUp({
        email: values.email,
        password: values.password,
        username: values.username,
        displayName: values.displayName,
      });
      if (needsConfirmation) setConfirmationEmail(values.email.trim());
    } catch (error) {
      setSubmitError(t(errorKey(error)));
    }
  });

  if (confirmationEmail) {
    return (
      <Screen>
        <EmptyState
          icon={MailCheck}
          title={t('auth.checkEmailTitle')}
          message={t('auth.checkEmailBody', { email: confirmationEmail })}
          actionLabel={t('auth.signIn')}
          onAction={() => router.replace('/sign-in')}
        />
      </Screen>
    );
  }

  const availabilityAccessory =
    availability === 'checking' ? (
      <ActivityIndicator size="small" color={colors.textSecondary} />
    ) : availability === 'available' ? (
      <CircleCheck size={20} color={colors.success} accessibilityLabel={t('auth.usernameAvailable')} />
    ) : availability === 'taken' ? (
      <CircleX size={20} color={colors.danger} accessibilityLabel={t('auth.usernameUnavailable')} />
    ) : null;

  const fieldError = (message?: string) => (message ? t(message) : undefined);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen scroll contentStyle={styles.content}>
        <Text variant="display">{t('auth.signUp')}</Text>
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
                error={fieldError(fieldState.error?.message)}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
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
                error={fieldError(fieldState.error?.message)}
                hint={t('validation.passwordMin')}
                secureToggle
                autoComplete="new-password"
                textContentType="newPassword"
              />
            )}
          />
          <Controller
            control={control}
            name="username"
            render={({ field, fieldState }) => (
              <TextField
                label={t('auth.username')}
                value={field.value}
                onChangeText={(v) => field.onChange(v.toLowerCase().replace(/\s/g, ''))}
                onBlur={field.onBlur}
                error={
                  fieldError(fieldState.error?.message) ?? (availability === 'taken' ? t('errors.usernameTaken') : undefined)
                }
                hint={availability === 'available' ? t('auth.usernameAvailable') : t('validation.usernameFormat')}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username-new"
                right={availabilityAccessory}
                maxLength={30}
              />
            )}
          />
          <Controller
            control={control}
            name="displayName"
            render={({ field, fieldState }) => (
              <TextField
                label={t('auth.displayName')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={fieldError(fieldState.error?.message)}
                autoComplete="name"
                textContentType="name"
                maxLength={50}
              />
            )}
          />
          <View style={styles.consents}>
            <Controller
              control={control}
              name="acceptTerms"
              render={({ field, fieldState }) => (
                <Checkbox checked={!!field.value} onChange={field.onChange} label={t('auth.acceptTerms')} error={fieldError(fieldState.error?.message)}>
                  <Button title={t('auth.readTerms')} variant="ghost" size="sm" onPress={() => router.push('/legal/terms')} />
                </Checkbox>
              )}
            />
            <Controller
              control={control}
              name="acceptPrivacy"
              render={({ field, fieldState }) => (
                <Checkbox checked={!!field.value} onChange={field.onChange} label={t('auth.acceptPrivacy')} error={fieldError(fieldState.error?.message)}>
                  <Button title={t('auth.readPrivacy')} variant="ghost" size="sm" onPress={() => router.push('/legal/privacy')} />
                </Checkbox>
              )}
            />
            <Controller
              control={control}
              name="ageConfirmed"
              render={({ field, fieldState }) => (
                <Checkbox
                  checked={!!field.value}
                  onChange={field.onChange}
                  label={t('auth.ageConfirm', { age: LEGAL.minimumAge })}
                  error={fieldError(fieldState.error?.message)}
                />
              )}
            />
          </View>
          {submitError ? (
            <Text variant="subhead" color="danger" accessibilityLiveRegion="polite">
              {submitError}
            </Text>
          ) : null}
          <Button title={t('auth.signUp')} size="lg" loading={formState.isSubmitting} onPress={() => void onSubmit()} fullWidth />
        </View>
        <View style={styles.footer}>
          <Text variant="subhead" color="textSecondary">
            {t('auth.haveAccount')}
          </Text>
          <Button title={t('auth.signIn')} variant="ghost" size="sm" onPress={() => router.replace('/sign-in')} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: 88, gap: 24 },
  form: { gap: 16 },
  consents: { gap: 4, marginTop: 4 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
});
