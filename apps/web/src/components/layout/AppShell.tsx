import { Sidebar } from './Sidebar';
import { useChatStore } from '@/stores/chatStore';

export function AppShell({ children }: { children?: React.ReactNode }) {
  const activeConversationId = useChatStore((s) => s.activeConversationId);

  return (
    <div className="relative flex h-full overflow-hidden bg-black text-white">
      {/* Subtle warm ambient corner glow */}
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-40"
        style={{
          background:
            'radial-gradient(ellipse 50% 40% at 85% 0%, rgba(249, 115, 22, 0.12), transparent 65%), radial-gradient(ellipse 40% 35% at 0% 100%, rgba(245, 158, 11, 0.08), transparent 60%)',
        }}
      />
      <div className="relative z-10 flex h-full w-full overflow-hidden">
        <div
          className={`${
            activeConversationId ? 'hidden md:flex' : 'flex w-full md:w-auto'
          } h-full shrink-0`}
        >
          <Sidebar />
        </div>
        <main
          className={`${
            activeConversationId ? 'flex' : 'hidden md:flex'
          } flex-1 flex-col overflow-hidden bg-[#050507]`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
