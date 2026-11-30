import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { publicAvatarUrl } from '@/services/media/public-urls';
import { useTheme } from '@/theme/ThemeProvider';

import { Text } from './Text';

interface AvatarProps {
  path?: string | null;
  name?: string | null;
  size?: number;
  ring?: boolean;
}

const HUES = ['#C5F23A', '#5AA9FF', '#FFB347', '#FF7A9C', '#3DDC97', '#B38CFF', '#4FD1C5'];

function initials(name?: string | null) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || '?';
}

function hueFor(name?: string | null) {
  const s = name ?? '';
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return HUES[h % HUES.length];
}

export function Avatar({ path, name, size = 40, ring }: AvatarProps) {
  const { colors } = useTheme();
  const uri = publicAvatarUrl(path);
  const ringStyle = ring ? { borderWidth: 2, borderColor: colors.accent } : null;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={name ?? undefined}
      style={[styles.base, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceElevated }, ringStyle]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          cachePolicy="memory-disk"
          recyclingKey={path ?? undefined}
          transition={150}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
        />
      ) : (
        <Text
          style={{ fontSize: size * 0.38, lineHeight: size * 0.46, color: hueFor(name), fontFamily: 'SpaceGrotesk_700Bold' }}
        >
          {initials(name)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
