import { useEffect, useRef, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Phone, PhoneOff, Video } from 'lucide-react';
import { ServerEvents, ClientEvents } from '@gitchat/shared';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage } from '@/features/auth/LoginPage';
import { ChatView } from '@/features/chat/ChatView';
import { useTheme } from '@/hooks/useTheme';
import { useAuthStore } from '@/stores/authStore';
import { useChatStore } from '@/stores/chatStore';
import { getSocket, connectSocket, disconnectSocket } from '@/services/socket';
import { api } from '@/services/api';

interface IncomingCall {
  callId: string;
  conversationId: string;
  fromUserId: string;
  video: boolean;
}

interface ActiveCall {
  id: string;
  conversationId: string;
  video: boolean;
  startedAt: number; // Date.now()
}

function AuthenticatedApp() {
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const setActiveConversation = useChatStore((s) => s.setActiveConversation);
  const user = useAuthStore((s) => s.user);

  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // ── Connect socket eagerly so we're in user:{id} room before any call arrives
  useEffect(() => {
    const socket = connectSocket();

    const attachListeners = () => {
      // Remove stale listeners first to avoid doubles on reconnect
      socket.off(ServerEvents.CALL_INCOMING, onCallIncoming);
      socket.off(ServerEvents.CALL_ACCEPTED, onCallAccepted);
      socket.off(ServerEvents.CALL_REJECTED, onCallRejected);
      socket.off(ServerEvents.CALL_ENDED, onCallEnded);

      socket.on(ServerEvents.CALL_INCOMING, onCallIncoming);
      socket.on(ServerEvents.CALL_ACCEPTED, onCallAccepted);
      socket.on(ServerEvents.CALL_REJECTED, onCallRejected);
      socket.on(ServerEvents.CALL_ENDED, onCallEnded);
    };

    const onCallIncoming = (event: any) => {
      const p = event?.payload ?? event;
      if (!p?.fromUserId || p.fromUserId === user?.id) return;
      setIncomingCall({
        callId: p.callId,
        conversationId: p.conversationId,
        fromUserId: p.fromUserId,
        video: p.video ?? false,
      });
    };

    const onCallAccepted = (event: any) => {
      const p = event?.payload ?? event;
      // Caller's side: when receiver accepts, mark call as active
      if (p?.acceptedBy !== user?.id) {
        setActiveCall((prev) => prev ? prev : null); // already set by startCall
      }
    };

    const onCallRejected = (event: any) => {
      const p = event?.payload ?? event;
      if (p?.rejectedBy !== user?.id) {
        // Caller hears rejection — end the call UI
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setActiveCall(null);
      }
    };

    const onCallEnded = (_event: any) => {
      // Either side ended — tear down this side unconditionally
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setActiveCall(null);
      setIncomingCall(null);
    };

    // Attach immediately and re-attach after reconnect
    attachListeners();
    socket.on('connect', attachListeners);

    return () => {
      socket.off('connect', attachListeners);
      socket.off(ServerEvents.CALL_INCOMING, onCallIncoming);
      socket.off(ServerEvents.CALL_ACCEPTED, onCallAccepted);
      socket.off(ServerEvents.CALL_REJECTED, onCallRejected);
      socket.off(ServerEvents.CALL_ENDED, onCallEnded);
      disconnectSocket();
    };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Accept incoming call
  const acceptCall = async (call: IncomingCall) => {
    setIncomingCall(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: call.video,
      });
      streamRef.current = stream;

      if (call.callId) await api.acceptCall(call.callId).catch(() => {});

      setActiveCall({
        id: call.callId,
        conversationId: call.conversationId,
        video: call.video,
        startedAt: Date.now(),
      });
      setActiveConversation(call.conversationId);

      getSocket().emit(ClientEvents.CALL_ACCEPT, {
        callId: call.callId,
        conversationId: call.conversationId,
      });

      // Show local video
      setTimeout(() => {
        if (videoRef.current && stream) videoRef.current.srcObject = stream;
      }, 50);
    } catch (err) {
      console.error('Failed to accept call', err);
    }
  };

  // ── Reject incoming call
  const rejectCall = (call: IncomingCall) => {
    setIncomingCall(null);
    if (call.callId) api.rejectCall(call.callId).catch(() => {});
    getSocket().emit(ClientEvents.CALL_REJECT, {
      callId: call.callId,
      conversationId: call.conversationId,
    });
  };

  // ── End active call (called from the floating call UI)
  const endActiveCall = () => {
    if (!activeCall) return;
    const durationSeconds = Math.round((Date.now() - activeCall.startedAt) / 1000);

    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;

    if (activeCall.id) api.endCall(activeCall.id).catch(() => {});

    getSocket().emit(ClientEvents.CALL_END, {
      callId: activeCall.id,
      conversationId: activeCall.conversationId,
      durationSeconds,
      callType: activeCall.video ? 'video' : 'voice',
    });

    setActiveCall(null);
  };

  return (
    <AppShell>
      {/* ── Incoming call banner ── */}
      {incomingCall && (
        <div className="fixed right-4 top-4 z-50 flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white shadow-2xl animate-in slide-in-from-top-2">
          <div className="flex items-center gap-2">
            {incomingCall.video ? (
              <Video className="h-4 w-4 text-brand-400" />
            ) : (
              <Phone className="h-4 w-4 text-brand-400 animate-pulse" />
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

      {/* ── Active call floating widget (receiver side) ── */}
      {activeCall && !activeCall.id.startsWith('local') && (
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
              onClick={endActiveCall}
              className="rounded-full bg-red-600 p-1.5 text-white hover:bg-red-700"
              title="End call"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
          {activeCall.video && (
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="h-36 w-56 rounded-lg bg-black object-cover"
            />
          )}
        </div>
      )}

      {/* ── Main content ── */}
      {activeConversationId ? (
        <ChatView conversationId={activeConversationId} />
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
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/"
        element={user ? <AuthenticatedApp /> : <Navigate to="/login" replace />}
      />
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
