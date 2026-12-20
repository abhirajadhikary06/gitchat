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
      <div className="border-b border-slate-200 p-3 dark:border-slate-800">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search developers…"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && (
          <p className="p-4 text-center text-xs text-slate-400">Searching…</p>
        )}
        {!loading && query && results.length === 0 && (
          <p className="p-4 text-center text-xs text-slate-400">No developers found</p>
        )}
        {results.map((user) => (
          <div
            key={user.id}
            className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700 dark:bg-brand-900 dark:text-brand-300">
              {(user.displayName || '?').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user.displayName}</p>
              <p className="truncate text-xs text-slate-400">
                {user.identities?.map((i: any) => `@${i.username}`).join(' · ')}
                {user.matchType === 'exact' && (
                  <span className="ml-1 text-emerald-500">· exact</span>
                )}
              </p>
            </div>
            <button
              onClick={() => startChat(user.id)}
              className="rounded-lg p-2 text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-950"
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
