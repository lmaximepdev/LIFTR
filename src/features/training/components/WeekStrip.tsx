/**
 * Les 7 jours de la semaine : jours prévus (programme), jours déjà réalisés (validés ✓) et aujourd'hui.
 */
import { Check } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

export function WeekStrip({ planned, done, today }: { planned: Set<number>; done: Set<number>; today: number }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const short = t('programs.weekdaysShort', { returnObjects: true }) as string[];
  const long = t('programs.weekdays', { returnObjects: true }) as string[];
  return (
    <View style={styles.week} testID="week-strip">
      {short.map((label, index) => {
        const weekday = index + 1;
        const isDone = done.has(weekday);
        const isPlanned = planned.has(weekday);
        const isToday = weekday === today;
        const state = isDone ? t('training.dayDone') : isPlanned ? t('training.dayPlanned') : t('training.dayFree');
        return (
          <View
            key={weekday}
            accessible
            accessibilityLabel={`${long[index] ?? label}${isToday ? ` (${t('common.today')})` : ''} : ${state}`}
            testID={isDone ? `week-day-done-${weekday}` : `week-day-${weekday}`}
            style={[
              styles.day,
              {
                borderRadius: radius.sm,
                backgroundColor: isDone ? colors.accent : isPlanned ? colors.accentMuted : colors.surfaceElevated,
                borderColor: isToday ? colors.accentText : 'transparent',
              },
            ]}
          >
            <Text variant="caption" style={{ color: isDone ? colors.onAccent : isPlanned ? colors.accentText : colors.textTertiary }}>
              {label}
            </Text>
            {isDone ? <Check size={13} color={colors.onAccent} strokeWidth={3} /> : <View style={styles.iconSpace} />}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', gap: 6, marginVertical: 12 },
  day: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 6, borderWidth: 1.5 },
  iconSpace: { height: 13 },
});
