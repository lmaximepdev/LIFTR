/** États standard : chargement, vide, erreur, squelettes. */
import type { LucideIcon } from 'lucide-react-native';
import { CircleAlert, CloudOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Animated, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { errorKey } from '@/lib/errors';
import { useTheme } from '@/theme/ThemeProvider';

import { Button } from './Button';
import { Text } from './Text';

export function LoadingView({ label }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator color={colors.accentText} size="large" />
      {label ? (
        <Text variant="subhead" color="textSecondary">
          {label}
        </Text>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  message,
  actionLabel,
  onAction,
  compact,
}: {
  icon?: LucideIcon;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, compact && styles.compact]}>
      {Icon ? (
        <View style={[styles.iconCircle, { backgroundColor: colors.accentMuted }]}>
          <Icon size={28} color={colors.accentText} />
        </View>
      ) : null}
      <Text variant="title3" align="center">
        {title}
      </Text>
      {message ? (
        <Text variant="subhead" color="textSecondary" align="center" style={styles.message}>
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} style={styles.action} /> : null}
    </View>
  );
}

export function ErrorState({ error, onRetry, compact }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const key = errorKey(error);
  const Icon = key === 'errors.network' ? CloudOff : CircleAlert;
  return (
    <View style={[styles.center, compact && styles.compact]} accessibilityLiveRegion="polite">
      <View style={[styles.iconCircle, { backgroundColor: colors.dangerMuted }]}>
        <Icon size={26} color={colors.danger} />
      </View>
      <Text variant="subhead" color="textSecondary" align="center" style={styles.message}>
        {t(key)}
      </Text>
      {onRetry ? <Button title={t('common.retry')} variant="secondary" size="sm" onPress={onRetry} /> : null}
    </View>
  );
}

export function Skeleton({ width = '100%', height = 16, radius = 8, style }: { width?: DimensionValue; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const [opacity] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: colors.skeleton, opacity }, style]} />;
}

export function CardSkeleton() {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.cardSkeleton, { backgroundColor: colors.surface, borderRadius: radius.lg, borderColor: colors.border }]}>
      <View style={styles.skeletonHeader}>
        <Skeleton width={40} height={40} radius={20} />
        <View style={{ flex: 1, gap: 6 }}>
          <Skeleton width="45%" height={14} />
          <Skeleton width="30%" height={12} />
        </View>
      </View>
      <Skeleton width="80%" height={14} />
      <Skeleton height={72} radius={12} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  compact: { flex: 0, paddingVertical: 24 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  message: { maxWidth: 320 },
  action: { marginTop: 8 },
  cardSkeleton: { padding: 16, gap: 12, borderWidth: StyleSheet.hairlineWidth },
  skeletonHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
