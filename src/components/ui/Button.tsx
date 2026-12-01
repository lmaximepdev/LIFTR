import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { usePreferences } from '@/features/settings/preferences-store';
import { useTheme } from '@/theme/ThemeProvider';

import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'tinted';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  haptic?: boolean;
}

const HEIGHT: Record<ButtonSize, number> = { sm: 36, md: 48, lg: 56 };

export function triggerHaptic(style: 'light' | 'medium' | 'success' | 'warning' = 'light') {
  if (Platform.OS === 'web' || !usePreferences.getState().haptics) return;
  if (style === 'success') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else if (style === 'warning') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  else void Haptics.impactAsync(style === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
}

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  fullWidth,
  disabled,
  style,
  haptic = true,
  onPress,
  ...rest
}: ButtonProps) {
  const { colors, radius } = useTheme();
  const isDisabled = disabled || loading;

  const palette = {
    primary: { bg: colors.accent, pressed: colors.accentPressed, fg: colors.onAccent, border: 'transparent' },
    secondary: { bg: colors.surfaceElevated, pressed: colors.surfacePressed, fg: colors.text, border: colors.border },
    outline: { bg: 'transparent', pressed: colors.surfacePressed, fg: colors.text, border: colors.borderStrong },
    ghost: { bg: 'transparent', pressed: colors.surfacePressed, fg: colors.accentText, border: 'transparent' },
    danger: { bg: colors.dangerMuted, pressed: colors.surfacePressed, fg: colors.danger, border: 'transparent' },
    // Action importante mais secondaire : fond légèrement teinté, texte et contour d'accent.
    tinted: { bg: colors.accentMuted, pressed: colors.surfacePressed, fg: colors.accentText, border: colors.accentText },
  }[variant];

  const iconSize = size === 'sm' ? 16 : 18;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={(event) => {
        if (haptic) triggerHaptic('light');
        onPress?.(event);
      }}
      style={({ pressed }) => [
        styles.base,
        {
          height: HEIGHT[size],
          paddingHorizontal: size === 'sm' ? 14 : 20,
          borderRadius: size === 'sm' ? radius.sm : radius.md,
          backgroundColor: pressed ? palette.pressed : palette.bg,
          borderColor: palette.border,
          opacity: isDisabled && !loading ? 0.45 : 1,
          alignSelf: fullWidth ? 'stretch' : 'auto',
        },
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <View style={styles.content}>
          {Icon ? <Icon size={iconSize} color={palette.fg} strokeWidth={2.2} /> : null}
          <Text variant={size === 'sm' ? 'subheadMedium' : 'bodySemibold'} style={{ color: palette.fg }} numberOfLines={1}>
            {title}
          </Text>
          {IconRight ? <IconRight size={iconSize} color={palette.fg} strokeWidth={2.2} /> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
