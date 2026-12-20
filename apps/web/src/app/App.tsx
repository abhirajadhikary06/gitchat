import { useEffect, useRef, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Phone, PhoneOff, Video } from 'lucide-react';
import { ServerEvents } from '@gitchat/shared';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage } from '@/features/auth/LoginPage';
import { ChatView } from '@/features/chat/ChatView';
import { useTheme } from '@/hooks/useTheme';
import { useAuthStore } from '@/stores/authStore';
import { useChatStore } from '@/stores/chatStore';
import { getSocket, disconnectSocket } from '@/services/socket';
import { api } from '@/services/api';

function AuthenticatedApp() {
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const setActiveConversation = useChatStore((s) => s.setActiveConversation);
  const user = useAuthStore((s) => s.user);
  const [incomingCall, setIncomingCall] = useState<{
    callId: string;
    conversationId: string;
    fromUserId: string;
    video: boolean;
  } | null>(null);
  // Track active call state so the caller's UI can ring too
  const ringtoneRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const socket = getSocket();

    // Server now emits CALL_INCOMING to notify other members of a new call
    const onCallIncoming = (event: any) => {
      const p = event?.payload ?? event;
      if (p?.fromUserId && p.fromUserId !== user?.id) {
        setIncomingCall({
          callId: p.callId,
          conversationId: p.conversationId,
          fromUserId: p.fromUserId,
          video: p.video ?? false,
        });
      }
    };

    socket.on(ServerEvents.CALL_INCOMING, onCallIncoming);
    return () => {
      socket.off(ServerEvents.CALL_INCOMING, onCallIncoming);
      disconnectSocket();
    };
  }, [user?.id]);

  return (
    <AppShell>
      {incomingCall && (
        <div className="fixed right-4 top-4 z-50 flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white shadow-2xl">
          <div className="flex items-center gap-2">
            {incomingCall.video ? (
              <Video className="h-4 w-4 text-brand-400" />
            ) : (
              <Phone className="h-4 w-4 text-brand-400" />
            )}
            <span className="text-xs font-medium">
              Incoming {incomingCall.video ? 'video' : 'voice'} call…
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (incomingCall.callId) api.acceptCall(incomingCall.callId).catch(() => {});
              setActiveConversation(incomingCall.conversationId);
              setIncomingCall(null);
            }}
            className="rounded-full bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
            title="Accept"
          >
            <Phone className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (incomingCall.callId) api.rejectCall(incomingCall.callId).catch(() => {});
              setIncomingCall(null);
            }}
            className="rounded-full bg-red-600 p-1.5 text-white hover:bg-red-700"
            title="Reject"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      )}
      {activeConversationId ? (
        <ChatView conversationId={activeConversationId} />
      ) : (
        <div className="flex h-full flex-col items-center justify-center text-slate-400">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800">
            <span className="font-mono text-2xl font-bold text-brand-600">{`{}`}</span>
          </div>
          <p className="text-lg font-medium text-slate-600 dark:text-slate-300">
            Welcome to GitChat
          </p>
          <p className="mt-1 text-sm">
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
