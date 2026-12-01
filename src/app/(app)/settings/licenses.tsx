/** Licences open source des éléments tiers intégrés à l'interface (mention exigée par la licence MIT). */
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { Card, Screen, Text } from '@/components/ui';
import { THIRD_PARTY_LICENSES } from '@/features/settings/third-party-licenses';

export default function LicensesScreen() {
  const { t } = useTranslation();
  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('settings.licenses') }} />
      {THIRD_PARTY_LICENSES.map((item) => (
        <Card key={item.name} style={styles.card}>
          <Text variant="bodySemibold">
            {item.name} {item.version} · {item.license}
          </Text>
          <Text variant="footnote" color="textSecondary">
            {item.usage}
          </Text>
          <Text variant="caption" color="textTertiary">
            {item.text}
          </Text>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 12 },
  card: { gap: 8 },
});
