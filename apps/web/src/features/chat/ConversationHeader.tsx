import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Phone, Video, MoreVertical, ArrowLeft } from 'lucide-react';
import { api } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useChatStore } from '@/stores/chatStore';
import type { CallConversation } from '@/services/callManager';

interface Props {
  conversation: any;
  onStartCall: (conversation: CallConversation, video: boolean) => void;
}

export function ConversationHeader({ conversation, onStartCall }: Props) {
  const user = useAuthStore((s) => s.user);
  const setActiveConversation = useChatStore((s) => s.setActiveConversation);
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!conversation) {
    return (
      <div className="flex h-14 items-center border-b border-white/[0.08] bg-[#0a0a0d] px-4">
        <div className="h-4 w-32 animate-pulse rounded bg-white/10" />
      </div>
    );
  }

  const otherMembers = (conversation.members || []).filter((m: any) => m.userId !== user?.id);
  const canStartCall = conversation.type !== 'group' && otherMembers.length === 1;
  const callUnavailableTitle = 'Calls are available for one-to-one conversations';
  const title =
    conversation.type === 'group'
      ? conversation.name || 'Group'
      : otherMembers[0]?.user?.displayName || 'Conversation';

  const subtitle =
    conversation.type === 'group'
      ? `${conversation.members?.length || 0} members`
      : otherMembers[0]?.user?.identities?.[0]
        ? `@${otherMembers[0].user.identities[0].username}`
        : '';

  const handleClearChat = () => {
    queryClient.setQueryData(['messages', conversation.id], {
      items: [],
      nextCursor: null,
      hasMore: false,
    });
    setMenuOpen(false);
  };

  const handleDeleteChat = async () => {
    setMenuOpen(false);
    try {
      await api.deleteConversation(conversation.id);
    } catch {
      // best-effort — still clear local state
    }
    queryClient.setQueryData(['messages', conversation.id], {
      items: [],
      nextCursor: null,
      hasMore: false,
    });
    queryClient.setQueryData(['conversations'], (old: any) =>
      Array.isArray(old) ? old.filter((c: any) => c.id !== conversation.id) : old,
    );
    setActiveConversation(null);
  };

  return (
    <div className="flex h-14 items-center justify-between border-b border-white/[0.08] bg-[#0a0a0d]/95 px-4 backdrop-blur">
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => setActiveConversation(null)}
          className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white md:hidden"
          title="Back to chats"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#F97316] to-[#F59E0B] text-sm font-bold text-white shadow-md shadow-orange-500/20">
          {title.charAt(0).toUpperCase()}
        </div>
        <div>
          <h2 className="text-sm font-semibold leading-tight text-white">{title}</h2>
          {subtitle && <p className="text-xs text-zinc-400">{subtitle}</p>}
        </div>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={!canStartCall}
          onClick={() => onStartCall(conversation, false)}
          className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-[#FB923C] disabled:cursor-not-allowed disabled:opacity-40"
          title={canStartCall ? 'Voice call' : callUnavailableTitle}
        >
          <Phone className="h-5 w-5" />
        </button>
        <button
          type="button"
          disabled={!canStartCall}
          onClick={() => onStartCall(conversation, true)}
          className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-[#FB923C] disabled:cursor-not-allowed disabled:opacity-40"
          title={canStartCall ? 'Video call' : callUnavailableTitle}
        >
          <Video className="h-5 w-5" />
        </button>
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            title="More options"
          >
            <MoreVertical className="h-5 w-5" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-10 z-20 w-40 rounded-xl border border-white/10 bg-[#141417] py-1 text-xs shadow-2xl">
              <button
                type="button"
                onClick={handleClearChat}
                className="block w-full px-3 py-2 text-left text-zinc-200 hover:bg-white/[0.06]"
              >
                Clear chat
              </button>
              <button
                type="button"
                onClick={handleDeleteChat}
                className="block w-full px-3 py-2 text-left text-red-400 hover:bg-red-500/10"
              >
                Delete chat
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
