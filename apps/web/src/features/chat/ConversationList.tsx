import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { api } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useChatStore } from '@/stores/chatStore';

export function ConversationList() {
  const user = useAuthStore((s) => s.user);
  const { activeConversationId, setActiveConversation } = useChatStore();
  const queryClient = useQueryClient();
  const [deletingId, setDeletingId] = useState<string | null>(null);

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
          <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
        ))}
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="p-6 text-center text-sm text-slate-400">
        No conversations yet.
        <br />
        Search for developers to start chatting.
      </div>
    );
  }

  return (
    <div className="overflow-y-auto">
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
            className={`group flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left transition dark:border-slate-800 ${
              isActive
                ? 'bg-brand-50 dark:bg-brand-950/40'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
            }`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700 dark:bg-brand-900 dark:text-brand-300">
              {title.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="truncate text-sm font-medium">{title}</span>
                {conv.unreadCount > 0 && (
                  <span className="ml-2 rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {conv.unreadCount}
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-400">{preview}</p>
            </div>
            <button
              type="button"
              onClick={(e) => handleDeleteConversation(e, conv.id)}
              className="ml-1 shrink-0 rounded p-1 text-slate-300 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 dark:text-slate-600 dark:hover:bg-red-900/20 dark:hover:text-red-400"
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
