import { create } from 'zustand';

interface Message {
  id: string;
  conversationId: string;
  content: string | null;
  type: string;
  senderId: string;
  sender: { id: string; displayName: string; avatarUrl: string | null };
  attachments: any[];
  reactions: any[];
  createdAt: string;
  editedAt?: string | null;
  replyTo?: any;
}

interface Conversation {
  id: string;
  type: string;
  name: string | null;
  members: any[];
  lastMessage: Message | null;
  unreadCount: number;
  updatedAt: string;
}

interface ChatState {
  conversations: Conversation[];
  activeConversationId: string | null;
  messages: Record<string, Message[]>;
  typingUsers: Record<string, string[]>; // conversationId → userIds
  setConversations: (c: Conversation[]) => void;
  setActiveConversation: (id: string | null) => void;
  setMessages: (conversationId: string, messages: Message[]) => void;
  prependMessages: (conversationId: string, messages: Message[]) => void;
  appendMessage: (conversationId: string, message: Message) => void;
  updateMessage: (conversationId: string, messageId: string, patch: Partial<Message>) => void;
  removeMessage: (conversationId: string, messageId: string) => void;
  setTyping: (conversationId: string, userId: string, isTyping: boolean) => void;
}

export const useChatStore = create<ChatState>((set) => ({
  conversations: [],
  activeConversationId: null,
  messages: {},
  typingUsers: {},

  setConversations: (conversations) => set({ conversations }),
  setActiveConversation: (id) => set({ activeConversationId: id }),

  setMessages: (conversationId, messages) =>
    set((s) => ({ messages: { ...s.messages, [conversationId]: messages } })),

  prependMessages: (conversationId, older) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [conversationId]: [...older, ...(s.messages[conversationId] || [])],
      },
    })),

  appendMessage: (conversationId, message) =>
    set((s) => {
      const existing = s.messages[conversationId] || [];
      if (existing.some((m) => m.id === message.id)) return s;
      return {
        messages: { ...s.messages, [conversationId]: [...existing, message] },
      };
    }),

  updateMessage: (conversationId, messageId, patch) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] || []).map((m) =>
          m.id === messageId ? { ...m, ...patch } : m,
        ),
      },
    })),

  removeMessage: (conversationId, messageId) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] || []).filter((m) => m.id !== messageId),
      },
    })),

  setTyping: (conversationId, userId, isTyping) =>
    set((s) => {
      const current = s.typingUsers[conversationId] || [];
      const next = isTyping
        ? current.includes(userId)
          ? current
          : [...current, userId]
        : current.filter((id) => id !== userId);
      return { typingUsers: { ...s.typingUsers, [conversationId]: next } };
    }),
}));
