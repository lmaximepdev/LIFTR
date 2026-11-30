import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Logo } from '@/components/brand/Logo';
import { Screen, Text } from '@/components/ui';

/** Affiché si la configuration publique (.env) est absente ou dangereuse. */
export function ConfigErrorScreen({ detail }: { detail: string }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <View style={styles.container}>
        <Logo size={36} />
        <Text variant="title2" align="center">
          {t('errors.configTitle')}
        </Text>
        <Text variant="body" color="textSecondary" align="center">
          {t('errors.configBody')}
        </Text>
        <Text variant="footnote" color="textTertiary" align="center">
          {detail}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
});
