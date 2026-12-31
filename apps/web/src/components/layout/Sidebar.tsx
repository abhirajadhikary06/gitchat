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
    <aside className="flex w-full flex-col border-r border-white/[0.08] bg-[#0a0a0d] text-white md:w-80">
      {/* Logo + logout */}
      <div className="flex h-14 items-center justify-between border-b border-white/[0.08] px-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="gitchat"
            className="h-8 w-8 rounded-[9px] shadow-md shadow-orange-500/25"
          />
          <span className="text-[17px] font-bold tracking-tight text-white">gitchat</span>
        </div>
        {user && (
          <button
            onClick={() => logout()}
            className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.06] hover:text-white"
            title="Logout"
          >
            <LogOut className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Nav tabs */}
      <div className="flex border-b border-white/[0.08] px-2 pt-2">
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
            className={`flex flex-1 flex-col items-center gap-1 border-b-2 pb-2 pt-1 text-[10px] font-semibold transition ${
              tab === id
                ? 'border-[#F97316] text-[#FB923C]'
                : 'border-transparent text-zinc-500 hover:text-zinc-200'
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
          <div className="space-y-2 p-3">
            <div className="flex items-center justify-between px-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                Alerts
              </p>
              <button
                type="button"
                onClick={() => {
                  if ('Notification' in window) Notification.requestPermission();
                }}
                className="text-[10px] font-semibold text-[#FB923C] hover:underline"
              >
                Enable browser alerts
              </button>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#141417] p-5 text-center">
              <Bell className="mx-auto mb-2 h-5 w-5 text-zinc-500" />
              <p className="text-sm font-medium text-zinc-300">All caught up</p>
              <p className="mt-1 text-xs text-zinc-500">
                New messages, calls, and group invites appear here
              </p>
            </div>
          </div>
        )}
        {tab === 'settings' && (
          <div className="space-y-4 p-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141417] p-3.5">
              <p className="mb-2.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                Theme
              </p>
              <div className="flex gap-1.5">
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
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium capitalize transition ${
                      theme === id
                        ? 'bg-gradient-to-r from-[#F97316] to-[#F59E0B] text-white shadow-md shadow-orange-500/20'
                        : 'bg-black/40 text-zinc-400 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {id}
                  </button>
                ))}
              </div>
            </div>
            {user && (
              <>
                <div className="rounded-2xl border border-white/[0.08] bg-[#141417] p-3.5">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    Account
                  </p>
                  <p className="text-sm font-semibold text-white">{user.displayName}</p>
                  {user.email && <p className="mt-0.5 text-xs text-zinc-400">{user.email}</p>}
                  {user.identities?.[0] && (
                    <p className="mt-1.5 inline-flex items-center rounded-full border border-orange-500/30 bg-orange-500/10 px-2 py-0.5 font-mono text-[10px] text-[#FB923C]">
                      @{user.identities[0].username}
                    </p>
                  )}
                </div>

                {/* Linked GitHub / GitLab Accounts (#12) */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#141417] p-3.5 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    Linked Accounts
                  </p>
                  {(['github', 'gitlab'] as const).map((provider) => {
                    const linked = user.identities?.find((i: any) => i.provider === provider);
                    return (
                      <div
                        key={provider}
                        className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-black/40 px-3 py-2 text-xs"
                      >
                        <span className="capitalize font-medium text-zinc-200">{provider}</span>
                        {linked ? (
                          <span className="font-mono text-emerald-400">@{linked.username}</span>
                        ) : (
                          <a
                            href={`${import.meta.env.VITE_API_URL || ''}/api/v1/auth/${provider}`}
                            className="font-semibold text-[#FB923C] hover:underline"
                          >
                            Link
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* User footer */}
      {user && (
        <div className="flex items-center gap-3 border-t border-white/[0.08] bg-[#0d0d11] p-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#F97316] to-[#F59E0B] text-xs font-bold text-white shadow-md shadow-orange-500/20">
            {user.displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user.displayName}</p>
            <p className="truncate text-xs text-zinc-500">
              {user.identities?.[0] ? `@${user.identities[0].username}` : 'Online'}
            </p>
          </div>
          <span className="h-2 w-2 rounded-full bg-emerald-400" title="Online" />
        </div>
      )}
    </aside>
  );
}
