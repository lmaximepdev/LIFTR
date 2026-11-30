import { Stack } from 'expo-router';

import { useHeaderOptions } from '@/hooks/useHeaderOptions';

export const unstable_settings = { anchor: 'welcome' };

export default function AuthLayout() {
  const header = useHeaderOptions();
  return (
    <Stack screenOptions={{ ...header, title: '', headerTransparent: true }}>
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="sign-up" />
      <Stack.Screen name="forgot-password" />
    </Stack>
  );
}
