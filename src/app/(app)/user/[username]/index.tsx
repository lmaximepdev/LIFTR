import { Stack, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileView } from '@/features/social/components/ProfileView';
import { useTheme } from '@/theme/ThemeProvider';

export default function UserProfileScreen() {
  const { colors } = useTheme();
  const { username } = useLocalSearchParams<{ username: string }>();
  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: `@${username}` }} />
      <ProfileView username={username} />
    </SafeAreaView>
  );
}
