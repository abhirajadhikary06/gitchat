import { useState, useRef, useCallback } from 'react';
import { Send, Paperclip, MapPin } from 'lucide-react';
import { getSocket, ClientEvents } from '@/services/socket';
import { api } from '@/services/api';

interface Props {
  conversationId: string;
  onSend: (content: string) => void;
}

export function MessageComposer({ conversationId, onSend }: Props) {
  const [text, setText] = useState('');
  const typingTimeout = useRef<ReturnType<typeof setTimeout>>();
  const fileRef = useRef<HTMLInputElement>(null);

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

  const shareLocation = async () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      await api.shareLocation({
        conversationId,
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
    });
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const { storageKey, uploadUrl } = await api.getUploadUrl({
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        purpose: 'attachment',
      });

      // Upload to signed URL
      await fetch(uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type },
      });

      // Send message with attachment metadata
      const socket = getSocket();
      socket.emit(ClientEvents.MESSAGE_SEND, {
        conversationId,
        content: file.name,
        type: file.type.startsWith('image/')
          ? 'image'
          : file.type.startsWith('video/')
            ? 'video'
            : file.type.startsWith('audio/')
              ? 'audio'
              : 'document',
        idempotencyKey: crypto.randomUUID(),
        attachments: [
          {
            storageKey,
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
          },
        ],
      });
    } catch (err) {
      console.error('Upload failed', err);
    }

    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-end gap-2 border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex gap-1">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          title="Attach file"
        >
          <Paperclip className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={shareLocation}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          title="Share location"
        >
          <MapPin className="h-5 w-5" />
        </button>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept="image/*,video/*,.pdf,.doc,.docx,.txt"
          onChange={handleFile}
        />
      </div>

      <textarea
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Type a message…"
        rows={1}
        className="max-h-32 min-h-[40px] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-800"
      />

      <button
        type="submit"
        disabled={!text.trim()}
        className="rounded-xl bg-brand-600 p-2.5 text-white transition hover:bg-brand-700 disabled:opacity-40"
      >
        <Send className="h-5 w-5" />
      </button>
    </form>
  );
}
