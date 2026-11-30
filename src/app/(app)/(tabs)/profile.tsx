import { SafeAreaView } from 'react-native-safe-area-context';

import { LoadingView } from '@/components/ui';
import { useMyProfile } from '@/features/auth/AuthProvider';
import { ProfileView } from '@/features/social/components/ProfileView';
import { useTheme } from '@/theme/ThemeProvider';

export default function MyProfileScreen() {
  const { colors } = useTheme();
  const me = useMyProfile();
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      {me.data ? <ProfileView username={me.data.username} /> : <LoadingView />}
    </SafeAreaView>
  );
}
