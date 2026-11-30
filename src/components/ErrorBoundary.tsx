import type { ErrorBoundaryProps } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Screen, Text } from '@/components/ui';

/** Écran de secours en cas d'erreur de rendu inattendue (jamais d'écran blanc). */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  if (__DEV__) console.error(error);
  return (
    <Screen>
      <View style={styles.container}>
        <Text variant="title2" align="center">
          {t('errors.generic')}
        </Text>
        <Button title={t('common.retry')} onPress={retry} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
});
