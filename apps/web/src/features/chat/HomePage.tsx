import { useQuery } from '@tanstack/react-query';
import { Activity, Database, HardDrive, Server } from 'lucide-react';

interface HealthResponse {
  status: 'ok' | 'degraded' | 'error';
  timestamp: string;
  version: string;
  services: Record<
    string,
    { status: 'up' | 'down' | 'unknown'; latencyMs?: number; message?: string }
  >;
}

async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/v1/health');
  if (!res.ok) throw new Error('Health check failed');
  return res.json();
}

const serviceIcons: Record<string, typeof Database> = {
  database: Database,
  redis: Server,
  storage: HardDrive,
};

export function HomePage() {
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
  });

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="flex h-14 items-center justify-between border-b border-slate-200 px-6 dark:border-slate-800">
        <div>
          <h1 className="text-lg font-semibold">Welcome to GitChat</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Developer communication platform
          </p>
        </div>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="btn-secondary text-xs"
        >
          <Activity className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh status
        </button>
      </header>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {/* Hero */}
          <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-brand-50 to-white p-8 dark:border-slate-800 dark:from-brand-950/40 dark:to-slate-900">
            <h2 className="text-2xl font-bold tracking-tight">
              Phase 1 — Foundation
            </h2>
            <p className="mt-2 text-slate-600 dark:text-slate-400">
              The monorepo, NestJS API, React frontend, Prisma schema, Supabase
              Storage client, and Layerbase Redis client are online. Connect
              your environment variables to exercise the full health checks.
            </p>
            <ul className="mt-4 grid gap-2 text-sm text-slate-600 dark:text-slate-400 sm:grid-cols-2">
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                pnpm + Turborepo monorepo
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                NestJS modular backend
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                React + Vite + Tailwind
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Prisma + Supabase schema
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Redis (Layerbase) client
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Health endpoints + CI
              </li>
            </ul>
          </div>

          {/* Health panel */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold">System Health</h3>
              {data && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    data.status === 'ok'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : data.status === 'degraded'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                        : 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                  }`}
                >
                  {data.status.toUpperCase()}
                </span>
              )}
            </div>

            {isLoading && (
              <p className="text-sm text-slate-500">Checking services…</p>
            )}

            {error && (
              <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
                Unable to reach the API. Start the server with{' '}
                <code className="font-mono text-xs">pnpm --filter @gitchat/server dev</code>
              </div>
            )}

            {data && (
              <div className="space-y-3">
                {Object.entries(data.services).map(([name, svc]) => {
                  const Icon = serviceIcons[name] ?? Server;
                  return (
                    <div
                      key={name}
                      className="flex items-center justify-between rounded-lg border border-slate-100 px-4 py-3 dark:border-slate-800"
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="h-4 w-4 text-slate-400" />
                        <span className="text-sm font-medium capitalize">{name}</span>
                      </div>
                      <div className="flex items-center gap-3 text-sm">
                        {svc.latencyMs !== undefined && (
                          <span className="text-slate-400">{svc.latencyMs} ms</span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${
                            svc.status === 'up'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                              : svc.status === 'down'
                                ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              svc.status === 'up'
                                ? 'bg-emerald-500'
                                : svc.status === 'down'
                                  ? 'bg-red-500'
                                  : 'bg-slate-400'
                            }`}
                          />
                          {svc.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
                <p className="pt-2 text-xs text-slate-400">
                  v{data.version} · {new Date(data.timestamp).toLocaleString()}
                </p>
              </div>
            )}
          </div>

          {/* Next steps */}
          <div className="rounded-2xl border border-dashed border-slate-300 p-6 dark:border-slate-700">
            <h3 className="font-semibold">Next milestone — Phase 2: Authentication</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              GitHub & GitLab OAuth, session management, account linking, and secure
              cookie-based sessions.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
