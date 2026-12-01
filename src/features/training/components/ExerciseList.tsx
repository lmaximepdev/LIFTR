import { FlashList } from '@shopify/flash-list';
import { Check, Search, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Chip, ChipScroller, EmptyState, ErrorState, LoadingView, Text } from '@/components/ui';
import { useExerciseLibrary } from '@/features/training/hooks';
import { DISCIPLINES, type Discipline, type Exercise, type MuscleGroup } from '@/features/training/types';
import { useTheme } from '@/theme/ThemeProvider';

export const MAIN_MUSCLES: MuscleGroup[] = [
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms',
  'quadriceps', 'hamstrings', 'glutes', 'calves', 'abs',
];

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

interface ExerciseListProps {
  selectable?: boolean;
  selected?: Set<string>;
  onPress: (exercise: Exercise) => void;
  header?: React.ReactNode;
}

/** Liste filtrable de la bibliothèque d'exercices (consultation ou sélection). */
export function ExerciseList({ selectable, selected, onPress, header }: ExerciseListProps) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const library = useExerciseLibrary();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | 'custom' | null>(null);
  const [discipline, setDiscipline] = useState<Discipline | null>(null);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return library.exercises.filter((e) => {
      if (e.isArchived) return false;
      if (muscle === 'custom' && !e.ownerId) return false;
      if (discipline && e.discipline !== discipline) return false;
      if (muscle && muscle !== 'custom' && e.primaryMuscle !== muscle && !e.secondaryMuscles.includes(muscle)) return false;
      return q === '' || normalize(e.name).includes(q);
    });
  }, [library.exercises, query, muscle, discipline]);

  if (library.isLoading) return <LoadingView />;
  if (library.error && library.exercises.length === 0) return <ErrorState error={library.error} onRetry={() => void library.refetch()} />;

  return (
    <View style={styles.flex}>
      <View style={styles.searchWrap}>
        <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.md }]}>
          <Search size={18} color={colors.textTertiary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('exercises.search')}
            placeholderTextColor={colors.textTertiary}
            autoCorrect={false}
            accessibilityLabel={t('exercises.search')}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={() => setQuery('')}>
              <X size={18} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <View style={styles.chips}>
        {/* Retour n°21 : filtre par discipline (musculation, cardio, mobilité…). */}
        <ChipScroller>
          <Chip label={t('disciplines.all')} selected={discipline === null} onPress={() => setDiscipline(null)} />
          {DISCIPLINES.map((d) => (
            <Chip key={d} label={t(`disciplines.${d}`)} selected={discipline === d} onPress={() => setDiscipline(discipline === d ? null : d)} />
          ))}
        </ChipScroller>
      </View>
      <View style={styles.chips}>
        <ChipScroller>
          <Chip label={t('exercises.all')} selected={muscle === null} onPress={() => setMuscle(null)} />
          <Chip label={t('exercises.custom')} selected={muscle === 'custom'} onPress={() => setMuscle('custom')} />
          {MAIN_MUSCLES.map((m) => (
            <Chip key={m} label={t(`muscles.${m}`)} selected={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
          ))}
        </ChipScroller>
      </View>
      <FlashList
        data={filtered}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header ? <View>{header}</View> : null}
        ListEmptyComponent={<EmptyState compact title={t('exercises.noResults')} />}
        renderItem={({ item }) => {
          const isSelected = !!selected?.has(item.id);
          return (
            <Pressable
              accessibilityRole={selectable ? 'checkbox' : 'button'}
              accessibilityState={selectable ? { checked: isSelected } : undefined}
              accessibilityLabel={item.name}
              onPress={() => onPress(item)}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfacePressed }]}
            >
              <View style={[styles.badge, { backgroundColor: isSelected ? colors.accent : colors.surfaceElevated, borderRadius: radius.sm }]}>
                {isSelected ? (
                  <Check size={18} color={colors.onAccent} strokeWidth={3} />
                ) : (
                  <Text variant="caption" color="textSecondary">
                    {t(`muscles.${item.primaryMuscle}`).slice(0, 3).toUpperCase()}
                  </Text>
                )}
              </View>
              <View style={styles.rowText}>
                <Text variant="bodyMedium" numberOfLines={1}>
                  {item.name}
                </Text>
                <Text variant="footnote" color="textSecondary" numberOfLines={1}>
                  {t(`muscles.${item.primaryMuscle}`)} · {t(`equipment.${item.equipment}`)}
                  {item.ownerId ? ` · ${t('exercises.custom')}` : ''}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  searchWrap: { paddingHorizontal: 16, paddingTop: 8 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 46, borderWidth: StyleSheet.hairlineWidth },
  searchInput: { flex: 1, fontSize: 16, fontFamily: 'Inter_400Regular' },
  chips: { paddingVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  badge: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
});
