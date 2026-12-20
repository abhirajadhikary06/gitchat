import { Sidebar } from './Sidebar';

export function AppShell({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />
      <main className="flex flex-1 flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
        {children}
      </main>
    </div>
  );
}
