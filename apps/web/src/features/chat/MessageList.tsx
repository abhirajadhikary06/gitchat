import { useMemo, useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, FileText, CheckCheck, Trash2, Forward, GitPullRequest, CircleDot, GitBranch } from 'lucide-react';
import { api } from '@/services/api';
import { getSocket, ClientEvents, ServerEvents } from '@/services/socket';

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
  pending?: boolean;
  receipts?: any[];
}

interface Props {
  messages: Message[];
  currentUserId?: string;
  conversationId?: string;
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

export function MessageList({ messages, currentUserId, conversationId }: Props) {
  const queryClient = useQueryClient();
  const [menuMsgId, setMenuMsgId] = useState<string | null>(null);
  const [forwardMsg, setForwardMsg] = useState<Message | null>(null);
  const conversations = (queryClient.getQueryData(['conversations']) as any[]) || [];

  const handleForwardTo = (targetConvId: string) => {
    if (!forwardMsg) return;
    getSocket().emit(ClientEvents.MESSAGE_SEND, {
      conversationId: targetConvId,
      content: forwardMsg.content || '',
      type: forwardMsg.type || 'text',
      idempotencyKey: crypto.randomUUID(),
      attachments: forwardMsg.attachments?.map((a: any) => ({
        storageKey: a.storageKey,
        fileName: a.fileName,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
      })),
    });
    setForwardMsg(null);
  };

  /** Remove a message from the local React Query cache */
  const removeFromCache = (messageId: string) => {
    if (!conversationId) return;
    queryClient.setQueryData(['messages', conversationId], (old: any) => {
      if (!old) return old;
      return { ...old, items: (old.items || []).filter((m: any) => m.id !== messageId) };
    });
  };

  const handleDeleteForMe = async (messageId: string) => {
    setMenuMsgId(null);
    try {
      await api.deleteMessage(messageId, 'me');
      removeFromCache(messageId);
    } catch {
      // silently ignore — message will reappear on next fetch which is correct
    }
  };

  const handleDeleteForEveryone = async (messageId: string) => {
    setMenuMsgId(null);
    try {
      await api.deleteMessage(messageId, 'everyone');
      // Remove from local cache immediately; the socket event handles other clients
      removeFromCache(messageId);
    } catch {
      // ignore
    }
  };

  // Listen for MESSAGE_DELETED socket events (triggered by other clients or our own "everyone" deletes)
  useEffect(() => {
    const socket = getSocket();
    const handler = (event: any) => {
      const { messageId, conversationId: convId } = event?.payload ?? {};
      if (convId === conversationId && messageId) {
        removeFromCache(messageId);
      }
    };
    socket.on(ServerEvents.MESSAGE_DELETED, handler);
    return () => { socket.off(ServerEvents.MESSAGE_DELETED, handler); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);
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
                  className={`group relative flex items-start gap-1.5 ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  {/* Action buttons — left of bubble for received, right for sent */}
                  {!msg.pending && !isMine && (
                    <div className="relative flex shrink-0 items-center gap-0.5 self-center">
                      <button
                        type="button"
                        onClick={() => setForwardMsg(msg)}
                        className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-brand-600 group-hover:opacity-100 dark:hover:bg-slate-800"
                        title="Forward message"
                      >
                        <Forward className="h-3.5 w-3.5" />
                      </button>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setMenuMsgId(menuMsgId === msg.id ? null : msg.id)}
                          className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-red-500 group-hover:opacity-100 dark:hover:bg-slate-800"
                          title="Message options"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        {menuMsgId === msg.id && (
                          <>
                            <div className="fixed inset-0 z-10" onClick={() => setMenuMsgId(null)} />
                            <div className="absolute bottom-full left-1/2 z-20 mb-1 w-44 -translate-x-1/2 rounded-lg border border-slate-200 bg-white py-1 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
                              <button
                                type="button"
                                onClick={() => handleDeleteForMe(msg.id)}
                                className="block w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                Delete for me
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                  <div
                    className={`max-w-[75%] sm:max-w-[420px] rounded-2xl px-3.5 py-2 ${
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
                      <>
                        <p className="whitespace-pre-wrap break-words text-sm">{msg.content}</p>
                        {msg.content && <GitHubLinkCard content={msg.content} isMine={isMine} />}
                      </>
                    )}
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mt-1.5 space-y-1.5">
                        {msg.attachments.map((a: any) => (
                          <AttachmentPreview key={a.id || a.storageKey} attachment={a} isMine={isMine} />
                        ))}
                      </div>
                    )}
                    <div
                      className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                        isMine ? 'text-brand-100' : 'text-slate-400'
                      }`}
                    >
                      <span>{formatTime(msg.createdAt)}</span>
                      {msg.editedAt && <span>· edited</span>}
                      {msg.pending ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : isMine ? (
                        <CheckCheck
                          className={`h-3.5 w-3.5 ${
                            msg.receipts?.some(
                              (r: any) => r.userId !== currentUserId && r.readAt,
                            )
                              ? 'text-emerald-300'
                              : 'text-brand-200'
                          }`}
                        />
                      ) : null}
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
                  {/* Action buttons — right of bubble for sender's own messages */}
                  {!msg.pending && isMine && (
                    <div className="relative flex shrink-0 items-center gap-0.5 self-center">
                      <button
                        type="button"
                        onClick={() => setForwardMsg(msg)}
                        className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-brand-600 group-hover:opacity-100 dark:hover:bg-slate-800"
                        title="Forward message"
                      >
                        <Forward className="h-3.5 w-3.5" />
                      </button>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setMenuMsgId(menuMsgId === msg.id ? null : msg.id)}
                          className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-red-500 group-hover:opacity-100 dark:hover:bg-slate-800"
                          title="Message options"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        {menuMsgId === msg.id && (
                          <>
                            <div className="fixed inset-0 z-10" onClick={() => setMenuMsgId(null)} />
                            <div className="absolute bottom-full left-1/2 z-20 mb-1 w-44 -translate-x-1/2 rounded-lg border border-slate-200 bg-white py-1 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
                              <button
                                type="button"
                                onClick={() => handleDeleteForMe(msg.id)}
                                className="block w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                Delete for me
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteForEveryone(msg.id)}
                                className="block w-full px-3 py-1.5 text-left text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                Delete for everyone
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {forwardMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-4 shadow-xl dark:bg-slate-900">
            <h3 className="mb-3 text-sm font-semibold">Forward message to…</h3>
            <div className="max-h-60 space-y-1 overflow-y-auto">
              {conversations.map((c: any) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleForwardTo(c.id)}
                  className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {c.name || c.members?.map((m: any) => m.user?.displayName).filter(Boolean).join(', ') || 'Conversation'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setForwardMsg(null)}
              className="mt-3 w-full rounded-lg border border-slate-200 py-1.5 text-xs dark:border-slate-700"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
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

function AttachmentPreview({ attachment, isMine }: { attachment: any; isMine: boolean }) {
  const { data } = useQuery({
    queryKey: ['download-url', attachment.storageKey],
    queryFn: () => api.getDownloadUrl(attachment.storageKey),
    enabled: Boolean(attachment.storageKey),
    staleTime: 50 * 60 * 1000,
  });

  const url = data?.url;
  const mime = attachment.mimeType || '';

  if (!url) {
    return <div className="text-xs opacity-75">Loading {attachment.fileName}…</div>;
  }

  if (mime.startsWith('image/')) {
    return (
      <img
        src={url}
        alt={attachment.fileName}
        className="max-h-64 w-full cursor-pointer rounded-lg object-cover"
        onClick={() => window.open(url, '_blank')}
      />
    );
  }

  if (mime.startsWith('video/')) {
    return <video src={url} controls className="max-h-64 w-full rounded-lg" />;
  }

  if (mime.startsWith('audio/')) {
    return <audio src={url} controls className="w-full min-w-[220px] max-w-[280px]" />;
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs underline ${
        isMine
          ? 'border-brand-400/40 bg-brand-700/40 text-white'
          : 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
      }`}
    >
      <FileText className="h-4 w-4 shrink-0" />
      <span className="truncate">{attachment.fileName}</span>
    </a>
  );
}

function GitHubLinkCard({ content, isMine }: { content: string; isMine: boolean }) {
  const match = content.match(
    /https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:\/(issues|pull)\/(\d+))?/,
  );
  if (!match) return null;

  const [url, owner, repo, kind, num] = match;
  const Icon = kind === 'pull' ? GitPullRequest : kind === 'issues' ? CircleDot : GitBranch;
  const label = kind === 'pull' ? `PR #${num}` : kind === 'issues' ? `Issue #${num}` : 'Repository';

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`mt-1.5 flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition ${
        isMine
          ? 'border-brand-400/40 bg-brand-700/50 text-white hover:bg-brand-700/70'
          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
      }`}
    >
      <Icon className="h-4 w-4 shrink-0 text-emerald-400" />
      <div className="min-w-0">
        <div className="font-semibold">{owner}/{repo}</div>
        <div className="opacity-80">{label}</div>
      </div>
    </a>
  );
}
