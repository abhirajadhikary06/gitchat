import { useCallback, useEffect, useRef, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Phone, PhoneOff, Video } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage } from '@/features/auth/LoginPage';
import { ChatView } from '@/features/chat/ChatView';
import { useTheme } from '@/hooks/useTheme';
import { useAuthStore } from '@/stores/authStore';
import { useChatStore } from '@/stores/chatStore';
import { connectSocket, disconnectSocket } from '@/services/socket';
import { CallManager } from '@/services/callManager';
import type { ActiveCall, CallConversation, IncomingCall } from '@/services/callManager';

function AuthenticatedApp() {
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const setActiveConversation = useChatStore((s) => s.setActiveConversation);
  const user = useAuthStore((s) => s.user);

  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [callError, setCallError] = useState<string | null>(null);

  const callManagerRef = useRef<CallManager | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  // Keep one manager for the authenticated user. It owns the peer connection,
  // socket listeners, and media tracks for both outgoing and incoming calls.
  useEffect(() => {
    if (!user?.id) return;
    connectSocket();

    const manager = new CallManager(user.id, {
      onIncomingCall: setIncomingCall,
      onActiveCall: (call) => {
        setActiveCall(call);
        if (call) setActiveConversation(call.conversationId);
      },
      onLocalStream: setLocalStream,
      onRemoteStream: setRemoteStream,
      onError: setCallError,
    });
    callManagerRef.current = manager;

    return () => {
      manager.destroy();
      disconnectSocket();
      if (callManagerRef.current === manager) callManagerRef.current = null;
    };
  }, [user?.id, setActiveConversation]);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, activeCall?.id, activeCall?.video]);

  useEffect(() => {
    const element = activeCall?.video ? remoteVideoRef.current : remoteAudioRef.current;
    if (!element) return;
    element.srcObject = remoteStream;
    if (remoteStream) {
      element.play().catch(() => {
        // The browser may require a user gesture before allowing playback.
      });
    }
  }, [remoteStream, activeCall?.id, activeCall?.video]);

  const startCall = useCallback((conversation: CallConversation, video: boolean) => {
    void callManagerRef.current?.startCall(conversation, video);
  }, []);

  const acceptCall = useCallback((call: IncomingCall) => {
    void callManagerRef.current?.acceptCall(call);
  }, []);

  const rejectCall = useCallback((call: IncomingCall) => {
    callManagerRef.current?.rejectCall(call);
  }, []);

  const endCall = useCallback(() => {
    callManagerRef.current?.endCall();
  }, []);

  return (
    <AppShell>
      {callError && (
        <div
          role="alert"
          className="fixed left-1/2 top-4 z-[60] -translate-x-1/2 rounded-lg border border-red-500/30 bg-red-950 px-4 py-2 text-xs text-red-100 shadow-2xl"
        >
          {callError}
        </div>
      )}

      {/* Incoming call banner */}
      {incomingCall && (
        <div className="fixed right-4 top-4 z-50 flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white shadow-2xl animate-in slide-in-from-top-2">
          <div className="flex items-center gap-2">
            {incomingCall.video ? (
              <Video className="h-4 w-4 text-brand-400" />
            ) : (
              <Phone className="h-4 w-4 animate-pulse text-brand-400" />
            )}
            <span className="text-xs font-medium">
              Incoming {incomingCall.video ? 'video' : 'voice'} call…
            </span>
          </div>
          <button
            type="button"
            onClick={() => acceptCall(incomingCall)}
            className="rounded-full bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
            title="Accept"
          >
            <Phone className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => rejectCall(incomingCall)}
            className="rounded-full bg-red-600 p-1.5 text-white hover:bg-red-700"
            title="Reject"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Active call widget for both caller and receiver */}
      {activeCall && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 rounded-xl border border-slate-700 bg-slate-900 p-3 text-white shadow-2xl">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              {activeCall.video ? (
                <Video className="h-4 w-4 text-brand-400" />
              ) : (
                <Phone className="h-4 w-4 text-brand-400" />
              )}
              <span className="text-xs font-medium">
                {activeCall.video ? 'Video' : 'Voice'} call in progress
              </span>
            </div>
            <button
              type="button"
              onClick={endCall}
              className="rounded-full bg-red-600 p-1.5 text-white hover:bg-red-700"
              title="End call"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>

          {activeCall.video ? (
            <div className="grid grid-cols-2 gap-2">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                aria-label="Remote video"
                className="h-36 w-56 rounded-lg bg-black object-cover"
              />
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                aria-label="Local video"
                className="h-36 w-56 rounded-lg bg-black object-cover"
              />
            </div>
          ) : (
            <audio ref={remoteAudioRef} autoPlay />
          )}
          {!remoteStream && (
            <span className="text-[10px] text-slate-400">Connecting securely…</span>
          )}
        </div>
      )}

      {/* Main content */}
      {activeConversationId ? (
        <ChatView conversationId={activeConversationId} onStartCall={startCall} />
      ) : (
        <div className="bg-gitchat-doodle relative flex h-full flex-col items-center justify-center text-zinc-400">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,0,0,0.2),rgba(0,0,0,0.75))]" />
          <img
            src="/logo.png"
            alt="gitchat"
            className="relative z-10 mb-4 h-20 w-20 rounded-2xl shadow-[0_0_50px_rgba(249,115,22,0.35)]"
          />
          <p className="relative z-10 text-xl font-bold tracking-tight text-white">
            Welcome to gitchat
          </p>
          <p className="relative z-10 mt-1 text-sm text-zinc-400">
            Select a conversation or discover developers to start chatting
          </p>
        </div>
      )}
    </AppShell>
  );
}

export function App() {
  useTheme();
  const { user, initialized, fetchMe } = useAuthStore();

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  if (!initialized) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#F97316] border-t-transparent" />
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={user ? <AuthenticatedApp /> : <Navigate to="/login" replace />} />
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
