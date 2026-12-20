import { Github, GitPullRequest, CheckCheck, Video, MapPin, ShieldCheck, Sparkles } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '';

export function LoginPage() {
  return (
    <div className="relative flex h-screen w-full flex-col justify-between overflow-hidden bg-[#060608] text-slate-100">
      {/* Warm/cool ambient glow behind the central showcase */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 45% at 50% 55%, rgba(249, 115, 22, 0.16), rgba(56, 189, 248, 0.08) 45%, transparent 75%)',
        }}
      />

      {/* Minimal Top Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between px-6 py-4">
        <div className="flex items-center gap-2.5">
          <img src="/favicon.svg" alt="gitchat" className="h-8 w-8 rounded-lg shadow-lg shadow-orange-500/20" />
          <span className="text-base font-bold tracking-tight text-white">gitchat</span>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-medium text-slate-300 backdrop-blur">
          <Sparkles className="h-3 w-3 text-amber-400" />
          <span>Built for GitHub &amp; GitLab Engineers</span>
        </div>
      </header>

      {/* Centered Hero + Integrated OAuth */}
      <section className="relative z-10 mx-auto flex max-w-3xl shrink-0 flex-col items-center px-6 text-center">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
          Real-time developer communication
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
          The developer chat that{' '}
          <span className="bg-gradient-to-r from-orange-400 via-amber-300 to-sky-400 bg-clip-text text-transparent">
            actually ships
          </span>
        </h1>
        <p className="mt-2.5 max-w-lg text-xs text-slate-400 sm:text-sm">
          Discover engineers by handle, share PRs &amp; issues with rich previews, and jump into 1:1 WebRTC calls.
        </p>

        {/* Integrated Login Buttons */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <a
            href={`${API}/api/v1/auth/github`}
            className="flex items-center gap-2.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-white/10 transition hover:scale-[1.02] hover:bg-slate-100"
          >
            <Github className="h-4 w-4" />
            Continue with GitHub
          </a>
          <a
            href={`${API}/api/v1/auth/gitlab`}
            className="flex items-center gap-2.5 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:scale-[1.02] hover:border-white/30 hover:bg-white/10"
          >
            <svg className="h-4 w-4 text-orange-400" viewBox="0 0 24 24" fill="currentColor">
              <path d="M23.955 13.587l-1.342-4.135-2.664-8.189a.455.455 0 00-.867 0L16.418 9.45H7.582L4.918 1.263a.455.455 0 00-.867 0L1.386 9.45.044 13.587a.924.924 0 00.331 1.023L12 23.054l11.625-8.443a.92.92 0 00.33-1.024" />
            </svg>
            Continue with GitLab
          </a>
        </div>
      </section>

      {/* Central Showcase Mockup + Floating Bento Cards */}
      <section className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-6 py-4">
        <div className="relative flex w-full max-w-4xl items-center justify-center">
          {/* Left Floating Cards */}
          <div className="hidden w-60 -rotate-2 space-y-3 lg:block">
            <div className="rounded-2xl border border-white/10 bg-[#111115]/90 p-3.5 shadow-2xl backdrop-blur">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <GitPullRequest className="h-4 w-4 text-purple-400" />
                <span>PR #142 · Merged</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                feat: WebRTC + S3 media previews
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#111115]/90 p-3.5 shadow-2xl backdrop-blur">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Video className="h-4 w-4 text-emerald-400" />
                <span>1:1 WebRTC Calls</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Low-latency voice &amp; video in browser
              </p>
            </div>
          </div>

          {/* Center Phone / App Frame */}
          <div className="mx-4 w-full max-w-sm rounded-3xl border border-white/15 bg-[#0d0d11] p-4 shadow-2xl shadow-orange-500/10">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 rounded-full bg-gradient-to-br from-sky-400 to-indigo-500" />
                <div>
                  <div className="text-xs font-semibold text-white">@octocat</div>
                  <div className="text-[10px] text-emerald-400">online</div>
                </div>
              </div>
              <div className="flex gap-1.5 text-slate-400">
                <Video className="h-4 w-4" />
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-white/10 px-3 py-2 text-slate-200">
                Hey! Just pushed the fix for <span className="font-mono text-sky-300">gitchat#142</span>
              </div>
              <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-2 text-white">
                <div>Looks clean, merging now!</div>
                <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white/80">
                  <span>19:04</span>
                  <CheckCheck className="h-3 w-3 text-emerald-200" />
                </div>
              </div>
            </div>
          </div>

          {/* Right Floating Cards */}
          <div className="hidden w-60 rotate-2 space-y-3 lg:block">
            <div className="rounded-2xl border border-white/10 bg-[#111115]/90 p-3.5 shadow-2xl backdrop-blur">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <MapPin className="h-4 w-4 text-sky-400" />
                <span>OpenStreetMap Pins</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Share live coordinates with blue OSM pins
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#111115]/90 p-3.5 shadow-2xl backdrop-blur">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <ShieldCheck className="h-4 w-4 text-amber-400" />
                <span>Minimal OAuth Scopes</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                We never post or push on your behalf
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Compact Footer */}
      <footer className="relative z-10 shrink-0 pb-3 text-center text-[11px] text-slate-500">
        gitchat · Open Source Developer Messaging
      </footer>
    </div>
  );
}
