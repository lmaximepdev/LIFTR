/**
 * Feuille « Ressenti de la série » (RPE 0–10), proposée après chaque série
 * validée (désactivable) et modifiable en touchant le RPE d'une série.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Sheet, Text, toast } from '@/components/ui';
import { usePreferences } from '@/features/settings/preferences-store';
import { useTheme } from '@/theme/ThemeProvider';

import { useActiveWorkout } from '../active-workout-store';
import { describeRpe, RPE_VALUES, rpeTone, useRpePrompt, type RpeTarget } from '../rpe';

export function RpeSheet() {
  const target = useRpePrompt((s) => s.target);
  const close = useRpePrompt((s) => s.close);
  const { t } = useTranslation();
  return (
    <Sheet visible={!!target} onClose={close} title={t('rpe.title')}>
      {target ? <RpeForm key={`${target.exerciseId}:${target.setId}`} target={target} onDone={close} /> : null}
    </Sheet>
  );
}

function RpeForm({ target, onDone }: { target: RpeTarget; onDone: () => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [value, setValue] = useState<number | null>(target.current);
  const description = value === null ? null : describeRpe(value);

  const save = (rpe: number | null) => {
    useActiveWorkout.getState().updateSet(target.exerciseId, target.setId, { rpe });
    onDone();
  };

  const stopAsking = () => {
    usePreferences.getState().setAskRpe(false);
    toast.info(t('rpe.disabled'));
    onDone();
  };

  return (
    <View style={styles.body}>
      <Text variant="subhead" color="textSecondary">
        {t('rpe.subtitle', { exercise: target.exerciseName, set: target.setLabel })}
      </Text>
      <View style={styles.grid}>
        {RPE_VALUES.map((rpe) => {
          const selected = value === rpe;
          const tone = colors[rpeTone(rpe)];
          return (
            <Pressable
              key={rpe}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`RPE ${rpe}`}
              onPress={() => (selected ? save(rpe) : setValue(rpe))}
              style={[
                styles.value,
                { borderRadius: radius.md, borderColor: selected ? tone : colors.border, backgroundColor: selected ? `${tone}33` : colors.surfaceElevated },
              ]}
            >
              <Text variant="title3" tabular style={{ color: selected ? tone : colors.text }}>
                {rpe}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.scale}>
        <Text variant="caption" color="textTertiary">
          {t('rpe.scaleLow')}
        </Text>
        <Text variant="caption" color="textTertiary">
          {t('rpe.scaleHigh')}
        </Text>
      </View>
      <Text variant="bodyMedium" align="center" style={styles.description}>
        {description ? `RPE ${value} · ${t(description.key, { count: 'count' in description ? description.count : 0 })}` : t('rpe.hint')}
      </Text>
      <Button title={t('common.save')} size="lg" fullWidth disabled={value === null} onPress={() => save(value)} />
      <View style={styles.secondary}>
        {target.current !== null ? <Button title={t('rpe.clear')} variant="ghost" size="sm" onPress={() => save(null)} /> : <Button title={t('rpe.skip')} variant="ghost" size="sm" onPress={onDone} />}
        <Button title={t('rpe.dontAsk')} variant="ghost" size="sm" onPress={stopAsking} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14, paddingHorizontal: 20, paddingBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  value: { width: 52, height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  scale: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  description: { minHeight: 23 },
  secondary: { flexDirection: 'row', justifyContent: 'space-between' },
});
