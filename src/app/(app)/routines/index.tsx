import { router, Stack } from 'expo-router';
import { ListChecks, Play, Plus } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, ErrorState, LoadingView, Screen, Text } from '@/components/ui';
import { exerciseName } from '@/features/training/api';
import { useLanguage, useTemplates } from '@/features/training/hooks';
import { planFromTemplate, useStartWorkout } from '@/features/training/start';
import { relativeTime } from '@/lib/dates';

export default function RoutinesScreen() {
  const { t, i18n } = useTranslation();
  const lang = useLanguage();
  const templates = useTemplates();
  const startWorkout = useStartWorkout();

  if (templates.isLoading) return <LoadingView />;
  if (templates.error) return <ErrorState error={templates.error} onRetry={() => void templates.refetch()} />;

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Stack.Screen
        options={{
          title: t('training.routines'),
          headerRight: () => <Button title={t('common.create')} icon={Plus} variant="ghost" size="sm" onPress={() => router.push('/routines/edit')} />,
        }}
      />
      {(templates.data ?? []).length === 0 ? (
        <EmptyState icon={ListChecks} title={t('training.noRoutines')} actionLabel={t('training.newRoutine')} onAction={() => router.push('/routines/edit')} />
      ) : (
        (templates.data ?? []).map((template) => (
          <Card key={template.id} style={styles.card}>
            <Pressable accessibilityRole="link" accessibilityLabel={template.name} onPress={() => router.push(`/routines/edit?id=${template.id}`)} style={styles.card}>
              <Text variant="title3">{template.name}</Text>
              <Text variant="footnote" color="textSecondary" numberOfLines={2}>
                {template.template_exercises.map((te) => (te.exercise ? exerciseName(te.exercise, lang) : '')).join(' · ')}
              </Text>
            </Pressable>
            <View style={styles.footer}>
              <Text variant="caption" color="textTertiary">
                {template.last_used_at ? t('routines.lastUsed', { date: relativeTime(template.last_used_at, i18n.language) }) : t('routines.neverUsed')}
              </Text>
              <Button
                title={t('training.startRoutine')}
                icon={Play}
                size="sm"
                onPress={() => void startWorkout({ title: template.name, templateId: template.id, plan: planFromTemplate(template, lang) })}
              />
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12, gap: 12 },
  card: { gap: 6 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
});
