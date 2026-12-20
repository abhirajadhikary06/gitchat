import { useState, useRef, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Phone, Video, MoreVertical, PhoneOff } from 'lucide-react';
import { api } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useChatStore } from '@/stores/chatStore';
import { getSocket, ClientEvents, ServerEvents } from '@/services/socket';
import { callSounds } from '@/utils/callSounds';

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
        callSounds.stop();
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        return null;
      });
    };

    const onAnswer = (event: any) => {
      const p = event?.payload ?? event;
      if (p?.type === 'answer') {
        callSounds.stop();
      }
    };

    socket.on(ServerEvents.CALL_ENDED, onCallEnded);
    socket.on(ServerEvents.CALL_SIGNAL, onAnswer);

    return () => {
      callSounds.stop();
      socket.off(ServerEvents.CALL_ENDED, onCallEnded);
      socket.off(ServerEvents.CALL_SIGNAL, onAnswer);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (!conversation) {
    return (
      <div className="flex h-14 items-center border-b border-white/[0.08] bg-[#0a0a0d] px-4">
        <div className="h-4 w-32 animate-pulse rounded bg-white/10" />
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
      callSounds.startRingback();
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
    callSounds.stop();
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
    <div className="flex h-14 items-center justify-between border-b border-white/[0.08] bg-[#0a0a0d]/95 px-4 backdrop-blur">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#F97316] to-[#F59E0B] text-sm font-bold text-white shadow-md shadow-orange-500/20">
          {title.charAt(0).toUpperCase()}
        </div>
        <div>
          <h2 className="text-sm font-semibold leading-tight text-white">{title}</h2>
          {subtitle && (
            <p className="text-xs text-zinc-400">{subtitle}</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1">
        <button
          onClick={() => startCall(false)}
          className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-[#FB923C]"
          title="Voice call"
        >
          <Phone className="h-5 w-5" />
        </button>
        <button
          onClick={() => startCall(true)}
          className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-[#FB923C]"
          title="Video call"
        >
          <Video className="h-5 w-5" />
        </button>
        <div className="relative">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            title="More options"
          >
            <MoreVertical className="h-5 w-5" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-10 z-20 w-40 rounded-xl border border-white/10 bg-[#141417] py-1 text-xs shadow-2xl">
              <button
                type="button"
                onClick={handleClearChat}
                className="block w-full px-3 py-2 text-left text-zinc-200 hover:bg-white/[0.06]"
              >
                Clear chat
              </button>
              <button
                type="button"
                onClick={handleDeleteChat}
                className="block w-full px-3 py-2 text-left text-red-400 hover:bg-red-500/10"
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
