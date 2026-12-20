import { useEffect, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api';
import { useChatStore } from '@/stores/chatStore';
import { useAuthStore } from '@/stores/authStore';
import { getSocket, ClientEvents, ServerEvents } from '@/services/socket';
import { MessageList } from './MessageList';
import { MessageComposer } from './MessageComposer';
import { ConversationHeader } from './ConversationHeader';

interface Props {
  conversationId: string;
}

export function ChatView({ conversationId }: Props) {
  const user = useAuthStore((s) => s.user);
  const { messages, setMessages, appendMessage, setTyping, updateMessage } = useChatStore();
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: conversation } = useQuery({
    queryKey: ['conversation', conversationId],
    queryFn: () => api.getConversation(conversationId),
  });

  const { data: history, isLoading } = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: () => api.listMessages(conversationId),
  });

  useEffect(() => {
    if (history?.items) {
      setMessages(conversationId, history.items);
    }
  }, [history, conversationId, setMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages[conversationId]?.length]);

  // Real-time
  useEffect(() => {
    const socket = getSocket();

    const onCreated = (event: any) => {
      const msg = event.payload;
      if (msg.conversationId === conversationId) {
        appendMessage(conversationId, msg);
      }
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    };

    const onTypingStart = (event: any) => {
      if (event.payload.conversationId === conversationId) {
        setTyping(conversationId, event.payload.userId, true);
      }
    };

    const onTypingStop = (event: any) => {
      if (event.payload.conversationId === conversationId) {
        setTyping(conversationId, event.payload.userId, false);
      }
    };

    const onEdited = (event: any) => {
      const msg = event.payload;
      if (msg.conversationId === conversationId) {
        updateMessage(conversationId, msg.id, msg);
      }
    };

    socket.on(ServerEvents.MESSAGE_CREATED, onCreated);
    socket.on(ServerEvents.TYPING_START, onTypingStart);
    socket.on(ServerEvents.TYPING_STOP, onTypingStop);
    socket.on(ServerEvents.MESSAGE_EDITED, onEdited);

    // Mark read
    api.markConversationRead(conversationId).catch(() => {});

    return () => {
      socket.off(ServerEvents.MESSAGE_CREATED, onCreated);
      socket.off(ServerEvents.TYPING_START, onTypingStart);
      socket.off(ServerEvents.TYPING_STOP, onTypingStop);
      socket.off(ServerEvents.MESSAGE_EDITED, onEdited);
    };
  }, [conversationId, appendMessage, setTyping, updateMessage, queryClient]);

  const handleSend = useCallback(
    async (content: string) => {
      const trimmed = content.trim();
      if (!trimmed || !user) return;
      const idempotencyKey = crypto.randomUUID();
      const socket = getSocket();

      const optimisticMsg = {
        id: idempotencyKey,
        content: trimmed,
        type: 'text',
        senderId: user.id,
        sender: { id: user.id, displayName: user.displayName, avatarUrl: user.avatarUrl },
        createdAt: new Date().toISOString(),
        pending: true,
      };

      queryClient.setQueryData(['messages', conversationId], (old: any) => {
        if (!old) return { items: [optimisticMsg], nextCursor: null, hasMore: false };
        return { ...old, items: [...(old.items || []), optimisticMsg] };
      });

      socket.emit(
        ClientEvents.MESSAGE_SEND,
        {
          conversationId,
          content: trimmed,
          type: 'text',
          idempotencyKey,
        },
        (ack: any) => {
          queryClient.setQueryData(['messages', conversationId], (old: any) => {
            if (!old) return old;
            return {
              ...old,
              items: (old.items || []).filter((m: any) => m.id !== idempotencyKey),
            };
          });
          if (ack?.error) {
            console.error('Send failed:', ack.error);
          }
        },
      );
    },
    [conversationId, user, queryClient],
  );

  const typingUserIds = useChatStore((s) => s.typingUsers[conversationId]) ?? [];
  const typingNames = (conversation?.members || [])
    .filter((m: any) => typingUserIds.includes(m.userId) && m.userId !== user?.id)
    .map((m: any) => m.user.displayName);

  return (
    <div className="flex h-full flex-col">
      <ConversationHeader conversation={conversation} />
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {isLoading ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            Loading messages…
          </div>
        ) : (
          <MessageList messages={messages[conversationId] || []} currentUserId={user?.id} conversationId={conversationId} />
        )}
        <div ref={bottomRef} />
      </div>
      {typingNames.length > 0 && (
        <div className="px-4 pb-1 text-xs text-slate-400">
          {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing…
        </div>
      )}
      <MessageComposer
        conversationId={conversationId}
        onSend={handleSend}
      />
    </div>
  );
}
