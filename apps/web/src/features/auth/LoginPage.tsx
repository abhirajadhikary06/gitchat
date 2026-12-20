import { Github } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '';

export function LoginPage() {
  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-slate-50 via-brand-50 to-slate-100 p-4 dark:from-slate-950 dark:via-brand-950/30 dark:to-slate-900">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-white">
            <span className="font-mono text-xl font-bold">{`{}`}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">GitChat</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Developer communication powered by GitHub &amp; GitLab identities
          </p>
        </div>

        <div className="space-y-3">
          <a
            href={`${API}/api/v1/auth/github`}
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            <Github className="h-5 w-5" />
            Continue with GitHub
          </a>

          <a
            href={`${API}/api/v1/auth/gitlab`}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M23.955 13.587l-1.342-4.135-2.664-8.189a.455.455 0 00-.867 0L16.418 9.45H7.582L4.918 1.263a.455.455 0 00-.867 0L1.386 9.45.044 13.587a.924.924 0 00.331 1.023L12 23.054l11.625-8.443a.92.92 0 00.33-1.024" />
            </svg>
            Continue with GitLab
          </a>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          By continuing you agree to use GitChat for developer collaboration.
          We never post on your behalf.
        </p>
      </div>
    </div>
  );
}
