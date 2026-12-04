/**
 * « Ma progression » dans son propre profil (retour n°25) : courbes des bilans
 * et accès aux statistiques et records. Visible uniquement par soi.
 */
import { router } from 'expo-router';
import { BarChart3, Lock, Plus, Ruler, Trophy } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, ListRow, LoadingView, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';

import { useCheckins } from '../hooks';
import { BodyProgress } from './BodyProgress';
import { CheckinPhotoGallery } from './CheckinPhotos';

export function MyProgress() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { user } = useAuth();
  const checkins = useCheckins(user?.id);
  const list = checkins.data ?? [];

  return (
    <View style={styles.wrap} testID="my-progress">
      <View style={styles.privacy}>
        <Lock size={14} color={colors.textTertiary} />
        <Text variant="caption" color="textTertiary" style={styles.flex}>
          {t('body.privateHint')}
        </Text>
      </View>
      <Button title={t('body.new')} icon={Plus} fullWidth onPress={() => router.push('/body/edit')} />
      {checkins.isLoading ? (
        <LoadingView />
      ) : list.length === 0 ? (
        <EmptyState compact icon={Ruler} title={t('body.empty')} message={t('body.emptyHint')} />
      ) : (
        <>
          <BodyProgress checkins={list} />
          <CheckinPhotoGallery checkins={list} />
          <Button title={t('body.history')} variant="secondary" fullWidth onPress={() => router.push('/body')} />
        </>
      )}
      <Card padded={false}>
        <ListRow icon={BarChart3} title={t('training.stats')} subtitle={t('body.statsHint')} onPress={() => router.push('/stats')} />
        <ListRow icon={Trophy} title={t('training.records')} subtitle={t('body.recordsHint')} onPress={() => router.push('/records')} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
});
