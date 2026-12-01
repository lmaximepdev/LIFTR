/** Cache des messages (pages React Query) : opérations pures et testées. */
import type { InfiniteData } from '@tanstack/react-query';

import type { Message } from './api';

export type MessagePages = InfiniteData<Message[], string | null>;

/** Ajoute un message en tête de la première page (sans doublon). */
export function prependMessage(data: MessagePages | undefined, message: Message): MessagePages | undefined {
  if (!data) return data;
  if (data.pages.some((page) => page.some((m) => m.id === message.id))) {
    return { ...data, pages: data.pages.map((page) => page.map((m) => (m.id === message.id ? message : m))) };
  }
  const [first = [], ...rest] = data.pages;
  return { ...data, pages: [[message, ...first], ...rest] };
}

