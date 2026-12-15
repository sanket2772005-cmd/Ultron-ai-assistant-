import type { Conversation, Message } from '../types';
const KEY = 'ultron.conversations.v1';

function validMessage(value: unknown): value is Message {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<Message>;
  return typeof item.id === 'string' && (item.role === 'user' || item.role === 'assistant') &&
    typeof item.content === 'string' && typeof item.createdAt === 'number';
}

export function loadConversations(): Conversation[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(value)) return [];
    return value.filter((entry): entry is Conversation => {
      if (!entry || typeof entry !== 'object') return false;
      const item = entry as Partial<Conversation>;
      return typeof item.id === 'string' && typeof item.title === 'string' &&
        typeof item.updatedAt === 'number' && Array.isArray(item.messages) && item.messages.every(validMessage);
    }).slice(0, 250);
  } catch { return []; }
}

export function saveConversations(items: Conversation[]) {
  try { localStorage.setItem(KEY, JSON.stringify(items.slice(0, 250))); }
  catch { /* Storage can be unavailable or full; the active session still works. */ }
}
