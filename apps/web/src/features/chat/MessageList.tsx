import { useMemo } from 'react';

interface Message {
  id: string;
  content: string | null;
  type: string;
  senderId: string;
  sender: { id: string; displayName: string; avatarUrl: string | null };
  createdAt: string;
  editedAt?: string | null;
  reactions?: any[];
  replyTo?: any;
  attachments?: any[];
}

interface Props {
  messages: Message[];
  currentUserId?: string;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'Today';
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function MessageList({ messages, currentUserId }: Props) {
  const grouped = useMemo(() => {
    const groups: { date: string; messages: Message[] }[] = [];
    let currentDate = '';
    for (const msg of messages) {
      const date = formatDate(msg.createdAt);
      if (date !== currentDate) {
        currentDate = date;
        groups.push({ date, messages: [msg] });
      } else {
        groups[groups.length - 1]!.messages.push(msg);
      }
    }
    return groups;
  }, [messages]);

  if (messages.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-slate-400">
        <p className="text-sm">No messages yet</p>
        <p className="mt-1 text-xs">Say hello to start the conversation</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {grouped.map((group) => (
        <div key={group.date}>
          <div className="mb-4 flex items-center justify-center">
            <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              {group.date}
            </span>
          </div>
          <div className="space-y-2">
            {group.messages.map((msg) => {
              const isMine = msg.senderId === currentUserId;
              return (
                <div
                  key={msg.id}
                  className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[70%] rounded-2xl px-4 py-2 ${
                      isMine
                        ? 'rounded-br-md bg-brand-600 text-white'
                        : 'rounded-bl-md bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {!isMine && (
                      <p className="mb-0.5 text-xs font-semibold opacity-70">
                        {msg.sender.displayName}
                      </p>
                    )}
                    {msg.type === 'location' && msg.content ? (
                      <LocationBubble content={msg.content} isMine={isMine} />
                    ) : (
                      <p className="whitespace-pre-wrap break-words text-sm">{msg.content}</p>
                    )}
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mt-1 space-y-1">
                        {msg.attachments.map((a: any) => (
                          <div key={a.id} className="text-xs opacity-80">
                            📎 {a.fileName}
                          </div>
                        ))}
                      </div>
                    )}
                    <div
                      className={`mt-1 flex items-center gap-1 text-[10px] ${
                        isMine ? 'text-brand-100' : 'text-slate-400'
                      }`}
                    >
                      <span>{formatTime(msg.createdAt)}</span>
                      {msg.editedAt && <span>· edited</span>}
                    </div>
                    {msg.reactions && msg.reactions.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {Object.entries(
                          msg.reactions.reduce((acc: Record<string, number>, r: any) => {
                            acc[r.emoji] = (acc[r.emoji] || 0) + 1;
                            return acc;
                          }, {}),
                        ).map(([emoji, count]) => (
                          <span
                            key={emoji}
                            className="rounded-full bg-white/20 px-1.5 py-0.5 text-xs dark:bg-black/20"
                          >
                            {emoji} {count as number}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function LocationBubble({ content, isMine }: { content: string; isMine: boolean }) {
  try {
    const loc = JSON.parse(content);
    const mapUrl = `https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=15/${loc.lat}/${loc.lng}`;
    return (
      <a
        href={mapUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`block text-sm underline ${isMine ? 'text-brand-100' : 'text-brand-600'}`}
      >
        📍 {loc.label || `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`}
      </a>
    );
  } catch {
    return <p className="text-sm">{content}</p>;
  }
}
