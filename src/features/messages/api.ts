/**
 * Messagerie privée. Toutes les règles (qui peut écrire à qui, blocage,
 * limitation de débit) sont appliquées par le serveur ; l'app ne fait qu'afficher.
 */
import { unwrap, unwrapMaybe } from '@/lib/errors';
import { supabase } from '@/services/supabase/client';

export interface ConversationPeer {
  id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
}

export interface ConversationSummary {
  id: string;
  peer: ConversationPeer | null;
  lastMessageAt: string | null;
  preview: string | null;
  lastSenderId: string | null;
  unread: boolean;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

const PEER = 'id, username, display_name, avatar_path';
export const CONVERSATION_SELECT = `id, user_a, user_b, last_message_at, last_message_preview, last_sender_id,
a:profiles!conversations_user_a_fkey(${PEER}), b:profiles!conversations_user_b_fkey(${PEER}),
reads:conversation_reads(user_id, last_read_at)`;

interface ConversationRow {
  id: string;
  user_a: string;
  user_b: string;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_sender_id: string | null;
  a: ConversationPeer | null;
  b: ConversationPeer | null;
  reads: { user_id: string; last_read_at: string }[];
}

/** Résumé d'une conversation du point de vue de `me` (pur et testé). */
export function toSummary(row: ConversationRow, me: string): ConversationSummary {
  const peer = row.user_a === me ? row.b : row.a;
  const myRead = row.reads.find((r) => r.user_id === me);
  const unread =
    !!row.last_message_at &&
    row.last_sender_id !== null &&
    row.last_sender_id !== me &&
    (!myRead || Date.parse(myRead.last_read_at) < Date.parse(row.last_message_at));
  return { id: row.id, peer, lastMessageAt: row.last_message_at, preview: row.last_message_preview, lastSenderId: row.last_sender_id, unread };
}

export async function fetchConversations(me: string): Promise<ConversationSummary[]> {
  const rows = unwrap(
    await supabase
      .from('conversations')
      .select(CONVERSATION_SELECT)
      .not('last_message_at', 'is', null)
      .order('last_message_at', { ascending: false })
      .limit(100),
  ) as unknown as ConversationRow[];
  return rows.map((row) => toSummary(row, me));
}

export async function fetchConversation(id: string, me: string): Promise<ConversationSummary> {
  const row = unwrap(await supabase.from('conversations').select(CONVERSATION_SELECT).eq('id', id).single()) as unknown as ConversationRow;
  return toSummary(row, me);
}

export const MESSAGES_PAGE = 40;

/** Messages du plus récent au plus ancien (liste inversée), par pages. */
export async function fetchMessages(conversationId: string, before: string | null): Promise<Message[]> {
  let query = supabase
    .from('messages')
    .select('id, conversation_id, sender_id, body, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(MESSAGES_PAGE);
  if (before) query = query.lt('created_at', before);
  return unwrap(await query) as Message[];
}

export async function sendMessage(message: Pick<Message, 'id' | 'conversation_id' | 'sender_id' | 'body'>): Promise<Message> {
  return unwrap(await supabase.from('messages').insert(message).select('id, conversation_id, sender_id, body, created_at').single()) as Message;
}

export async function deleteMessage(id: string): Promise<void> {
  unwrapMaybe(await supabase.from('messages').delete().eq('id', id));
}

export async function startConversation(userId: string): Promise<string> {
  return unwrap(await supabase.rpc('start_conversation', { p_user_id: userId })) as string;
}

export async function canMessageUser(userId: string): Promise<boolean> {
  return (unwrapMaybe(await supabase.rpc('can_message_user', { p_user_id: userId })) as boolean | null) ?? false;
}

export async function markConversationRead(conversationId: string): Promise<void> {
  unwrapMaybe(await supabase.rpc('mark_conversation_read', { p_conversation_id: conversationId }));
}
