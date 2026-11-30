import { router, Stack } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { ExerciseList } from '@/features/training/components/ExerciseList';
import { useTheme } from '@/theme/ThemeProvider';

export default function ExerciseLibraryScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={['bottom']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: t('exercises.title'),
          headerRight: () => <Button title={t('common.create')} icon={Plus} variant="ghost" size="sm" onPress={() => router.push('/exercises/new')} />,
        }}
      />
      <ExerciseList onPress={(exercise) => router.push(`/exercise/${exercise.id}`)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
