import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, Screen, Text } from '@/components/ui';
import { LEGAL_DOCUMENTS, type LegalDocument } from '@/content/legal';
import { useHeaderOptions } from '@/hooks/useHeaderOptions';

export default function LegalScreen() {
  const { t, i18n } = useTranslation();
  const header = useHeaderOptions();
  const { doc } = useLocalSearchParams<{ doc: LegalDocument }>();
  const lang = i18n.language === 'fr' ? 'fr' : 'en';
  const key: LegalDocument = doc === 'privacy' ? 'privacy' : 'terms';
  const lines = LEGAL_DOCUMENTS[lang][key].split('\n');

  return (
    <>
      <Stack.Screen options={{ ...header, headerShown: true, title: key === 'terms' ? t('settings.terms') : t('settings.privacyPolicy') }} />
      <Screen scroll edges={['bottom']} contentStyle={styles.content}>
        <Card style={styles.warning}>
          <Text variant="footnote" color="warning">
            {t('legal.draftWarning')}
          </Text>
        </Card>
        <View style={styles.body}>
          {lines.map((line, index) =>
            line.startsWith('# ') ? (
              <Text key={index} variant={index === 0 ? 'title2' : 'title3'} accessibilityRole="header" style={styles.heading}>
                {line.slice(2)}
              </Text>
            ) : (
              <Text key={index} variant="subhead" color="textSecondary">
                {line}
              </Text>
            ),
          )}
        </View>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 16 },
  warning: { paddingVertical: 12 },
  body: { gap: 8 },
  heading: { marginTop: 8 },
});
