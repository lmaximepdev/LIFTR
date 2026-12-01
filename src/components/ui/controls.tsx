/** Contrôles : Chip, SegmentedControl, ListRow, SwitchRow, Badge, StatTile. */
import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { triggerHaptic } from './Button';
import { Text } from './Text';

export function Chip({
  label,
  selected,
  onPress,
  icon: Icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: LucideIcon;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={() => {
        triggerHaptic('light');
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.chip,
        {
          borderRadius: radius.pill,
          backgroundColor: selected ? colors.accent : pressed ? colors.surfacePressed : colors.surface,
          borderColor: selected ? colors.accent : colors.border,
        },
      ]}
    >
      {Icon ? <Icon size={14} color={selected ? colors.onAccent : colors.textSecondary} /> : null}
      <Text variant="subheadMedium" style={{ color: selected ? colors.onAccent : colors.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipScroller({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {children}
    </ScrollView>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, radius } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.segmented, { backgroundColor: colors.surface, borderRadius: radius.md, borderColor: colors.border }, style]}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) triggerHaptic('light');
              onChange(option.value);
            }}
            style={[styles.segment, { borderRadius: radius.sm, backgroundColor: active ? colors.surfaceElevated : 'transparent' }]}
          >
            <Text variant="subheadMedium" color={active ? 'text' : 'textSecondary'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

interface ListRowProps {
  title: string;
  subtitle?: string;
  value?: string;
  icon?: LucideIcon;
  iconColor?: string;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
  chevron?: boolean;
}

export function ListRow({ title, subtitle, value, icon: Icon, iconColor, left, right, onPress, destructive, chevron = !!onPress }: ListRowProps) {
  const { colors } = useTheme();
  const content = (
    <>
      {left ?? (Icon ? (
        <View style={[styles.rowIcon, { backgroundColor: colors.surfaceElevated }]}>
          <Icon size={18} color={destructive ? colors.danger : iconColor ?? colors.text} />
        </View>
      ) : null)}
      <View style={styles.rowText}>
        <Text variant="bodyMedium" color={destructive ? 'danger' : 'text'} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="footnote" color="textSecondary" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="subhead" color="textSecondary" numberOfLines={1} style={styles.rowValue}>
          {value}
        </Text>
      ) : null}
      {right}
      {chevron ? <ChevronRight size={18} color={colors.textTertiary} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfacePressed }]}
    >
      {content}
    </Pressable>
  );
}

export function SwitchRow({
  title,
  subtitle,
  value,
  onValueChange,
  disabled,
}: {
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessible accessibilityRole="switch" accessibilityState={{ checked: value, disabled }} accessibilityLabel={title}>
      <View style={styles.rowText}>
        <Text variant="bodyMedium">{title}</Text>
        {subtitle ? (
          <Text variant="footnote" color="textSecondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={(v) => {
          triggerHaptic('light');
          onValueChange(v);
        }}
        trackColor={{ true: colors.accent, false: colors.borderStrong }}
        thumbColor="#FFFFFF"
        ios_backgroundColor={colors.borderStrong}
      />
    </View>
  );
}

export function Badge({ count, style }: { count: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  if (count <= 0) return null;
  return (
    <View style={[styles.badge, { backgroundColor: colors.danger }, style]}>
      <Text variant="caption" style={{ color: '#FFFFFF', fontSize: 10, lineHeight: 12 }} tabular>
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
}

export function Pill({ label, tone = 'neutral', icon: Icon }: { label: string; tone?: 'neutral' | 'accent' | 'record' | 'danger'; icon?: LucideIcon }) {
  const { colors, radius } = useTheme();
  const map = {
    neutral: { bg: colors.surfaceElevated, fg: colors.textSecondary },
    accent: { bg: colors.accentMuted, fg: colors.accentText },
    record: { bg: colors.recordMuted, fg: colors.record },
    danger: { bg: colors.dangerMuted, fg: colors.danger },
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: map.bg, borderRadius: radius.pill }]}>
      {Icon ? <Icon size={12} color={map.fg} strokeWidth={2.4} /> : null}
      <Text variant="caption" style={{ color: map.fg }}>
        {label}
      </Text>
    </View>
  );
}

export function StatTile({ label, value, unit, style }: { label: string; value: string; unit?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.stat, style]}>
      <Text variant="caption" color="textSecondary" numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.statValue}>
        <Text variant="stat" tabular numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        {unit ? (
          <Text variant="subheadMedium" color="textSecondary">
            {unit}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 36, borderWidth: StyleSheet.hairlineWidth },
  chipRow: { gap: 8, paddingHorizontal: 16 },
  segmented: { flexDirection: 'row', padding: 4, borderWidth: StyleSheet.hairlineWidth },
  segment: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10 },
  rowIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
  rowValue: { maxWidth: '45%' },
  badge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  stat: { flex: 1, gap: 2 },
  statValue: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
});

export function Checkbox({
  checked,
  onChange,
  label,
  error,
  children,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  error?: string;
  children?: ReactNode;
}) {
  const { colors, radius } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={label}
        onPress={() => {
          triggerHaptic('light');
          onChange(!checked);
        }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 }}
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: radius.xs,
            borderWidth: 2,
            borderColor: error ? colors.danger : checked ? colors.accent : colors.borderStrong,
            backgroundColor: checked ? colors.accent : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {checked ? <CheckMark color={colors.onAccent} /> : null}
        </View>
        <Text variant="subhead" style={{ flex: 1 }}>
          {label}
        </Text>
        {children}
      </Pressable>
      {error ? (
        <Text variant="footnote" color="danger" style={{ marginLeft: 36 }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function CheckMark({ color }: { color: string }) {
  return <Text style={{ color, fontSize: 15, lineHeight: 18, fontFamily: 'Inter_700Bold' }}>✓</Text>;
}
