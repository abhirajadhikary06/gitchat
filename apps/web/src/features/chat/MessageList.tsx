import { useMemo, useState, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Loader2,
  FileText,
  CheckCheck,
  Trash2,
  Forward,
  GitPullRequest,
  GitPullRequestClosed,
  GitMerge,
  CircleDot,
  CheckCircle2,
  GitBranch,
  GitCommit,
  Tag,
  MessageSquare,
  Smile,
  Copy,
  Check,
  Reply,
} from 'lucide-react';
import { api } from '@/services/api';
import { getSocket, ClientEvents, ServerEvents } from '@/services/socket';

// Quick-pick strip shown on hover, matches WhatsApp defaults
const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
// Full picker grid
const ALL_REACTIONS = [
  '👍', '👎', '❤️', '🔥', '🎉', '😂', '😮', '😢', '😡', '🙏',
  '👏', '🤔', '💯', '✅', '🚀', '😎', '🤣', '😍', '🥳', '💪',
  '😅', '🤦', '🙌', '😤', '💀', '👀', '🫡', '⭐', '💡', '🔑',
];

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
  onReply?: (msg: Message) => void;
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

// ─── Emoji Picker ─────────────────────────────────────────────────────────────

interface EmojiPickerProps {
  messageId: string;
  conversationId: string;
  currentUserId?: string;
  existingReactions: any[];
  isMine: boolean;
  onClose: () => void;
}

function EmojiPicker({
  messageId,
  conversationId,
  currentUserId,
  existingReactions,
  isMine,
  onClose,
}: EmojiPickerProps) {
  const [showAll, setShowAll] = useState(false);
  const queryClient = useQueryClient();
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  const myReactions = new Set(
    (existingReactions || [])
      .filter((r: any) => r.userId === currentUserId)
      .map((r: any) => r.emoji),
  );

  const updateCache = (emoji: string, action: 'add' | 'remove') => {
    queryClient.setQueryData(['messages', conversationId], (old: any) => {
      if (!old) return old;
      return {
        ...old,
        items: old.items.map((m: any) => {
          if (m.id !== messageId) return m;
          const reactions: any[] = m.reactions || [];
          if (action === 'add') {
            if (reactions.some((r: any) => r.userId === currentUserId && r.emoji === emoji)) return m;
            return { ...m, reactions: [...reactions, { emoji, userId: currentUserId, user: { id: currentUserId } }] };
          } else {
            return { ...m, reactions: reactions.filter((r: any) => !(r.userId === currentUserId && r.emoji === emoji)) };
          }
        }),
      };
    });
  };

  const handleEmoji = (emoji: string) => {
    const socket = getSocket();
    if (myReactions.has(emoji)) {
      updateCache(emoji, 'remove');
      socket.emit(ClientEvents.REACTION_REMOVE, { messageId, emoji, conversationId });
    } else {
      updateCache(emoji, 'add');
      socket.emit(ClientEvents.REACTION_ADD, { messageId, emoji, conversationId });
    }
    onClose();
  };

  const emojisToShow = showAll ? ALL_REACTIONS : QUICK_REACTIONS;

  return (
    <div
      ref={ref}
      className={`absolute z-30 ${isMine ? 'right-0' : 'left-0'} bottom-full mb-1`}
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className={`flex flex-wrap gap-0.5 ${showAll ? 'w-52' : ''}`}>
          {emojisToShow.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleEmoji(emoji)}
              className={`rounded-xl p-1.5 text-lg leading-none transition hover:scale-125 hover:bg-slate-100 dark:hover:bg-slate-800 ${
                myReactions.has(emoji) ? 'bg-brand-100 dark:bg-brand-900/40' : ''
              }`}
            >
              {emoji}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="rounded-xl px-2 py-1.5 text-xs text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {showAll ? '↑' : '···'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Reaction bar shown below the bubble ──────────────────────────────────────

function ReactionBar({
  reactions,
  currentUserId,
  messageId,
  conversationId,
  isMine,
}: {
  reactions: any[];
  currentUserId?: string;
  messageId: string;
  conversationId: string;
  isMine: boolean;
}) {
  const queryClient = useQueryClient();

  const grouped = reactions.reduce((acc: Record<string, { count: number; mine: boolean }>, r: any) => {
    const entry = acc[r.emoji] ?? { count: 0, mine: false };
    entry.count++;
    if (r.userId === currentUserId) entry.mine = true;
    acc[r.emoji] = entry;
    return acc;
  }, {});

  const toggle = (emoji: string, mine: boolean) => {
    const socket = getSocket();
    queryClient.setQueryData(['messages', conversationId], (old: any) => {
      if (!old) return old;
      return {
        ...old,
        items: old.items.map((m: any) => {
          if (m.id !== messageId) return m;
          const rs: any[] = m.reactions || [];
          if (mine) {
            return { ...m, reactions: rs.filter((r: any) => !(r.userId === currentUserId && r.emoji === emoji)) };
          } else {
            return { ...m, reactions: [...rs, { emoji, userId: currentUserId }] };
          }
        }),
      };
    });
    if (mine) {
      socket.emit(ClientEvents.REACTION_REMOVE, { messageId, emoji, conversationId });
    } else {
      socket.emit(ClientEvents.REACTION_ADD, { messageId, emoji, conversationId });
    }
  };

  if (Object.keys(grouped).length === 0) return null;

  return (
    <div className={`mt-0.5 flex flex-wrap gap-1 ${isMine ? 'justify-end' : 'justify-start'}`}>
      {Object.entries(grouped).map(([emoji, { count, mine }]) => (
        <button
          key={emoji}
          type="button"
          onClick={() => toggle(emoji, mine)}
          className={`flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-xs transition hover:scale-105 ${
            mine
              ? 'border-brand-400 bg-brand-100 text-brand-700 dark:border-brand-500 dark:bg-brand-900/50 dark:text-brand-300'
              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          <span>{emoji}</span>
          {count > 1 && <span className="font-medium">{count}</span>}
        </button>
      ))}
    </div>
  );
}

// ─── Action button group (forward + delete + react) ───────────────────────────

function MessageActions({
  msg,
  isMine,
  currentUserId,
  conversationId,
  menuMsgId,
  emojiMsgId,
  setMenuMsgId,
  setEmojiMsgId,
  onForward,
  onReply,
  onDeleteForMe,
  onDeleteForEveryone,
}: {
  msg: Message;
  isMine: boolean;
  currentUserId?: string;
  conversationId: string;
  menuMsgId: string | null;
  emojiMsgId: string | null;
  setMenuMsgId: (id: string | null) => void;
  setEmojiMsgId: (id: string | null) => void;
  onForward: () => void;
  onReply?: () => void;
  onDeleteForMe: () => void;
  onDeleteForEveryone: () => void;
}) {
  return (
    <div className="relative flex shrink-0 items-center gap-0.5 self-center">
      {onReply && (
        <button
          type="button"
          onClick={onReply}
          className="rounded p-1 text-zinc-400 opacity-70 transition-opacity hover:bg-white/[0.06] hover:text-[#FB923C] sm:opacity-0 sm:group-hover:opacity-100"
          title="Reply"
        >
          <Reply className="h-3.5 w-3.5" />
        </button>
      )}
      <button
        type="button"
        onClick={onForward}
        className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-brand-600 group-hover:opacity-100 dark:hover:bg-slate-800"
        title="Forward message"
      >
        <Forward className="h-3.5 w-3.5" />
      </button>

      {/* Emoji react button */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setEmojiMsgId(emojiMsgId === msg.id ? null : msg.id)}
          className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-amber-500 group-hover:opacity-100 dark:hover:bg-slate-800"
          title="React"
        >
          <Smile className="h-3.5 w-3.5" />
        </button>
        {emojiMsgId === msg.id && (
          <EmojiPicker
            messageId={msg.id}
            conversationId={conversationId}
            currentUserId={currentUserId}
            existingReactions={msg.reactions || []}
            isMine={isMine}
            onClose={() => setEmojiMsgId(null)}
          />
        )}
      </div>

      {/* Delete menu */}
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
            <div className={`absolute bottom-full z-20 mb-1 w-44 rounded-lg border border-slate-200 bg-white py-1 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900 ${isMine ? 'right-0' : 'left-0'}`}>
              <button
                type="button"
                onClick={onDeleteForMe}
                className="block w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Delete for me
              </button>
              {isMine && (
                <button
                  type="button"
                  onClick={onDeleteForEveryone}
                  className="block w-full px-3 py-1.5 text-left text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Delete for everyone
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function MessageList({ messages, currentUserId, conversationId, onReply }: Props) {
  const queryClient = useQueryClient();
  const [menuMsgId, setMenuMsgId] = useState<string | null>(null);
  const [emojiMsgId, setEmojiMsgId] = useState<string | null>(null);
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
    } catch { /* ignore */ }
  };

  const handleDeleteForEveryone = async (messageId: string) => {
    setMenuMsgId(null);
    // Optimistically remove from local cache immediately
    removeFromCache(messageId);
    try {
      await api.deleteMessage(messageId, 'everyone');
      // Emit via socket so the gateway broadcasts MESSAGE_DELETED to all
      // other clients in the room
      if (conversationId) {
        getSocket().emit(ClientEvents.MESSAGE_DELETE, {
          conversationId,
          messageId,
          scope: 'everyone',
        });
      }
    } catch { /* ignore */ }
  };

  // Real-time: message deleted
  useEffect(() => {
    if (!conversationId) return;
    const socket = getSocket();
    const handler = (event: any) => {
      const { messageId, conversationId: convId } = event?.payload ?? {};
      if (convId === conversationId && messageId) removeFromCache(messageId);
    };
    socket.on(ServerEvents.MESSAGE_DELETED, handler);
    return () => { socket.off(ServerEvents.MESSAGE_DELETED, handler); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  // Real-time: reactions
  useEffect(() => {
    if (!conversationId) return;
    const socket = getSocket();

    const onAdded = (event: any) => {
      const r = event?.payload ?? event;
      if (!r?.messageId) return;
      queryClient.setQueryData(['messages', conversationId], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          items: old.items.map((m: any) => {
            if (m.id !== r.messageId) return m;
            const existing: any[] = m.reactions || [];
            if (existing.some((e: any) => e.userId === r.userId && e.emoji === r.emoji)) return m;
            return { ...m, reactions: [...existing, r] };
          }),
        };
      });
    };

    const onRemoved = (event: any) => {
      const r = event?.payload ?? event;
      if (!r?.messageId) return;
      queryClient.setQueryData(['messages', conversationId], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          items: old.items.map((m: any) => {
            if (m.id !== r.messageId) return m;
            return {
              ...m,
              reactions: (m.reactions || []).filter(
                (e: any) => !(e.userId === r.userId && e.emoji === r.emoji),
              ),
            };
          }),
        };
      });
    };

    socket.on(ServerEvents.REACTION_ADDED, onAdded);
    socket.on(ServerEvents.REACTION_REMOVED, onRemoved);
    return () => {
      socket.off(ServerEvents.REACTION_ADDED, onAdded);
      socket.off(ServerEvents.REACTION_REMOVED, onRemoved);
    };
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
              // System messages (call logs, etc.) render as a centred pill
              if (msg.type === 'system') {
                return (
                  <div key={msg.id} className="flex items-center justify-center py-0.5">
                    <span className="rounded-full bg-slate-100 px-3 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      {msg.content}
                    </span>
                  </div>
                );
              }
              return (
                <div
                  key={msg.id}
                  className={`group relative flex items-start gap-1.5 ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  {/* Action buttons — LEFT of bubble for received messages */}
                  {!msg.pending && !isMine && conversationId && (
                    <MessageActions
                      msg={msg}
                      isMine={false}
                      currentUserId={currentUserId}
                      conversationId={conversationId}
                      menuMsgId={menuMsgId}
                      emojiMsgId={emojiMsgId}
                      setMenuMsgId={setMenuMsgId}
                      setEmojiMsgId={setEmojiMsgId}
                      onForward={() => setForwardMsg(msg)}
                      onReply={onReply ? () => onReply(msg) : undefined}
                      onDeleteForMe={() => handleDeleteForMe(msg.id)}
                      onDeleteForEveryone={() => handleDeleteForEveryone(msg.id)}
                    />
                  )}

                  {/* Message bubble + reaction bar */}
                  <div className={`flex min-w-0 max-w-[82%] flex-col sm:max-w-[420px] ${isMine ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`w-fit max-w-full overflow-hidden rounded-2xl px-3.5 py-2 ${
                        isMine
                          ? 'rounded-br-md border border-orange-500/25 bg-[#1f1b18] text-zinc-100'
                          : 'rounded-bl-md border border-white/[0.08] bg-[#141417] text-zinc-100'
                      }`}
                    >
                      {!isMine && (
                        <p className="mb-0.5 text-xs font-semibold opacity-70">
                          {msg.sender.displayName}
                        </p>
                      )}
                      {msg.replyTo && (
                        <div className="mb-1.5 rounded-lg border-l-2 border-[#F97316] bg-black/30 px-2.5 py-1 text-[11px] text-zinc-400">
                          <span className="font-semibold text-[#FB923C]">
                            {msg.replyTo.sender?.displayName || 'Reply'}
                          </span>
                          <p className="truncate">{msg.replyTo.content || 'Attachment'}</p>
                        </div>
                      )}
                      {msg.type === 'location' && msg.content ? (
                        <LocationBubble content={msg.content} isMine={isMine} />
                      ) : (
                        <>
                          {msg.content && <CodeBlockText content={msg.content} />}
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
                                (r: any) => r.userId !== currentUserId && r.at,
                              )
                                ? 'text-emerald-300'
                                : 'text-brand-200'
                            }`}
                          />
                        ) : null}
                      </div>
                    </div>
                    {/* Reaction bar lives outside the bubble */}
                    {msg.reactions && msg.reactions.length > 0 && conversationId && (
                      <ReactionBar
                        reactions={msg.reactions}
                        currentUserId={currentUserId}
                        messageId={msg.id}
                        conversationId={conversationId}
                        isMine={isMine}
                      />
                    )}
                  </div>

                  {/* Action buttons — RIGHT of bubble for own messages */}
                  {!msg.pending && isMine && conversationId && (
                    <MessageActions
                      msg={msg}
                      isMine={true}
                      currentUserId={currentUserId}
                      conversationId={conversationId}
                      menuMsgId={menuMsgId}
                      emojiMsgId={emojiMsgId}
                      setMenuMsgId={setMenuMsgId}
                      setEmojiMsgId={setEmojiMsgId}
                      onForward={() => setForwardMsg(msg)}
                      onReply={onReply ? () => onReply(msg) : undefined}
                      onDeleteForMe={() => handleDeleteForMe(msg.id)}
                      onDeleteForEveryone={() => handleDeleteForEveryone(msg.id)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {/* Forward dialog */}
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
                  {c.name ||
                    c.members?.map((m: any) => m.user?.displayName).filter(Boolean).join(', ') ||
                    'Conversation'}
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

// ─── Sub-components ───────────────────────────────────────────────────────────

function LocationBubble({ content, isMine }: { content: string; isMine: boolean }) {
  try {
    const loc = JSON.parse(content);
    const { lat, lng, label } = loc;
    const mapUrl = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`;
    // Static map tile via OpenStreetMap tile server (free, no API key needed)
    const zoom = 14;
    // Convert lat/lng to tile numbers for the preview image
    const n = Math.pow(2, zoom);
    const xtile = Math.floor(((lng + 180) / 360) * n);
    const latRad = (lat * Math.PI) / 180;
    const ytile = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
    const tileUrl = `https://tile.openstreetmap.org/${zoom}/${xtile}/${ytile}.png`;

    return (
      <a
        href={mapUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block overflow-hidden rounded-lg"
      >
        {/* Map tile preview */}
        <div className="relative h-32 w-full overflow-hidden rounded-t-lg bg-slate-200 dark:bg-slate-700">
          <img
            src={tileUrl}
            alt="Map preview"
            className="h-full w-full object-cover"
            crossOrigin="anonymous"
          />
          {/* Blue OpenStreetMap-style pin marker centred over the tile */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <svg
              viewBox="0 0 24 32"
              className="-mt-4 h-8 w-6 drop-shadow-md"
              aria-hidden="true"
            >
              <path
                d="M12 1C5.925 1 1 5.925 1 12c0 7.5 11 19 11 19s11-11.5 11-19c0-6.075-4.925-11-11-11z"
                fill="#2B82CB"
                stroke="#FFFFFF"
                strokeWidth="2"
              />
              <circle cx="12" cy="12" r="4" fill="#FFFFFF" />
            </svg>
          </div>
        </div>
        {/* Footer label */}
        <div
          className={`rounded-b-lg px-2.5 py-1.5 text-xs font-medium ${
            isMine
              ? 'bg-brand-700/60 text-brand-100'
              : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
          }`}
        >
          {label || `${lat.toFixed(5)}, ${lng.toFixed(5)}`} · tap to open
        </div>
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
    return (
      <video src={url} controls className="max-h-64 w-full rounded-lg" preload="metadata" />
    );
  }

  if (mime.startsWith('audio/')) {
    return (
      <div className={`rounded-xl p-2 ${isMine ? 'bg-brand-700/40' : 'bg-slate-200 dark:bg-slate-700'}`}>
        <p className="mb-1 truncate text-xs opacity-75">{attachment.fileName}</p>
        <audio src={url} controls className="h-8 w-full min-w-[200px]" preload="metadata" />
      </div>
    );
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

function CodeBlockText({ content }: { content: string }) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const parts = content.split(/(```[\s\S]*?```)/g);

  if (parts.length === 1) {
    return <p className="whitespace-pre-wrap break-words text-sm">{content}</p>;
  }

  return (
    <div className="space-y-2 text-sm">
      {parts.map((part, idx) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const inner = part.slice(3, -3);
          const firstNl = inner.indexOf('\n');
          const lang = firstNl > -1 ? inner.slice(0, firstNl).trim() : '';
          const code = firstNl > -1 ? inner.slice(firstNl + 1) : inner;
          return (
            <div
              key={idx}
              className="overflow-hidden rounded-xl border border-white/10 bg-[#09090b] font-mono text-xs"
            >
              <div className="flex items-center justify-between border-b border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[10px] text-zinc-400">
                <span className="uppercase tracking-wider">{lang || 'code'}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(code);
                    setCopiedIdx(idx);
                    setTimeout(() => setCopiedIdx(null), 1500);
                  }}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-zinc-300 hover:bg-white/10"
                >
                  {copiedIdx === idx ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto p-3 text-zinc-200">
                <code>{code}</code>
              </pre>
            </div>
          );
        }
        if (!part.trim()) return null;
        return (
          <p key={idx} className="whitespace-pre-wrap break-words">
            {part}
          </p>
        );
      })}
    </div>
  );
}

function GitHubLinkCard({ content, isMine }: { content: string; isMine: boolean }) {
  const urlMatch = content.match(
    /https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:\/(issues|pull|commit|releases|discussions)\/([A-Za-z0-9_.-]+))?/,
  );
  const shortMatch = !urlMatch
    ? content.match(/\b([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)\b/)
    : null;

  const owner = urlMatch ? urlMatch[1] : shortMatch?.[1];
  const repo = urlMatch ? urlMatch[2] : shortMatch?.[2];
  const kind = urlMatch ? urlMatch[3] : shortMatch ? 'issues' : undefined;
  const refId = urlMatch ? urlMatch[4] : shortMatch?.[3];
  const url = urlMatch
    ? urlMatch[0]
    : owner && repo && refId
      ? `https://github.com/${owner}/${repo}/issues/${refId}`
      : '';

  const canFetchState = Boolean(owner && repo && refId && (kind === 'issues' || kind === 'pull'));

  const { data: ghMeta } = useQuery({
    queryKey: ['github-meta', owner, repo, kind, refId],
    queryFn: async () => {
      const endpoint =
        kind === 'pull'
          ? `https://api.github.com/repos/${owner}/${repo}/pulls/${refId}`
          : `https://api.github.com/repos/${owner}/${repo}/issues/${refId}`;
      const res = await fetch(endpoint, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) return null;
      return (await res.json()) as {
        state?: string;
        merged?: boolean;
        title?: string;
        pull_request?: { merged_at?: string | null };
      };
    },
    enabled: canFetchState,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  if (!urlMatch && !shortMatch) return null;

  const lower = content.toLowerCase();
  const isMerged = Boolean(
    ghMeta?.merged || ghMeta?.pull_request?.merged_at || (!ghMeta && lower.includes('merged')),
  );
  const isClosed = Boolean(
    ghMeta?.state === 'closed' || (!ghMeta && lower.includes('closed')),
  );

  let Icon = GitBranch;
  let colorClass = 'text-slate-400';
  let label = 'Repository';

  if (kind === 'pull') {
    if (isMerged) {
      Icon = GitMerge;
      colorClass = 'text-purple-400';
      label = `PR #${refId} · Merged`;
    } else if (isClosed) {
      Icon = GitPullRequestClosed;
      colorClass = 'text-red-400';
      label = `PR #${refId} · Closed`;
    } else {
      Icon = GitPullRequest;
      colorClass = 'text-emerald-400';
      label = `PR #${refId} · Open`;
    }
  } else if (kind === 'issues') {
    if (isClosed) {
      Icon = CheckCircle2;
      colorClass = 'text-purple-400';
      label = `Issue #${refId} · Closed`;
    } else {
      Icon = CircleDot;
      colorClass = 'text-emerald-400';
      label = `Issue #${refId} · Open`;
    }
  } else if (kind === 'commit') {
    Icon = GitCommit;
    colorClass = 'text-amber-400';
    label = `Commit ${refId?.slice(0, 7)}`;
  } else if (kind === 'releases') {
    Icon = Tag;
    colorClass = 'text-sky-400';
    label = `Release ${refId}`;
  } else if (kind === 'discussions') {
    Icon = MessageSquare;
    colorClass = 'text-indigo-400';
    label = `Discussion #${refId}`;
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`mt-1.5 flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition ${
        isMine
          ? 'border-white/25 bg-black/25 text-white hover:bg-black/35'
          : 'border-white/10 bg-[#0d0d11] text-zinc-100 hover:border-orange-500/40'
      }`}
    >
      <Icon className={`h-4 w-4 shrink-0 ${colorClass}`} />
      <div className="min-w-0">
        <div className="truncate font-semibold">
          {ghMeta?.title ? ghMeta.title : `${owner}/${repo}`}
        </div>
        <div className="truncate opacity-80">
          {ghMeta?.title ? `${owner}/${repo} · ${label}` : label}
        </div>
      </div>
    </a>
  );
}
