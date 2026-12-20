import { Github, MessageSquare, Video, Search, GitPullRequest, ShieldCheck, Sparkles } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '';

const FEATURES = [
  {
    icon: Search,
    title: 'Developer Discovery',
    desc: 'Instant fuzzy search by GitHub/GitLab handle.',
  },
  {
    icon: MessageSquare,
    title: 'Real-Time Messaging',
    desc: 'Media previews, read receipts & location pins.',
  },
  {
    icon: Video,
    title: 'WebRTC Calls',
    desc: '1:1 voice & video calls directly in-browser.',
  },
  {
    icon: GitPullRequest,
    title: 'GitHub-Native Cards',
    desc: 'Rich inline previews for issues, PRs & repos.',
  },
];

export function LoginPage() {
  return (
    <div className="relative flex h-screen w-full flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Ambient background glow + subtle grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 25%, rgba(56, 189, 248, 0.35), transparent 45%), radial-gradient(circle at 80% 75%, rgba(99, 102, 241, 0.35), transparent 45%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      {/* Top Navigation */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-indigo-600 text-white shadow-lg shadow-brand-500/25">
            <span className="font-mono text-sm font-bold">{`{}`}</span>
          </div>
          <span className="text-lg font-bold tracking-tight text-white">GitChat</span>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-xs font-medium text-slate-300 backdrop-blur">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span>Open Source · Built for Engineers</span>
        </div>
      </header>

      {/* Main Single-Viewport Hero + Integrated Login */}
      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-10 px-6 pb-6 lg:grid-cols-12">
        {/* Left: Hero, Feature Grid & Mini Preview */}
        <div className="space-y-6 lg:col-span-7">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-500/30 bg-brand-500/10 px-3 py-1 text-xs font-medium text-brand-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Developer-first real-time communication</span>
          </div>

          <div>
            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              Where developers{' '}
              <span className="bg-gradient-to-r from-brand-400 via-sky-300 to-indigo-400 bg-clip-text text-transparent">
                connect &amp; ship
              </span>
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
              Skip the noise. Discover engineers by their GitHub or GitLab identity, share code &amp; PRs with rich previews, and jump into 1:1 WebRTC calls.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="group rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5 backdrop-blur transition hover:border-brand-500/40 hover:bg-slate-900/90"
              >
                <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-500/15 text-brand-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span>{title}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-400">{desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Glassmorphic Login Card */}
        <div className="lg:col-span-5">
          <div className="relative mx-auto w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/85 p-7 shadow-2xl shadow-black/50 backdrop-blur-xl">
            <div className="mb-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-indigo-600 text-white shadow-lg shadow-brand-500/25">
                <span className="font-mono text-lg font-bold">{`{}`}</span>
              </div>
              <h2 className="text-xl font-bold tracking-tight text-white">Sign in to GitChat</h2>
              <p className="mt-1 text-xs text-slate-400">
                Authenticate with your developer account
              </p>
            </div>

            <div className="space-y-3">
              <a
                href={`${API}/api/v1/auth/github`}
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-slate-100"
              >
                <Github className="h-5 w-5" />
                Continue with GitHub
              </a>

              <a
                href={`${API}/api/v1/auth/gitlab`}
                className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-3 text-sm font-semibold text-slate-100 transition hover:border-slate-600 hover:bg-slate-800"
              >
                <svg className="h-5 w-5 text-orange-400" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M23.955 13.587l-1.342-4.135-2.664-8.189a.455.455 0 00-.867 0L16.418 9.45H7.582L4.918 1.263a.455.455 0 00-.867 0L1.386 9.45.044 13.587a.924.924 0 00.331 1.023L12 23.054l11.625-8.443a.92.92 0 00.33-1.024" />
                </svg>
                Continue with GitLab
              </a>
            </div>

            <div className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Minimal OAuth scopes · We never post on your behalf</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
