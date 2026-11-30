/**
 * Champ numérique compact pour la saisie en séance : sélection du contenu au
 * focus, clavier numérique, accepte « , » ou « . », valeur indicative en
 * placeholder (performance précédente / objectif).
 */
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { parseDecimal, parseInteger } from '@/features/training/calc';
import { useTheme } from '@/theme/ThemeProvider';

interface NumericInputProps {
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder?: string;
  decimal?: boolean;
  accessibilityLabel: string;
  completed?: boolean;
  maxLength?: number;
}

const format = (value: number | null, decimal: boolean) => {
  if (value === null || value === undefined) return '';
  if (!decimal) return String(Math.round(value));
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
};

export function NumericInput({ value, onChange, placeholder, decimal = false, accessibilityLabel, completed, maxLength = 6 }: NumericInputProps) {
  const { colors, typography, radius } = useTheme();
  const [text, setText] = useState(format(value, decimal));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(format(value, decimal));
  }, [value, decimal, focused]);

  return (
    <TextInput
      value={text}
      onChangeText={(next) => {
        const cleaned = decimal ? next.replace(/[^0-9.,]/g, '') : next.replace(/[^0-9]/g, '');
        setText(cleaned);
        onChange(decimal ? parseDecimal(cleaned) : parseInteger(cleaned));
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setText(format(value, decimal));
      }}
      placeholder={placeholder}
      placeholderTextColor={colors.textTertiary}
      keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
      selectTextOnFocus
      maxLength={maxLength}
      accessibilityLabel={accessibilityLabel}
      returnKeyType="done"
      style={[
        typography.bodySemibold,
        styles.input,
        {
          color: colors.text,
          borderRadius: radius.sm,
          backgroundColor: completed ? 'transparent' : colors.surfaceElevated,
          borderColor: focused ? colors.accentText : 'transparent',
          fontVariant: ['tabular-nums'],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  input: { flex: 1, height: 40, textAlign: 'center', borderWidth: 1.5, paddingHorizontal: 4, minWidth: 52 },
});
