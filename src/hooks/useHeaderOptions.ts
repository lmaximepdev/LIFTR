import type { NativeStackNavigationOptions } from 'expo-router';
import { useMemo } from 'react';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

/** Options d'en-tête natives cohérentes avec le thème LIFTR. */
export function useHeaderOptions(): NativeStackNavigationOptions {
  const { colors } = useTheme();
  return useMemo(
    () => ({
      headerStyle: { backgroundColor: colors.background },
      headerTintColor: colors.text,
      headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 17, color: colors.text },
      headerShadowVisible: false,
      headerBackButtonDisplayMode: 'minimal',
      contentStyle: { backgroundColor: colors.background },
    }),
    [colors],
  );
}
