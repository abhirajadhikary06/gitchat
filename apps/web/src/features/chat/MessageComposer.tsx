import { useState, useRef, useCallback } from 'react';
import { Send, MapPin, Mic, Image, Film, Music, Paperclip } from 'lucide-react';
import { getSocket, ClientEvents } from '@/services/socket';
import { api } from '@/services/api';

interface Props {
  conversationId: string;
  onSend: (content: string) => void;
}

export function MessageComposer({ conversationId, onSend }: Props) {
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const typingTimeout = useRef<ReturnType<typeof setTimeout>>();
  const fileRef = useRef<HTMLInputElement>(null);
  const audioFileRef = useRef<HTMLInputElement>(null);
  const videoFileRef = useRef<HTMLInputElement>(null);
  const anyFileRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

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

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const ext = mimeType.includes('webm') ? 'webm' : 'ogg';
        const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: mimeType });
        await uploadAndSend(file);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
    } catch (err) {
      console.error('Mic access denied', err);
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current = null;
    setRecording(false);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-end gap-2 border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex gap-0.5">
        {/* Any file (Paperclip) — max 9 MB, any type */}
        <button
          type="button"
          onClick={() => anyFileRef.current?.click()}
          disabled={uploading}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40 dark:hover:bg-slate-800"
          title="Attach any file (max 9 MB)"
        >
          <Paperclip className="h-4.5 w-4.5" />
        </button>
        {/* Image picker */}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40 dark:hover:bg-slate-800"
          title="Attach image / file"
        >
          <Image className="h-4.5 w-4.5" />
        </button>
        {/* Video picker */}
        <button
          type="button"
          onClick={() => videoFileRef.current?.click()}
          disabled={uploading}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40 dark:hover:bg-slate-800"
          title="Attach video"
        >
          <Film className="h-4.5 w-4.5" />
        </button>
        {/* Audio file picker */}
        <button
          type="button"
          onClick={() => audioFileRef.current?.click()}
          disabled={uploading}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40 dark:hover:bg-slate-800"
          title="Attach audio file"
        >
          <Music className="h-4.5 w-4.5" />
        </button>
        {/* Voice record */}
        <button
          type="button"
          onMouseDown={startRecording}
          onMouseUp={stopRecording}
          onTouchStart={startRecording}
          onTouchEnd={stopRecording}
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
        {/* Location */}
        <button
          type="button"
          onClick={shareLocation}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          title="Share location"
        >
          <MapPin className="h-4.5 w-4.5" />
        </button>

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
        className="max-h-32 min-h-[40px] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
      />

      <button
        type="submit"
        disabled={!text.trim() || uploading}
        className="rounded-xl bg-brand-600 p-2.5 text-white transition hover:bg-brand-700 disabled:opacity-40"
      >
        <Send className="h-5 w-5" />
      </button>
    </form>
  );
}
