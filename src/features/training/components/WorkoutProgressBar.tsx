/** Barre d'avancement de la séance en cours : se remplit à chaque série validée (retour n°20). */
import { Check } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

import { workoutProgressPercent } from '../calc';

export function WorkoutProgressBar({ completedSets, totalSets }: { completedSets: number; totalSets: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const percent = workoutProgressPercent({ completedSets, totalSets });
  const done = percent === 100;
  return (
    <View
      style={styles.row}
      accessibilityRole="progressbar"
      accessibilityLabel={t('workout.progressLabel')}
      accessibilityValue={{ min: 0, max: 100, now: percent, text: `${percent} %` }}
      testID="workout-progress"
    >
      <View style={[styles.track, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: done ? colors.success : colors.accent }]} />
      </View>
      <View style={styles.label}>
        {done ? <Check size={14} color={colors.success} strokeWidth={3} /> : null}
        <Text variant="footnote" tabular style={{ color: done ? colors.success : colors.accentText }}>
          {percent} %
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8 },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  fill: { height: '100%', borderRadius: 4 },
  label: { minWidth: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
});
