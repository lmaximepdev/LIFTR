import { File, Paths } from 'expo-file-system';
import { Stack } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { Download, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet } from 'react-native';

import { Button, Card, Screen, Section, Text, TextField, toast } from '@/components/ui';
import { deleteAccount } from '@/features/auth/api';
import { errorKey } from '@/lib/errors';
import { supabase } from '@/services/supabase/client';

/** RGPD : portabilité (export JSON) et droit à l'effacement (suppression définitive). */
export default function DataSettingsScreen() {
  const { t } = useTranslation();
  const [exporting, setExporting] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [deleting, setDeleting] = useState(false);

  const exportData = async () => {
    setExporting(true);
    try {
      const { data, error } = await supabase.rpc('export_my_data');
      if (error) throw error;
      const json = JSON.stringify(data, null, 2);
      const name = `liftr-export-${new Date().toISOString().slice(0, 10)}.json`;
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        const file = new File(Paths.cache, name);
        if (file.exists) file.delete();
        file.create();
        file.write(json);
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: t('settings.exportData') });
      }
      toast.success(t('settings.exportReady'));
    } catch (error) {
      toast.error(t(errorKey(error)));
    } finally {
      setExporting(false);
    }
  };

  const remove = async () => {
    if (confirmWord.trim().toUpperCase() !== t('settings.deleteConfirmWord')) return;
    setDeleting(true);
    try {
      await deleteAccount();
      toast.success(t('settings.accountDeleted'));
    } catch (error) {
      setDeleting(false);
      toast.error(t(errorKey(error)));
    }
  };

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen options={{ title: t('settings.data') }} />
      <Section title={t('settings.exportData')}>
        <Card style={styles.card}>
          <Text variant="subhead" color="textSecondary">
            {t('settings.exportHint')}
          </Text>
          <Button title={t('settings.exportData')} icon={Download} variant="secondary" loading={exporting} onPress={() => void exportData()} />
        </Card>
      </Section>
      <Section title={t('settings.deleteAccount')}>
        <Card style={styles.card}>
          <Text variant="subhead" color="textSecondary">
            {t('settings.deleteAccountHint')}
          </Text>
          <Text variant="subheadMedium">{t('settings.deleteConfirmBody')}</Text>
          <TextField value={confirmWord} onChangeText={setConfirmWord} autoCapitalize="characters" placeholder={t('settings.deleteConfirmWord')} accessibilityLabel={t('settings.deleteConfirmTitle')} />
          <Button
            title={t('settings.deleteAccount')}
            icon={Trash2}
            variant="danger"
            loading={deleting}
            disabled={confirmWord.trim().toUpperCase() !== t('settings.deleteConfirmWord')}
            onPress={() => void remove()}
          />
        </Card>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { paddingTop: 12, gap: 20 }, card: { gap: 12 } });
