import { Phone, Video, MoreVertical } from 'lucide-react';
import { api } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';

interface Props {
  conversation: any;
}

export function ConversationHeader({ conversation }: Props) {
  const user = useAuthStore((s) => s.user);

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

  const startCall = async () => {
    try {
      await api.initiateCall(conversation.id);
    } catch (err) {
      console.error('Call failed', err);
    }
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
          onClick={startCall}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          title="Voice call"
        >
          <Phone className="h-5 w-5" />
        </button>
        <button
          onClick={startCall}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          title="Video call"
        >
          <Video className="h-5 w-5" />
        </button>
        <button className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800">
          <MoreVertical className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
