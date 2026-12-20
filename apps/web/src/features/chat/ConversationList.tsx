import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { api } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useChatStore } from '@/stores/chatStore';

export function ConversationList() {
  const user = useAuthStore((s) => s.user);
  const { activeConversationId, setActiveConversation } = useChatStore();
  const queryClient = useQueryClient();

  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ['conversations'],
    queryFn: () => api.listConversations(),
    enabled: !!user,
    refetchInterval: 30_000,
  });

  const handleDeleteConversation = async (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    if (!confirm('Leave this conversation? It will be removed from your list.')) return;
    try {
      await api.deleteConversation(convId);
      queryClient.setQueryData(['conversations'], (old: any[]) =>
        (old || []).filter((c: any) => c.id !== convId),
      );
      if (activeConversationId === convId) setActiveConversation(null);
    } catch {
      // ignore
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-2 p-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-14 animate-pulse rounded-2xl bg-white/[0.04]" />
        ))}
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="p-6 text-center text-sm text-zinc-500">
        No conversations yet.
        <br />
        <span className="text-xs text-zinc-600">Search developers to start chatting.</span>
      </div>
    );
  }

  return (
    <div className="space-y-1 overflow-y-auto p-2">
      {conversations.map((conv: any) => {
        const other = (conv.members || []).find((m: any) => m.userId !== user?.id);
        const title =
          conv.type === 'group'
            ? conv.name || 'Group'
            : other?.user?.displayName || 'Unknown';
        const preview = conv.lastMessage?.content?.slice(0, 60) || 'No messages';
        const isActive = conv.id === activeConversationId;

        return (
          <button
            key={conv.id}
            onClick={() => setActiveConversation(conv.id)}
            className={`group flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition ${
              isActive
                ? 'border-orange-500/35 bg-[#1a1411] shadow-inner'
                : 'border-transparent hover:border-white/[0.06] hover:bg-white/[0.04]'
            }`}
          >
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${
                isActive
                  ? 'bg-gradient-to-br from-[#F97316] to-[#F59E0B] shadow-md shadow-orange-500/25'
                  : 'bg-[#1f1f24] text-zinc-200'
              }`}
            >
              {title.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="truncate text-sm font-semibold text-white">{title}</span>
                {conv.unreadCount > 0 && (
                  <span className="ml-2 rounded-full bg-gradient-to-r from-[#F97316] to-[#F59E0B] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {conv.unreadCount}
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-zinc-500">{preview}</p>
            </div>
            <button
              type="button"
              onClick={(e) => handleDeleteConversation(e, conv.id)}
              className="ml-1 shrink-0 rounded-lg p-1 text-zinc-600 opacity-0 transition-opacity hover:bg-red-500/15 hover:text-red-400 group-hover:opacity-100"
              title="Leave conversation"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </button>
        );
      })}
    </div>
  );
}
