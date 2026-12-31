import { useEffect, useRef, useState, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api';
import { useChatStore } from '@/stores/chatStore';
import { useAuthStore } from '@/stores/authStore';
import { getSocket, ClientEvents, ServerEvents } from '@/services/socket';
import { MessageList } from './MessageList';
import { MessageComposer } from './MessageComposer';
import { ConversationHeader } from './ConversationHeader';
import type { CallConversation } from '@/services/callManager';

interface Props {
  conversationId: string;
  onStartCall: (conversation: CallConversation, video: boolean) => void;
}

export function ChatView({ conversationId, onStartCall }: Props) {
  const user = useAuthStore((s) => s.user);
  const { messages, setMessages, appendMessage, setTyping, updateMessage } = useChatStore();
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);
  const [replyTo, setReplyTo] = useState<any | null>(null);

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
        if (msg.idempotencyKey) {
          const existing = (useChatStore.getState().messages[conversationId] || []).some(
            (m: any) => m.id === msg.idempotencyKey || m.id === msg.id,
          );
          if (existing) {
            updateMessage(conversationId, msg.idempotencyKey, { ...msg, pending: false } as any);
          } else {
            appendMessage(conversationId, msg);
          }
        } else {
          appendMessage(conversationId, msg);
        }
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

    const onRead = (event: any) => {
      const { conversationId: cid, messageId, userId: readerId, readAt } = event.payload || {};
      if (cid === conversationId && messageId) {
        updateMessage(conversationId, messageId, {
          receipts: [{ userId: readerId, readAt: readAt || new Date().toISOString() }],
        } as any);
      }
    };

    socket.on(ServerEvents.MESSAGE_CREATED, onCreated);
    socket.on(ServerEvents.TYPING_START, onTypingStart);
    socket.on(ServerEvents.TYPING_STOP, onTypingStop);
    socket.on(ServerEvents.MESSAGE_EDITED, onEdited);
    socket.on(ServerEvents.MESSAGE_READ, onRead);

    // Mark read
    api.markConversationRead(conversationId).catch(() => {});

    return () => {
      socket.off(ServerEvents.MESSAGE_CREATED, onCreated);
      socket.off(ServerEvents.TYPING_START, onTypingStart);
      socket.off(ServerEvents.TYPING_STOP, onTypingStop);
      socket.off(ServerEvents.MESSAGE_EDITED, onEdited);
      socket.off(ServerEvents.MESSAGE_READ, onRead);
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
        replyTo: replyTo
          ? { id: replyTo.id, content: replyTo.content, sender: replyTo.sender }
          : undefined,
      };
      const replyToId = replyTo?.id;
      setReplyTo(null);

      appendMessage(conversationId, optimisticMsg as any);

      socket.emit(
        ClientEvents.MESSAGE_SEND,
        {
          conversationId,
          content: trimmed,
          type: 'text',
          idempotencyKey,
          ...(replyToId ? { replyToId } : {}),
        },
        (ack: any) => {
          if (ack?.message) {
            updateMessage(conversationId, idempotencyKey, {
              ...ack.message,
              pending: false,
            } as any);
          } else {
            updateMessage(conversationId, idempotencyKey, { pending: false } as any);
          }
          if (ack?.error) {
            console.error('Send failed:', ack.error);
          }
        },
      );
    },
    [conversationId, user, appendMessage, updateMessage],
  );

  const typingUserIds = useChatStore((s) => s.typingUsers[conversationId]) ?? [];
  const typingNames = (conversation?.members || [])
    .filter((m: any) => typingUserIds.includes(m.userId) && m.userId !== user?.id)
    .map((m: any) => m.user.displayName);

  return (
    <div className="flex h-full flex-col">
      <ConversationHeader conversation={conversation} onStartCall={onStartCall} />
      <div className="bg-gitchat-doodle flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 sm:px-4">
        {isLoading ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            Loading messages…
          </div>
        ) : (
          <MessageList
            messages={messages[conversationId] || []}
            currentUserId={user?.id}
            conversationId={conversationId}
            onReply={setReplyTo}
          />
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
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
      />
    </div>
  );
}
