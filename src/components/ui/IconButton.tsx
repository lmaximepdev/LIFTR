import type { LucideIcon } from 'lucide-react-native';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/tokens';
import { layout } from '@/theme/tokens';

import { triggerHaptic } from './Button';

export interface IconButtonProps extends Omit<PressableProps, 'style'> {
  icon: LucideIcon;
  /** Obligatoire pour l'accessibilité (lecteurs d'écran). */
  accessibilityLabel: string;
  size?: number;
  color?: keyof ThemeColors;
  variant?: 'plain' | 'filled' | 'accent';
  filled?: boolean;
  style?: StyleProp<ViewStyle>;
  haptic?: boolean;
}

export function IconButton({
  icon: Icon,
  size = 22,
  color = 'text',
  variant = 'plain',
  filled,
  style,
  haptic = false,
  onPress,
  ...rest
}: IconButtonProps) {
  const { colors } = useTheme();
  const dimension = size + 18;
  const background = variant === 'accent' ? colors.accent : variant === 'filled' ? colors.surfaceElevated : 'transparent';
  const tint = variant === 'accent' ? colors.onAccent : colors[color];
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={layout.hitSlop}
      onPress={(event) => {
        if (haptic) triggerHaptic('light');
        onPress?.(event);
      }}
      style={({ pressed }) => [
        {
          width: dimension,
          height: dimension,
          borderRadius: dimension / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? colors.surfacePressed : background,
          opacity: rest.disabled ? 0.4 : 1,
        },
        style,
      ]}
      {...rest}
    >
      <Icon size={size} color={tint} strokeWidth={2} fill={filled ? tint : 'transparent'} />
    </Pressable>
  );
}
