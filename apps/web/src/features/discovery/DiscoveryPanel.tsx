import { useState, useEffect } from 'react';
import { Search, MessageSquare } from 'lucide-react';
import { api } from '@/services/api';
import { useChatStore } from '@/stores/chatStore';

export function DiscoveryPanel() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const setActiveConversation = useChatStore((s) => s.setActiveConversation);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await api.searchUsers(query.trim());
        setResults(data.items || []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  const startChat = async (userId: string) => {
    try {
      const conv = (await api.createDirect(userId)) as { id: string };
      setActiveConversation(conv.id);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-white/[0.08] p-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search developers…"
            className="w-full rounded-xl border border-white/10 bg-[#141417] py-2 pl-9 pr-3 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#F97316] focus:ring-1 focus:ring-[#F97316]"
          />
        </div>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {loading && (
          <p className="p-4 text-center text-xs text-zinc-500">Searching…</p>
        )}
        {!loading && query && results.length === 0 && (
          <p className="p-4 text-center text-xs text-zinc-500">No developers found</p>
        )}
        {results.map((user) => (
          <div
            key={user.id}
            className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-[#141417] px-3 py-2.5 transition hover:border-orange-500/30"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#F97316] to-[#F59E0B] text-sm font-bold text-white">
              {(user.displayName || '?').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{user.displayName}</p>
              <p className="truncate text-xs text-zinc-400">
                {user.identities?.map((i: any) => `@${i.username}`).join(' · ')}
                {user.matchType === 'exact' && (
                  <span className="ml-1 text-emerald-400">· exact</span>
                )}
              </p>
            </div>
            <button
              onClick={() => startChat(user.id)}
              className="rounded-xl bg-[#F97316]/15 p-2 text-[#FB923C] transition hover:bg-[#F97316] hover:text-white"
              title="Message"
            >
              <MessageSquare className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
