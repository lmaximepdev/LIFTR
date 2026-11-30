import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Pill, Text } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { useTranslation } from 'react-i18next';

import type { MiniProfile } from '../api';

/** Ligne de liste utilisateur (recherche, abonnés, suggestions…). */
export function UserRow({ user, subtitle, right }: { user: MiniProfile; subtitle?: string; right?: ReactNode }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={user.display_name}
        onPress={() => router.push(`/user/${user.username}`)}
        style={({ pressed }) => [styles.main, pressed && { opacity: 0.7 }]}
      >
        <Avatar path={user.avatar_path} name={user.display_name} size={44} />
        <View style={styles.text}>
          <View style={styles.nameRow}>
            <Text variant="bodySemibold" numberOfLines={1} style={styles.shrink}>
              {user.display_name}
            </Text>
            {user.is_coach ? <Pill label={t('profile.coachBadge')} tone="accent" /> : null}
          </View>
          <Text variant="footnote" color="textSecondary" numberOfLines={1}>
            @{user.username}
            {subtitle ? ` · ${subtitle}` : ''}
          </Text>
        </View>
      </Pressable>
      {right}
      <View style={[styles.separator, { backgroundColor: colors.border }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  separator: { position: 'absolute', left: 72, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
});
