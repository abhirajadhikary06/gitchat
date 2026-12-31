import { useState, useRef, useCallback, useEffect } from 'react';
import { Send, MapPin, Mic, Image, Film, Music, Paperclip, Smile, Plus, X } from 'lucide-react';
import { getSocket, ClientEvents } from '@/services/socket';
import { api } from '@/services/api';

const QUICK_EMOJIS = [
  '😀', '😂', '🤣', '😍', '😎', '🤔', '😅', '🙌',
  '👍', '👎', '❤️', '🔥', '🚀', '✅', '🎉', '💯',
  '👀', '🙏', '💡', '⚡', '🐛', '🔧', '📦', '⭐',
];

interface Props {
  conversationId: string;
  onSend: (content: string) => void;
  replyTo?: { id: string; content: string | null; sender?: { displayName?: string } } | null;
  onCancelReply?: () => void;
}

interface VoiceRecording {
  stream: MediaStream;
  recorder: MediaRecorder;
  chunks: Blob[];
  uploadOnStop: boolean;
  stopped: boolean;
  streamStopped: boolean;
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // The track may already have ended.
    }
  });
}

function stopRecordingStream(recording: VoiceRecording) {
  if (recording.streamStopped) return;
  recording.streamStopped = true;
  stopStream(recording.stream);
}

function stopVoiceRecording(recording: VoiceRecording, upload: boolean) {
  recording.uploadOnStop = upload;
  if (recording.stopped) return;
  recording.stopped = true;
  try {
    if (recording.recorder.state !== 'inactive') {
      recording.recorder.stop();
    }
  } catch {
    // Always release the stream, even if the recorder cannot be stopped.
  } finally {
    stopRecordingStream(recording);
  }
}

export function MessageComposer({ conversationId, onSend, replyTo, onCancelReply }: Props) {
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const typingTimeout = useRef<ReturnType<typeof setTimeout>>();
  const fileRef = useRef<HTMLInputElement>(null);
  const audioFileRef = useRef<HTMLInputElement>(null);
  const videoFileRef = useRef<HTMLInputElement>(null);
  const anyFileRef = useRef<HTMLInputElement>(null);
  const recordingRef = useRef<VoiceRecording | null>(null);
  const startRequestRef = useRef(0);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);

  const emitTyping = useCallback(
    (start: boolean) => {
      const socket = getSocket();
      socket.emit(start ? ClientEvents.TYPING_START : ClientEvents.TYPING_STOP, {
        conversationId,
      });
    },
    [conversationId],
  );

  const handleChange = (value: string) => {
    setText(value);
    emitTyping(true);
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => emitTyping(false), 2000);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text);
    setText('');
    emitTyping(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const shareLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const content = JSON.stringify({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        label: null,
        sharedAt: new Date().toISOString(),
      });
      // Send via socket so the gateway broadcasts to the whole room (including sender)
      getSocket().emit(ClientEvents.MESSAGE_SEND, {
        conversationId,
        content,
        type: 'location',
        idempotencyKey: crypto.randomUUID(),
      });
    });
  };

  const uploadAndSend = async (file: File) => {
    const MAX_SIZE = 9 * 1024 * 1024; // 9 MB
    if (file.size > MAX_SIZE) {
      alert(`File too large. Maximum size is 9 MB (this file is ${(file.size / 1024 / 1024).toFixed(1)} MB).`);
      return;
    }
    setUploading(true);
    try {
      // Use a safe MIME type fallback for unknown types so the server accepts it
      const safeMime = file.type || 'application/octet-stream';

      const { storageKey, uploadUrl } = await api.getUploadUrl({
        fileName: file.name,
        mimeType: safeMime,
        sizeBytes: file.size,
        purpose: 'attachment',
      });

      await fetch(uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': safeMime },
      });

      const msgType = safeMime.startsWith('image/')
        ? 'image'
        : safeMime.startsWith('video/')
          ? 'video'
          : safeMime.startsWith('audio/')
            ? 'audio'
            : 'document';

      getSocket().emit(ClientEvents.MESSAGE_SEND, {
        conversationId,
        content: file.name,
        type: msgType,
        idempotencyKey: crypto.randomUUID(),
        attachments: [{ storageKey, fileName: file.name, mimeType: safeMime, sizeBytes: file.size }],
      });
    } catch (err) {
      console.error('Upload failed', err);
    } finally {
      setUploading(false);
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadAndSend(file);
    e.target.value = '';
  };

  const stopRecording = useCallback((upload = true) => {
    // Invalidate a pending getUserMedia request as well as an active recorder.
    startRequestRef.current += 1;
    startingRef.current = false;
    const current = recordingRef.current;
    try {
      if (current) {
        recordingRef.current = null;
        stopVoiceRecording(current, upload);
      }
    } finally {
      if (mountedRef.current) setRecording(false);
    }
  }, []);

  const startRecording = async () => {
    if (startingRef.current || recordingRef.current) return;

    startingRef.current = true;
    const requestId = ++startRequestRef.current;
    let stream: MediaStream | null = null;
    let session: VoiceRecording | null = null;

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // The pointer may have left, or the component may have unmounted, while
      // permission was being requested. Never leave that late stream running.
      if (!mountedRef.current || requestId !== startRequestRef.current) {
        stopStream(stream);
        return;
      }

      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType });
      const currentSession: VoiceRecording = {
        stream,
        recorder,
        chunks: [],
        uploadOnStop: true,
        stopped: false,
        streamStopped: false,
      };
      session = currentSession;
      recordingRef.current = currentSession;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) currentSession.chunks.push(event.data);
      };
      recorder.onstop = async () => {
        currentSession.stopped = true;
        stopRecordingStream(currentSession);
        if (recordingRef.current === currentSession) {
          recordingRef.current = null;
          if (mountedRef.current) setRecording(false);
        }
        if (!currentSession.uploadOnStop || !mountedRef.current) return;

        const blob = new Blob(currentSession.chunks, { type: mimeType });
        const ext = mimeType.includes('webm') ? 'webm' : 'ogg';
        const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: mimeType });
        await uploadAndSend(file);
      };
      recorder.start();

      if (!mountedRef.current || requestId !== startRequestRef.current) {
        if (recordingRef.current === currentSession) recordingRef.current = null;
        stopVoiceRecording(currentSession, false);
        return;
      }

      setRecording(true);
    } catch (err) {
      // getUserMedia can succeed before recorder construction or start fails.
      // In either case, the acquired stream must still be released.
      if (session) {
        if (recordingRef.current === session) recordingRef.current = null;
        stopVoiceRecording(session, false);
      } else {
        stopStream(stream);
      }
      if (mountedRef.current && requestId === startRequestRef.current) {
        setRecording(false);
        console.error('Mic access denied', err);
      }
    } finally {
      if (requestId === startRequestRef.current) startingRef.current = false;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopRecording(false);
    };
  }, [stopRecording]);

  return (
    <div className="border-t border-white/[0.08] bg-[#0a0a0d]">
      {replyTo && (
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] bg-white/[0.03] px-3 py-2 text-xs">
          <div className="min-w-0 flex-1 border-l-2 border-[#F97316] pl-2.5">
            <p className="font-semibold text-[#FB923C]">
              Replying to {replyTo.sender?.displayName || 'message'}
            </p>
            <p className="truncate text-zinc-400">{replyTo.content || 'Attachment'}</p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-white"
            title="Cancel reply"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    <form
      onSubmit={handleSubmit}
      className="flex items-end gap-2 border-t border-white/[0.08] bg-[#0a0a0d] p-3"
    >
      <div className="relative flex gap-0.5">
        {/* Mobile + toggle to keep textarea wide */}
        <button
          type="button"
          onClick={() => setShowTools((v) => !v)}
          className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-[#FB923C] sm:hidden"
          title="More tools"
        >
          <Plus className={`h-5 w-5 transition-transform ${showTools ? 'rotate-45 text-[#FB923C]' : ''}`} />
        </button>
        <div
          className={`${
            showTools
              ? 'absolute bottom-12 left-0 z-30 flex items-center gap-1 rounded-2xl border border-white/10 bg-[#141417] p-1.5 shadow-2xl'
              : 'hidden'
          } sm:static sm:flex sm:gap-0.5 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none`}
        >
        {/* Any file (Paperclip) — max 9 MB, any type */}
        <button
          type="button"
          onClick={() => anyFileRef.current?.click()}
          disabled={uploading}
          className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-[#FB923C] disabled:opacity-40"
          title="Attach any file (max 9 MB)"
        >
          <Paperclip className="h-4.5 w-4.5" />
        </button>
        {/* Image picker */}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-[#FB923C] disabled:opacity-40"
          title="Attach image / file"
        >
          <Image className="h-4.5 w-4.5" />
        </button>
        {/* Video picker */}
        <button
          type="button"
          onClick={() => videoFileRef.current?.click()}
          disabled={uploading}
          className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-[#FB923C] disabled:opacity-40"
          title="Attach video"
        >
          <Film className="h-4.5 w-4.5" />
        </button>
        {/* Audio file picker */}
        <button
          type="button"
          onClick={() => audioFileRef.current?.click()}
          disabled={uploading}
          className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-[#FB923C] disabled:opacity-40"
          title="Attach audio file"
        >
          <Music className="h-4.5 w-4.5" />
        </button>
        {/* Voice record */}
        <button
          type="button"
          onMouseDown={startRecording}
          onMouseUp={() => stopRecording()}
          onMouseLeave={() => stopRecording(false)}
          onTouchStart={startRecording}
          onTouchEnd={() => stopRecording()}
          onTouchCancel={() => stopRecording(false)}
          disabled={uploading}
          className={`rounded-lg p-2 transition disabled:opacity-40 ${
            recording
              ? 'animate-pulse bg-red-100 text-red-600 dark:bg-red-900/40'
              : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800'
          }`}
          title={recording ? 'Release to send' : 'Hold to record voice'}
        >
          <Mic className="h-4.5 w-4.5" />
        </button>
        {/* Emoji picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowEmoji((v) => !v)}
            className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-[#FB923C]"
            title="Insert emoji"
          >
            <Smile className="h-4.5 w-4.5" />
          </button>
          {showEmoji && (
            <div className="absolute bottom-11 left-0 z-30 grid w-64 grid-cols-8 gap-1 rounded-2xl border border-white/10 bg-[#141417] p-2 shadow-2xl">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setText((t) => t + emoji);
                    setShowEmoji(false);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-base hover:bg-white/10"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
        {/* Location */}
        <button
          type="button"
          onClick={shareLocation}
          className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-[#FB923C]"
          title="Share location"
        >
          <MapPin className="h-4.5 w-4.5" />
        </button>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={anyFileRef}
          type="file"
          className="hidden"
          accept="*/*"
          onChange={handleFile}
        />
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept="image/jpeg,image/png,image/gif,image/webp,application/pdf,text/plain,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={handleFile}
        />
        <input
          ref={videoFileRef}
          type="file"
          className="hidden"
          accept="video/mp4,video/webm,video/quicktime"
          onChange={handleFile}
        />
        <input
          ref={audioFileRef}
          type="file"
          className="hidden"
          accept="audio/mpeg,audio/mp3,audio/mp4,audio/ogg,audio/wav,audio/webm"
          onChange={handleFile}
        />
      </div>

      <textarea
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={uploading ? 'Uploading…' : recording ? 'Recording… release to send' : 'Type a message…'}
        rows={1}
        disabled={uploading || recording}
        className="max-h-32 min-h-[40px] flex-1 resize-none rounded-2xl border border-white/10 bg-[#141417] px-4 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#F97316] focus:ring-1 focus:ring-[#F97316] disabled:opacity-60"
      />

      <button
        type="submit"
        disabled={!text.trim() || uploading}
        className="rounded-2xl bg-gradient-to-r from-[#F97316] to-[#F59E0B] p-2.5 text-white shadow-lg shadow-orange-500/20 transition hover:brightness-110 disabled:opacity-40"
      >
        <Send className="h-5 w-5" />
      </button>
    </form>
    </div>
  );
}
