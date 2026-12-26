import { NotFoundException } from '@nestjs/common';
import { ServerEvents } from '@gitchat/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatGateway } from './chat.gateway';

describe('ChatGateway message deletion', () => {
  const deleteForEveryone = vi.fn();
  const deleteForMe = vi.fn();
  const emit = vi.fn();
  const to = vi.fn();

  let gateway: ChatGateway;
  let client: any;

  beforeEach(() => {
    vi.clearAllMocks();
    deleteForEveryone.mockReset();
    deleteForMe.mockReset();
    to.mockReturnValue({ emit });

    gateway = new ChatGateway(
      {} as any,
      { deleteForEveryone, deleteForMe } as any,
      {} as any,
      {} as any,
    );
    (gateway as any).socketUsers.set('socket-1', 'user-1');
    gateway.server = { to } as any;
    client = { id: 'socket-1', emit: vi.fn() };
  });

  it('returns an error and does not broadcast when deletion fails', async () => {
    deleteForEveryone.mockRejectedValue(new Error('database unavailable'));

    const result = await gateway.onMessageDelete(client, {
      conversationId: 'conv-1',
      messageId: 'message-1',
      scope: 'everyone',
    });

    expect(result).toEqual({ error: 'database unavailable' });
    expect(to).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('still broadcasts when the message was already deleted', async () => {
    deleteForEveryone.mockRejectedValue(new NotFoundException('Message not found'));

    const result = await gateway.onMessageDelete(client, {
      conversationId: 'conv-1',
      messageId: 'message-1',
      scope: 'everyone',
    });

    expect(result).toEqual({ ok: true });
    expect(to).toHaveBeenCalledWith('conversation:conv-1');
    expect(emit).toHaveBeenCalledWith(
      ServerEvents.MESSAGE_DELETED,
      expect.objectContaining({
        payload: {
          messageId: 'message-1',
          conversationId: 'conv-1',
          scope: 'everyone',
        },
      }),
    );
  });
});
