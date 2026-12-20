import {
  MessageSquare,
  Search,
  Bell,
  Settings,
  Moon,
  Sun,
  Monitor,
  LogOut,
} from 'lucide-react';
import { useUIStore } from '@/stores/uiStore';
import { useAuthStore } from '@/stores/authStore';
import { ConversationList } from '@/features/chat/ConversationList';
import { DiscoveryPanel } from '@/features/discovery/DiscoveryPanel';
import { useState } from 'react';

type Tab = 'conversations' | 'discover' | 'notifications' | 'settings';

export function Sidebar() {
  const { theme, setTheme } = useUIStore();
  const { user, logout } = useAuthStore();
  const [tab, setTab] = useState<Tab>('conversations');

  return (
    <aside className="flex w-80 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Logo + user */}
      <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
            <span className="font-mono text-sm font-bold">{`{}`}</span>
          </div>
          <span className="text-lg font-semibold tracking-tight">GitChat</span>
        </div>
        {user && (
          <button
            onClick={() => logout()}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
            title="Logout"
          >
            <LogOut className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Nav tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        {(
          [
            { id: 'conversations' as Tab, icon: MessageSquare, label: 'Chats' },
            { id: 'discover' as Tab, icon: Search, label: 'Discover' },
            { id: 'notifications' as Tab, icon: Bell, label: 'Alerts' },
            { id: 'settings' as Tab, icon: Settings, label: 'Settings' },
          ] as const
        ).map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition ${
              tab === id
                ? 'border-b-2 border-brand-600 text-brand-600'
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-hidden">
        {tab === 'conversations' && <ConversationList />}
        {tab === 'discover' && <DiscoveryPanel />}
        {tab === 'notifications' && (
          <div className="p-6 text-center text-sm text-slate-400">
            Notifications will appear here
          </div>
        )}
        {tab === 'settings' && (
          <div className="space-y-4 p-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-slate-400">Theme</p>
              <div className="flex gap-1">
                {(
                  [
                    { id: 'light' as const, icon: Sun },
                    { id: 'dark' as const, icon: Moon },
                    { id: 'system' as const, icon: Monitor },
                  ] as const
                ).map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={() => setTheme(id)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium ${
                      theme === id
                        ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-300'
                        : 'bg-slate-50 text-slate-500 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {id}
                  </button>
                ))}
              </div>
            </div>
            {user && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase text-slate-400">Account</p>
                <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
                  <p className="text-sm font-medium">{user.displayName}</p>
                  <p className="text-xs text-slate-400">{user.email}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* User footer */}
      {user && (
        <div className="flex items-center gap-3 border-t border-slate-200 p-3 dark:border-slate-800">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700 dark:bg-brand-900 dark:text-brand-300">
            {user.displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.displayName}</p>
            <p className="truncate text-xs text-slate-400">
              {user.identities?.[0] ? `@${user.identities[0].username}` : 'Online'}
            </p>
          </div>
        </div>
      )}
    </aside>
  );
}
