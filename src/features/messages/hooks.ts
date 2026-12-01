import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { uuid } from '@/lib/uuid';
import { supabase } from '@/services/supabase/client';

import * as api from './api';
import { prependMessage, type MessagePages } from './cache';

export const messageKeys = {
  conversations: ['conversations'] as const,
  conversation: (id: string) => ['conversation', id] as const,
  messages: (id: string) => ['messages', id] as const,
  canMessage: (userId: string) => ['can-message', userId] as const,
};

export function useConversations() {
  const { user } = useAuth();
  return useQuery({
    queryKey: messageKeys.conversations,
    enabled: !!user,
    staleTime: 30_000,
    queryFn: () => api.fetchConversations(user!.id),
  });
}

/** Nombre de conversations avec un message non lu (badge de l'Accueil). */
export function useUnreadConversationsCount(): number {
  const conversations = useConversations();
  return (conversations.data ?? []).filter((c) => c.unread).length;
}

export function useConversation(id: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: messageKeys.conversation(id ?? 'none'),
    enabled: !!user && !!id,
    queryFn: () => api.fetchConversation(id!, user!.id),
  });
}

export function useMessages(conversationId: string | undefined) {
  return useInfiniteQuery({
    queryKey: messageKeys.messages(conversationId ?? 'none'),
    enabled: !!conversationId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.fetchMessages(conversationId!, pageParam),
    getNextPageParam: (lastPage) => (lastPage.length < api.MESSAGES_PAGE ? undefined : lastPage[lastPage.length - 1].created_at),
  });
}

export function useCanMessage(userId: string | undefined) {
  return useQuery({
    queryKey: messageKeys.canMessage(userId ?? 'none'),
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: () => api.canMessageUser(userId!),
  });
}

/** Message vocal : dépôt du fichier puis enregistrement du message. */
export function useSendVoiceMessage(conversationId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { fileUri: string; durationMs: number }) =>
      api.sendVoiceMessage({ id: uuid(), conversationId, senderId: user!.id, fileUri: input.fileUri, durationMs: input.durationMs }),
    onSuccess: (message) => {
      queryClient.setQueryData<MessagePages>(messageKeys.messages(conversationId), (data) => prependMessage(data, message));
      void queryClient.invalidateQueries({ queryKey: messageKeys.conversations });
    },
  });
}

/** Lien d'écoute d'un vocal, mis en cache presque toute sa durée de validité. */
export function useVoiceUrl(path: string | null) {
  return useQuery({ queryKey: ['voice-url', path], enabled: !!path, staleTime: 50 * 60_000, gcTime: 55 * 60_000, queryFn: () => api.voiceUrl(path!) });
}

/** Envoi avec affichage immédiat (identifiant généré sur l'appareil). */
export function useSendMessage(conversationId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => api.sendMessage({ id: uuid(), conversation_id: conversationId, sender_id: user!.id, body }),
    onSuccess: (message) => {
      queryClient.setQueryData<MessagePages>(messageKeys.messages(conversationId), (data) => prependMessage(data, message));
      void queryClient.invalidateQueries({ queryKey: messageKeys.conversations });
    },
  });
}

export function useDeleteMessage(conversationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.deleteMessage,
    onSuccess: (_, message) => {
      queryClient.setQueryData<MessagePages>(messageKeys.messages(conversationId), (data) =>
        data ? { ...data, pages: data.pages.map((page) => page.filter((m) => m.id !== message.id)) } : data,
      );
      void queryClient.invalidateQueries({ queryKey: messageKeys.conversations });
    },
  });
}

/**
 * Temps réel : un nouveau message arrive ⇒ conversation ouverte et boîte de
 * réception mises à jour. La RLS garantit qu'on ne reçoit que ses conversations.
 */
export function useMessagesRealtime() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`messages:${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const message = payload.new as api.Message;
        queryClient.setQueryData<MessagePages>(messageKeys.messages(message.conversation_id), (data) => prependMessage(data, message));
        void queryClient.invalidateQueries({ queryKey: messageKeys.conversations });
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['messages'] });
        void queryClient.invalidateQueries({ queryKey: messageKeys.conversations });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, queryClient]);
}

