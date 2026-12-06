import apiClient from '../../lib/axios';

/**
 * Longer than the server's own 130s wait for the local model (and nginx's 150s), so the server's
 * answer, or its labelled fallback, always arrives first. CPU replies measured 40-115s.
 */
const CHAT_REQUEST_TIMEOUT_MS = 160000;

/** A stored chat message, as /api/v1/ai returns it. */
export interface ChatMessage {
  _id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  /** True when the AI was unavailable and a labelled summary of stored data was shown instead. */
  isFallback?: boolean;
  source?: 'ai' | 'fallback';
  /** Set when older history was left out so the prompt fit the model's context window. */
  contextTrimmed?: { droppedMessages: number; keptMessages: number };
  /** Provider and model that wrote an AI reply, as recorded by the server. */
  aiProvider?: string;
  aiModel?: string;
}

export interface Conversation {
  _id: string;
  title: string;
}

export const isFallbackReply = (m: ChatMessage) => m.role === 'assistant' && (m.isFallback === true || m.source === 'fallback');

export const CONVERSATIONS_KEY = ['conversations'] as const;
export const conversationKey = (id: string | null) => ['conversation', id] as const;

/** The conversation API: create, list, read, send and retry. */
export const assistantApi = {
  list: async (): Promise<Conversation[]> => (await apiClient.get('/ai')).data.data,
  create: async (): Promise<Conversation> => (await apiClient.post('/ai', { title: 'Assistant' })).data.data,
  messages: async (id: string): Promise<ChatMessage[]> => (await apiClient.get(`/ai/${id}`)).data.data.messages,
  send: async (id: string, content: string): Promise<ChatMessage> =>
    (await apiClient.post(`/ai/${id}/messages`, { content }, { timeout: CHAT_REQUEST_TIMEOUT_MS })).data.data,
  retry: async (id: string): Promise<ChatMessage> => (await apiClient.post(`/ai/${id}/retry`, undefined, { timeout: CHAT_REQUEST_TIMEOUT_MS })).data.data,
};
