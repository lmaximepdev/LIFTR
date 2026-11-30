import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useHeaderOptions } from '@/hooks/useHeaderOptions';

export default function AppLayout() {
  const header = useHeaderOptions();
  const { t } = useTranslation();
  return (
    <Stack screenOptions={header}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="workout/active" options={{ headerShown: false, gestureEnabled: false, animation: 'slide_from_bottom' }} />
      <Stack.Screen name="workout/finish" options={{ title: t('workout.finishTitle'), presentation: 'modal' }} />
      <Stack.Screen name="exercises/picker" options={{ title: t('workout.addExercises'), presentation: 'modal' }} />
      <Stack.Screen name="exercises/new" options={{ title: t('exercises.createCustom'), presentation: 'modal' }} />
    </Stack>
  );
}
