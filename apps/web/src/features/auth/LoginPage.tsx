import { Github, GitPullRequest, CheckCheck, Video, MapPin, ShieldCheck, CircleDot } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '';

export function LoginPage() {
  return (
    <div className="relative flex h-screen w-full flex-col justify-between overflow-hidden bg-black text-white select-none">
      {/* Fiery orange ambient backdrop glow inspired by reference */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 62%, rgba(249, 115, 22, 0.34), rgba(245, 158, 11, 0.14) 30%, rgba(0, 0, 0, 0) 64%)',
        }}
      />

      {/* Giant subtle bottom watermark echoing reference */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -bottom-10 z-0 text-center font-black tracking-tighter text-white/[0.035]"
        style={{ fontSize: 'clamp(7rem, 21vw, 17rem)', lineHeight: 0.85 }}
      >
        gitchat
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-20 mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between px-6 py-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="gitchat"
            className="h-8 w-8 rounded-[9px] shadow-lg shadow-orange-500/30"
          />
          <span className="text-[15px] font-bold tracking-tight text-white">gitchat</span>
        </div>

        <div className="flex items-center gap-4 text-xs font-medium text-zinc-400">
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Minimal OAuth Scopes
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold text-zinc-200">
            Open Source
          </span>
        </div>
      </header>

      {/* Hero Headline + Integrated Pill CTAs */}
      <section className="relative z-20 mx-auto flex max-w-2xl shrink-0 flex-col items-center px-6 pt-1 text-center">
        <p className="mb-2 text-[11px] font-medium tracking-wide text-zinc-500">
          Built for GitHub &amp; GitLab developers
        </p>
        <h1 className="text-3xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl">
          The developer chat that
          <br />
          gets things{' '}
          <span className="bg-gradient-to-r from-[#F97316] via-[#FB923C] to-[#FBBF24] bg-clip-text text-transparent">
            shipped
          </span>
        </h1>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <a
            href={`${API}/api/v1/auth/github`}
            className="flex items-center gap-2 rounded-full border border-white/20 bg-[#111114] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-black/50 transition hover:scale-[1.03] hover:border-white/35 hover:bg-[#1a1a1f] active:scale-[0.99]"
          >
            <Github className="h-4 w-4" />
            Continue with GitHub
          </a>
          <a
            href={`${API}/api/v1/auth/gitlab`}
            className="flex items-center gap-2 rounded-full border border-white/15 bg-[#141417] px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:scale-[1.03] hover:border-orange-500/50 hover:bg-[#1c1c21] active:scale-[0.99]"
          >
            <svg className="h-4 w-4 text-[#F97316]" viewBox="0 0 24 24" fill="currentColor">
              <path d="M23.955 13.587l-1.342-4.135-2.664-8.189a.455.455 0 00-.867 0L16.418 9.45H7.582L4.918 1.263a.455.455 0 00-.867 0L1.386 9.45.044 13.587a.924.924 0 00.331 1.023L12 23.054l11.625-8.443a.92.92 0 00.33-1.024" />
            </svg>
            Continue with GitLab
          </a>
        </div>
      </section>

      {/* Reference-Inspired Center Phone Showcase + Floating Notifications + Stickers */}
      <section className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-6 pt-4">
        <div className="relative flex w-full items-center justify-center">
          {/* Left Floating Notification Stack */}
          <div className="mr-6 hidden w-64 flex-col gap-2.5 lg:flex">
            <div className="mb-0.5 flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F97316]" />
              Live Notifications
            </div>
            {[
              {
                title: 'gitchat',
                time: 'now',
                text: 'PR #142 merged — WebRTC calling & S3 media ready.',
                icon: <GitPullRequest className="h-3.5 w-3.5 text-purple-400" />,
              },
              {
                title: 'gitchat',
                time: '2m',
                text: 'Issue #87 opened — Add fuzzy search for GitLab handles.',
                icon: <CircleDot className="h-3.5 w-3.5 text-emerald-400" />,
              },
              {
                title: 'gitchat',
                time: '5m',
                text: 'Incoming video call from @octocat…',
                icon: <Video className="h-3.5 w-3.5 text-[#0A84FF]" />,
              },
            ].map((item, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-[#141417]/90 p-3 shadow-2xl backdrop-blur-xl"
                style={{ transform: `rotate(${idx === 0 ? -1.5 : idx === 1 ? 0.5 : -1}deg)` }}
              >
                <img src="/logo.png" alt="" className="mt-0.5 h-7 w-7 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1 font-semibold text-white">
                      {item.title} {item.icon}
                    </span>
                    <span className="text-zinc-500">{item.time}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-zinc-400">{item.text}</p>
                </div>
              </div>
            ))}

            {/* Die-cut sticker badge */}
            <div className="mt-1 inline-flex w-fit -rotate-6 items-center gap-1.5 rounded-xl border-[3px] border-white bg-black px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white shadow-xl">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Zero Bloat · Fast
            </div>
          </div>

          {/* Center Phone Showcase Frame */}
          <div className="relative z-10 w-[290px] sm:w-[320px] rounded-[2.4rem] border-[4px] border-zinc-800 bg-[#0d0d10] p-2 shadow-[0_0_90px_rgba(249,115,22,0.38)]">
            <div className="overflow-hidden rounded-[2rem] bg-[#09090b]">
              {/* Orange-amber hero header echoing Uncle Rudy card */}
              <div className="relative flex flex-col items-center justify-center bg-gradient-to-br from-[#F97316] via-[#FB923C] to-[#F59E0B] px-5 pb-4 pt-5">
                {/* Dynamic island pill */}
                <div className="mb-3 h-4 w-20 rounded-full bg-black/90" />
                <div className="flex w-full items-center justify-between">
                  <div className="rounded-xl bg-white px-2.5 py-1 text-[10px] font-bold leading-tight text-black shadow-md -rotate-3">
                    Stop juggling tabs.
                    <br />
                    Ship in gitchat.
                  </div>
                  <img
                    src="/logo.png"
                    alt="gitchat mascot"
                    className="h-14 w-14 rounded-2xl border-2 border-white/60 shadow-xl"
                  />
                </div>
              </div>

              {/* Today / Active Chat Feed */}
              <div className="space-y-2.5 px-4 pb-5 pt-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">Today</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F97316]">
                    Live
                  </span>
                </div>

                <div className="space-y-2 text-[11px]">
                  <div className="flex items-start gap-2 rounded-xl bg-white/[0.04] px-3 py-2 border border-white/[0.06]">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-zinc-100">@octocat</p>
                      <p className="truncate text-zinc-400">Merged PR #142, ready for deploy!</p>
                    </div>
                  </div>
                  <div className="ml-auto w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-r from-[#F97316] to-[#F59E0B] px-3 py-2 text-white shadow-md shadow-orange-500/20">
                    <p className="font-medium">Awesome — pushing v0.1 now 🚀</p>
                    <div className="mt-0.5 flex items-center justify-end gap-1 text-[9px] text-white/85">
                      <span>19:21</span>
                      <CheckCheck className="h-3 w-3 text-emerald-200" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Floating Widget + Die-cut Stickers */}
          <div className="ml-6 hidden w-64 flex-col items-start gap-3 lg:flex">
            {/* Die-cut sticker badge */}
            <div className="ml-4 inline-flex rotate-6 items-center gap-1.5 rounded-xl border-[3px] border-white bg-[#141417] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-white shadow-xl">
              <span className="text-[#F97316]">1:1</span> WebRTC Calls
            </div>

            {/* Dark Widget Card matching reference right widget */}
            <div className="w-full rounded-2xl border border-white/10 bg-[#141417]/95 p-3.5 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    Real-Time Sync
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-zinc-300">
                    GitHub PRs, OSM location pins, audio, video &amp; PDFs — all inline.
                  </p>
                </div>
                <img
                  src="/logo.png"
                  alt=""
                  className="h-12 w-12 shrink-0 rounded-xl border border-white/10"
                />
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-white/[0.07] pt-2 text-[10px] text-zinc-500">
                <span className="flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-[#2B82CB]" />
                  OpenStreetMap Pins
                </span>
                <span className="font-mono text-[#F97316]">v0.1</span>
              </div>
            </div>

            <div className="inline-flex -rotate-3 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-[10px] font-semibold text-zinc-300">
              <Github className="h-3 w-3" />
              GitHub &amp; GitLab Identities
            </div>
          </div>
        </div>
      </section>

      {/* Slim Footer */}
      <footer className="relative z-20 flex shrink-0 items-center justify-between px-6 pb-3 text-[11px] text-zinc-600">
        <span>gitchat · crafted for developers</span>
        <span>we never post on your behalf</span>
      </footer>
    </div>
  );
}
