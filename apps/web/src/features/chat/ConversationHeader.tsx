import { useState, useRef, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Phone, Video, MoreVertical, PhoneOff } from 'lucide-react';
import { api } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useChatStore } from '@/stores/chatStore';
import { getSocket, ClientEvents, ServerEvents } from '@/services/socket';

interface Props {
  conversation: any;
}

export function ConversationHeader({ conversation }: Props) {
  const user = useAuthStore((s) => s.user);
  const setActiveConversation = useChatStore((s) => s.setActiveConversation);
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeCall, setActiveCall] = useState<{ id: string; video: boolean; startedAt: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    const socket = getSocket();

    const onCallEnded = (event: any) => {
      const p = event?.payload ?? event;
      // If the call being ended matches our active call, tear down regardless
      // of which side triggered it — both sides must clean up
      setActiveCall((current) => {
        if (!current) return null;
        if (p?.callId && p.callId !== current.id) return current; // different call
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        return null;
      });
    };

    socket.on(ServerEvents.CALL_ENDED, onCallEnded);

    return () => {
      socket.off(ServerEvents.CALL_ENDED, onCallEnded);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (!conversation) {
    return (
      <div className="flex h-14 items-center border-b border-slate-200 px-4 dark:border-slate-800">
        <div className="h-4 w-32 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
      </div>
    );
  }

  const otherMembers = (conversation.members || []).filter(
    (m: any) => m.userId !== user?.id,
  );
  const title =
    conversation.type === 'group'
      ? conversation.name || 'Group'
      : otherMembers[0]?.user?.displayName || 'Conversation';

  const subtitle =
    conversation.type === 'group'
      ? `${conversation.members?.length || 0} members`
      : otherMembers[0]?.user?.identities?.[0]
        ? `@${otherMembers[0].user.identities[0].username}`
        : '';

  const startCall = async (video = false) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video });
      streamRef.current = stream;
      const call = (await api.initiateCall(conversation.id)) as { id: string };
      setActiveCall({ id: call?.id || 'local', video, startedAt: Date.now() });
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 50);
      getSocket().emit(ClientEvents.CALL_SIGNAL, {
        conversationId: conversation.id,
        callId: call?.id,
        type: 'offer',
        video,
      });
    } catch (err) {
      console.error('Call failed', err);
    }
  };

  const endCall = () => {
    if (!activeCall) return;
    const durationSeconds = Math.round((Date.now() - activeCall.startedAt) / 1000);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (activeCall.id && activeCall.id !== 'local') {
      api.endCall(activeCall.id).catch(() => {});
      getSocket().emit(ClientEvents.CALL_END, {
        callId: activeCall.id,
        conversationId: conversation.id,
        durationSeconds,
        callType: activeCall.video ? 'video' : 'voice',
      });
    }
    setActiveCall(null);
  };

  const handleClearChat = () => {
    queryClient.setQueryData(['messages', conversation.id], {
      items: [],
      nextCursor: null,
      hasMore: false,
    });
    setMenuOpen(false);
  };

  const handleDeleteChat = async () => {
    setMenuOpen(false);
    try {
      await api.deleteConversation(conversation.id);
    } catch {
      // best-effort — still clear local state
    }
    queryClient.setQueryData(['messages', conversation.id], {
      items: [],
      nextCursor: null,
      hasMore: false,
    });
    queryClient.setQueryData(['conversations'], (old: any) =>
      Array.isArray(old) ? old.filter((c: any) => c.id !== conversation.id) : old,
    );
    setActiveConversation(null);
  };

  return (
    <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700 dark:bg-brand-900 dark:text-brand-300">
          {title.charAt(0).toUpperCase()}
        </div>
        <div>
          <h2 className="text-sm font-semibold leading-tight">{title}</h2>
          {subtitle && (
            <p className="text-xs text-slate-400">{subtitle}</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1">
        <button
          onClick={() => startCall(false)}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          title="Voice call"
        >
          <Phone className="h-5 w-5" />
        </button>
        <button
          onClick={() => startCall(true)}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          title="Video call"
        >
          <Video className="h-5 w-5" />
        </button>
        <div className="relative">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
            title="More options"
          >
            <MoreVertical className="h-5 w-5" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-10 z-20 w-40 rounded-lg border border-slate-200 bg-white py-1 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={handleClearChat}
                className="block w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Clear chat
              </button>
              <button
                type="button"
                onClick={handleDeleteChat}
                className="block w-full px-3 py-1.5 text-left text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Delete chat
              </button>
            </div>
          )}
        </div>
      </div>
      {activeCall && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 rounded-xl border border-slate-700 bg-slate-900 p-3 text-white shadow-2xl">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-medium">
              {activeCall.video ? 'Video' : 'Voice'} call with {title}
            </span>
            <button
              type="button"
              onClick={endCall}
              className="rounded-full bg-red-600 p-1.5 text-white hover:bg-red-700"
              title="End call"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
          {activeCall.video && (
            <video ref={videoRef} autoPlay muted playsInline className="h-36 w-56 rounded-lg bg-black object-cover" />
          )}
        </div>
      )}
    </div>
  );
}
