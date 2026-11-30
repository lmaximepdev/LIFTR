import { router, useLocalSearchParams } from 'expo-router';
import { MailX } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState, LoadingView, Screen } from '@/components/ui';
import { exchangeAuthCode } from '@/features/auth/api';

/** Retour du lien de confirmation d'e-mail : liftr://auth/callback?code=… */
export default function AuthCallbackScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ code?: string; error_description?: string }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    exchangeAuthCode({ code: params.code, error_description: params.error_description })
      .then(() => router.replace('/'))
      .catch(() => setFailed(true));
  }, [params.code, params.error_description]);

  if (!failed) return <LoadingView />;
  return (
    <Screen>
      <EmptyState
        icon={MailX}
        title={t('auth.linkInvalid')}
        message={t('errors.emailNotConfirmed')}
        actionLabel={t('auth.signIn')}
        onAction={() => router.replace('/sign-in')}
      />
    </Screen>
  );
}
