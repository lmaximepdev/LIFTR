/** Conversation privée : messages en temps réel, envoi, suppression de ses messages. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Send } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, ErrorState, IconButton, LoadingView, Text, confirm, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { markConversationRead, type Message } from '@/features/messages/api';
import { messageKeys, useConversation, useDeleteMessage, useMessages, useSendMessage } from '@/features/messages/hooks';
import { formatMessageTime } from '@/features/messages/format';
import { errorKey } from '@/lib/errors';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme } from '@/theme/ThemeProvider';

export default function ConversationScreen() {
  const headerHeight = useHeaderHeight();
  const { t, i18n } = useTranslation();
  const { colors, radius, typography } = useTheme();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversation = useConversation(id);
  const messages = useMessages(id);
  const send = useSendMessage(id);
  const remove = useDeleteMessage(id);
  const [text, setText] = useState('');
  const list = useMemo(() => messages.data?.pages.flat() ?? [], [messages.data]);
  const newestId = list[0]?.id;

  // Lu jusqu'au dernier message affiché (badge de l'Accueil mis à jour).
  useEffect(() => {
    if (!id || !newestId) return;
    void markConversationRead(id)
      .then(() => queryClient.invalidateQueries({ queryKey: messageKeys.conversations }))
      .catch(() => undefined);
  }, [id, newestId, queryClient]);

  if (conversation.isLoading) return <LoadingView />;
  if (conversation.error || !conversation.data) return <ErrorState error={conversation.error} onRetry={() => void conversation.refetch()} />;
  const peer = conversation.data.peer;

  const submit = () => {
    const body = text.trim();
    if (!body || send.isPending) return;
    send.mutate(body, {
      onSuccess: () => setText(''),
      onError: (error) => toast.error(t(errorKey(error) === 'errors.forbidden' ? 'errors.messagingNotAllowed' : errorKey(error))),
    });
  };

  const askDelete = async (message: Message) => {
    const ok = await confirm({ title: t('messages.delete'), message: message.body.slice(0, 120), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (ok) remove.mutate(message.id, { onError: (error) => toast.error(t(errorKey(error))) });
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: peer?.display_name ?? t('messages.unknownUser'),
          headerRight: peer
            ? () => (
                <Pressable accessibilityRole="link" accessibilityLabel={t('messages.viewProfile')} onPress={() => router.push(`/user/${peer.username}`)} hitSlop={8}>
                  <Avatar path={peer.avatar_path} name={peer.display_name} size={32} />
                </Pressable>
              )
            : undefined,
        }}
      />
      <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={headerHeight}>
        {messages.isLoading ? (
          <LoadingView />
        ) : (
          <FlatList
            data={list}
            inverted
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            onEndReached={() => messages.hasNextPage && !messages.isFetchingNextPage && void messages.fetchNextPage()}
            ListEmptyComponent={
              <Text variant="subhead" color="textSecondary" align="center" style={styles.empty}>
                {t('messages.startHint', { name: peer?.display_name ?? '' })}
              </Text>
            }
            renderItem={({ item }) => {
              const mine = item.sender_id === user?.id;
              return (
                <Pressable
                  onLongPress={mine ? () => void askDelete(item) : undefined}
                  accessibilityHint={mine ? t('messages.deleteHint') : undefined}
                  style={[styles.bubbleRow, mine ? styles.mine : styles.theirs]}
                >
                  <View
                    style={[
                      styles.bubble,
                      { borderRadius: radius.lg, backgroundColor: mine ? colors.accent : colors.surfaceElevated },
                      mine ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 },
                    ]}
                  >
                    <Text variant="body" style={{ color: mine ? colors.onAccent : colors.text }}>
                      {item.body}
                    </Text>
                    <Text variant="caption" style={[styles.time, { color: mine ? colors.onAccent : colors.textTertiary }]}>
                      {formatMessageTime(item.created_at, i18n.language, t)}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
          />
        )}
        <View style={[styles.composer, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t('messages.placeholder')}
            placeholderTextColor={colors.textTertiary}
            multiline
            maxLength={2000}
            accessibilityLabel={t('messages.placeholder')}
            style={[typography.body, styles.input, { color: colors.text, backgroundColor: colors.surface, borderRadius: radius.lg }]}
          />
          <IconButton icon={Send} variant="accent" accessibilityLabel={t('messages.send')} disabled={!text.trim() || send.isPending} onPress={submit} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { paddingHorizontal: 12, paddingVertical: 12, gap: 6 },
  // Pas de transform ici : la liste inversée remet déjà ce texte à l'endroit
  // (sur Android elle inverse les deux axes ; un scaleY en plus créait un effet miroir).
  empty: { paddingHorizontal: 24, paddingVertical: 32 },
  bubbleRow: { flexDirection: 'row' },
  mine: { justifyContent: 'flex-end', paddingLeft: 48 },
  theirs: { justifyContent: 'flex-start', paddingRight: 48 },
  bubble: { paddingHorizontal: 14, paddingVertical: 8, maxWidth: '100%', gap: 2 },
  time: { alignSelf: 'flex-end', opacity: 0.75 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minHeight: 44, maxHeight: 140, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10 },
});
