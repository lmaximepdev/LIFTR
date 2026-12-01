/** Boîte de réception de la messagerie privée (retour de test n°7). */
import { FlashList } from '@shopify/flash-list';
import { router, Stack } from 'expo-router';
import { MessagesSquare } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, EmptyState, ErrorState, LoadingView, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useConversations } from '@/features/messages/hooks';
import { relativeTime } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';

export default function MessagesScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const { user } = useAuth();
  const conversations = useConversations();

  return (
    <SafeAreaView edges={['bottom']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: t('messages.title') }} />
      {conversations.isLoading ? (
        <LoadingView />
      ) : conversations.error ? (
        <ErrorState error={conversations.error} onRetry={() => void conversations.refetch()} />
      ) : (
        <FlashList
          data={conversations.data ?? []}
          keyExtractor={(c) => c.id}
          refreshControl={<RefreshControl refreshing={conversations.isRefetching} onRefresh={() => void conversations.refetch()} tintColor={colors.textSecondary} />}
          ListEmptyComponent={<EmptyState icon={MessagesSquare} title={t('messages.empty')} message={t('messages.emptyBody')} />}
          renderItem={({ item }) => {
            const name = item.peer?.display_name ?? t('messages.unknownUser');
            const preview = item.lastSenderId === user?.id ? t('messages.youPrefix', { text: item.preview ?? '' }) : (item.preview ?? '');
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${name}. ${preview}${item.unread ? `. ${t('messages.unread')}` : ''}`}
                onPress={() => router.push(`/messages/${item.id}`)}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfacePressed }]}
              >
                <Avatar path={item.peer?.avatar_path} name={name} size={52} />
                <View style={styles.flex}>
                  <View style={styles.top}>
                    <Text variant={item.unread ? 'bodySemibold' : 'bodyMedium'} numberOfLines={1} style={styles.flex}>
                      {name}
                    </Text>
                    {item.lastMessageAt ? (
                      <Text variant="caption" color="textTertiary">
                        {relativeTime(item.lastMessageAt, i18n.language)}
                      </Text>
                    ) : null}
                  </View>
                  <Text variant="subhead" color={item.unread ? 'text' : 'textSecondary'} numberOfLines={1}>
                    {preview}
                  </Text>
                </View>
                {item.unread ? <View style={[styles.dot, { backgroundColor: colors.accent }]} /> : null}
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
