import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger, NotFoundException } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { AuthService } from '../../modules/auth/auth.service';
import { MessagesService } from '../../modules/messages/messages.service';
import { PresenceService } from '../../modules/presence/presence.service';
import { ConversationsService } from '../../modules/conversations/conversations.service';
import { ClientEvents, ServerEvents } from '@gitchat/shared';

/**
 * Real-time gateway.
 *
 * Architectural note: On Vercel, long-lived WebSocket connections cannot run
 * inside ordinary serverless functions. Deploy this gateway on a persistent
 * runtime (or swap the transport for a managed provider) while keeping the
 * messaging business logic in MessagesService / PresenceService.
 */
@WebSocketGateway({
  cors: { origin: true, credentials: true },
  namespace: '/realtime',
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ChatGateway.name);
  /** socketId → userId */
  private readonly socketUsers = new Map<string, string>();
  /** userId → Set of socketIds (multi-device) */
  private readonly userSockets = new Map<string, Set<string>>();

  constructor(
    private readonly authService: AuthService,
    private readonly messagesService: MessagesService,
    private readonly presenceService: PresenceService,
    private readonly conversationsService: ConversationsService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        client.handshake.auth?.token ||
        client.handshake.headers?.cookie
          ?.split(';')
          .map((c) => c.trim())
          .find((c) => c.startsWith('gitchat_session='))
          ?.split('=')[1];

      if (!token) {
        client.disconnect(true);
        return;
      }

      const user = await this.authService.validateSession(token);
      if (!user) {
        client.disconnect(true);
        return;
      }

      this.socketUsers.set(client.id, user.id);
      if (!this.userSockets.has(user.id)) {
        this.userSockets.set(user.id, new Set());
      }
      this.userSockets.get(user.id)!.add(client.id);

      // Join personal room for direct events
      client.join(`user:${user.id}`);

      // Join all conversation rooms
      const conversations = await this.conversationsService.listForUser(user.id);
      for (const conv of conversations) {
        client.join(`conversation:${conv.id}`);
      }

      await this.presenceService.setOnline(user.id);
      this.server.emit(ServerEvents.PRESENCE_UPDATE, {
        v: '1',
        type: ServerEvents.PRESENCE_UPDATE,
        payload: { userId: user.id, status: 'online' },
        timestamp: new Date().toISOString(),
      });

      this.logger.debug(`Client connected: ${client.id} user=${user.id}`);
    } catch (err) {
      this.logger.warn(`Connection rejected: ${(err as Error).message}`);
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: Socket) {
    const userId = this.socketUsers.get(client.id);
    if (!userId) return;

    this.socketUsers.delete(client.id);
    const sockets = this.userSockets.get(userId);
    if (sockets) {
      sockets.delete(client.id);
      if (sockets.size === 0) {
        this.userSockets.delete(userId);
        await this.presenceService.setOffline(userId);
        this.server.emit(ServerEvents.PRESENCE_UPDATE, {
          v: '1',
          type: ServerEvents.PRESENCE_UPDATE,
          payload: { userId, status: 'offline' },
          timestamp: new Date().toISOString(),
        });
      }
    }
  }

  @SubscribeMessage(ClientEvents.MESSAGE_SEND)
  async onMessageSend(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    body: {
      conversationId: string;
      content?: string;
      type?: string;
      replyToId?: string;
      idempotencyKey?: string;
      attachments?: Array<{
        storageKey: string;
        fileName: string;
        mimeType: string;
        sizeBytes: number;
      }>;
    },
  ) {
    const userId = this.socketUsers.get(client.id);
    if (!userId) return { error: 'Unauthorized' };

    try {
      // Persist FIRST
      const message = await this.messagesService.create(userId, body);

      // Then broadcast
      this.server.to(`conversation:${body.conversationId}`).emit(ServerEvents.MESSAGE_CREATED, {
        v: '1',
        type: ServerEvents.MESSAGE_CREATED,
        payload: message,
        id: body.idempotencyKey,
        timestamp: new Date().toISOString(),
      });

      return { ok: true, message };
    } catch (err) {
      return { error: (err as Error).message };
    }
  }

  @SubscribeMessage(ClientEvents.MESSAGE_DELETE)
  async onMessageDelete(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId: string; messageId: string; scope?: 'me' | 'everyone' },
  ) {
    const userId = this.socketUsers.get(client.id);
    if (!userId) return { error: 'Unauthorized' };

    try {
      if (body.scope === 'everyone') {
        // Delete from DB — if already deleted (REST path ran first), still broadcast
        try {
          await this.messagesService.deleteForEveryone(body.messageId, userId);
        } catch (err) {
          if (!(err instanceof NotFoundException)) {
            throw err;
          }
          // NotFoundException means REST already deleted it — still broadcast
        }
        this.server.to(`conversation:${body.conversationId}`).emit(ServerEvents.MESSAGE_DELETED, {
          v: '1',
          type: ServerEvents.MESSAGE_DELETED,
          payload: { messageId: body.messageId, conversationId: body.conversationId, scope: 'everyone' },
          timestamp: new Date().toISOString(),
        });
      } else {
        await this.messagesService.deleteForMe(body.messageId, userId);
        // Only tell the requesting socket — it's a private hide
        client.emit(ServerEvents.MESSAGE_DELETED, {
          v: '1',
          type: ServerEvents.MESSAGE_DELETED,
          payload: { messageId: body.messageId, conversationId: body.conversationId, scope: 'me' },
          timestamp: new Date().toISOString(),
        });
      }
      return { ok: true };
    } catch (err) {
      return { error: (err as Error).message };
    }
  }

  @SubscribeMessage(ClientEvents.TYPING_START)
  async onTypingStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId: string },
  ) {
    const userId = this.socketUsers.get(client.id);
    if (!userId) return;

    await this.presenceService.setTyping(body.conversationId, userId);
    client.to(`conversation:${body.conversationId}`).emit(ServerEvents.TYPING_START, {
      v: '1',
      type: ServerEvents.TYPING_START,
      payload: { conversationId: body.conversationId, userId },
      timestamp: new Date().toISOString(),
    });
  }

  @SubscribeMessage(ClientEvents.TYPING_STOP)
  async onTypingStop(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId: string },
  ) {
    const userId = this.socketUsers.get(client.id);
    if (!userId) return;

    await this.presenceService.clearTyping(body.conversationId, userId);
    client.to(`conversation:${body.conversationId}`).emit(ServerEvents.TYPING_STOP, {
      v: '1',
      type: ServerEvents.TYPING_STOP,
      payload: { conversationId: body.conversationId, userId },
      timestamp: new Date().toISOString(),
    });
  }

  @SubscribeMessage(ClientEvents.MESSAGE_READ)
  async onMessageRead(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId: string; messageIds: string[] },
  ) {
    const userId = this.socketUsers.get(client.id);
    if (!userId) return;

    await this.messagesService.markRead(body.messageIds, userId);
    await this.conversationsService.markRead(body.conversationId, userId);

    client.to(`conversation:${body.conversationId}`).emit(ServerEvents.MESSAGE_READ, {
      v: '1',
      type: ServerEvents.MESSAGE_READ,
      payload: { conversationId: body.conversationId, userId, messageIds: body.messageIds },
      timestamp: new Date().toISOString(),
    });
  }

  @SubscribeMessage(ClientEvents.REACTION_ADD)
  async onReactionAdd(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { messageId: string; emoji: string; conversationId: string },
  ) {
    const userId = this.socketUsers.get(client.id);
    if (!userId) return;

    const reaction = await this.messagesService.addReaction(body.messageId, userId, body.emoji);
    this.server.to(`conversation:${body.conversationId}`).emit(ServerEvents.REACTION_ADDED, {
      v: '1',
      type: ServerEvents.REACTION_ADDED,
      payload: reaction,
      timestamp: new Date().toISOString(),
    });
  }

  @SubscribeMessage(ClientEvents.REACTION_REMOVE)
  async onReactionRemove(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { messageId: string; emoji: string; conversationId: string },
  ) {
    const userId = this.socketUsers.get(client.id);
    if (!userId) return;

    await this.messagesService.removeReaction(body.messageId, userId, body.emoji);
    this.server.to(`conversation:${body.conversationId}`).emit(ServerEvents.REACTION_REMOVED, {
      v: '1',
      type: ServerEvents.REACTION_REMOVED,
      payload: { messageId: body.messageId, userId, emoji: body.emoji },
      timestamp: new Date().toISOString(),
    });
  }

  @SubscribeMessage(ClientEvents.CALL_SIGNAL)
  async onCallSignal(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    body: {
      targetUserId?: string;
      conversationId?: string;
      callId?: string;
      signal?: unknown;
      sdp?: unknown;
      type?: string;
      video?: boolean;
    },
  ) {
    const userId = this.socketUsers.get(client.id);
    if (!userId) return;

    // Ring requests contain metadata only. A flat or nested SDP offer must
    // continue to the targeted WebRTC relay instead of being consumed here.
    if (body.type === 'offer' && body.conversationId && !body.signal && !body.sdp) {
      const otherUserIds = await this.conversationsService.getOtherMemberIds(body.conversationId, userId);
      for (const targetId of otherUserIds) {
        this.server.to(`user:${targetId}`).emit(ServerEvents.CALL_INCOMING, {
          v: '1',
          type: ServerEvents.CALL_INCOMING,
          payload: {
            callId: body.callId,
            conversationId: body.conversationId,
            fromUserId: userId,
            video: body.video ?? false,
          },
          timestamp: new Date().toISOString(),
        });
      }
      return { ok: true };
    }

    // Legacy / WebRTC signal relay: { targetUserId, signal }
    if (body.targetUserId) {
      this.server.to(`user:${body.targetUserId}`).emit(ServerEvents.CALL_SIGNAL, {
        v: '1',
        type: ServerEvents.CALL_SIGNAL,
        payload: { fromUserId: userId, signal: body.signal ?? body },
        timestamp: new Date().toISOString(),
      });
    }
    return { ok: true };
  }

  /** Helper for other services to emit into a conversation room */
  emitToConversation(conversationId: string, event: string, payload: unknown) {
    this.server.to(`conversation:${conversationId}`).emit(event, payload);
  }

  // ─── Call lifecycle socket handlers ──────────────────────────────────────

  @SubscribeMessage(ClientEvents.CALL_ACCEPT)
  async onCallAccept(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { callId: string; conversationId: string },
  ) {
    const userId = this.socketUsers.get(client.id);
    if (!userId) return { error: 'Unauthorized' };

    // Notify everyone in the conversation that the call was accepted
    this.server.to(`conversation:${body.conversationId}`).emit(ServerEvents.CALL_ACCEPTED, {
      v: '1',
      type: ServerEvents.CALL_ACCEPTED,
      payload: { callId: body.callId, conversationId: body.conversationId, acceptedBy: userId },
      timestamp: new Date().toISOString(),
    });
    return { ok: true };
  }

  @SubscribeMessage(ClientEvents.CALL_REJECT)
  async onCallReject(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { callId: string; conversationId: string },
  ) {
    const userId = this.socketUsers.get(client.id);
    if (!userId) return { error: 'Unauthorized' };

    this.server.to(`conversation:${body.conversationId}`).emit(ServerEvents.CALL_REJECTED, {
      v: '1',
      type: ServerEvents.CALL_REJECTED,
      payload: { callId: body.callId, conversationId: body.conversationId, rejectedBy: userId },
      timestamp: new Date().toISOString(),
    });
    return { ok: true };
  }

  @SubscribeMessage(ClientEvents.CALL_END)
  async onCallEnd(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { callId: string; conversationId: string; durationSeconds: number; callType: 'voice' | 'video' },
  ) {
    const userId = this.socketUsers.get(client.id);
    if (!userId) return { error: 'Unauthorized' };

    // Format duration e.g. "1m 23s"
    const d = Math.round(body.durationSeconds || 0);
    const mins = Math.floor(d / 60);
    const secs = d % 60;
    const durationLabel = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
    const icon = body.callType === 'video' ? '📹' : '📞';
    const content = `${icon} ${body.callType === 'video' ? 'Video' : 'Voice'} call · ${durationLabel}`;

    // Persist a system message so both sides see it in the chat log
    try {
      const message = await this.messagesService.create(userId, {
        conversationId: body.conversationId,
        content,
        type: 'system',
        idempotencyKey: `call-end-${body.callId}`,
      });

      this.server.to(`conversation:${body.conversationId}`).emit(ServerEvents.MESSAGE_CREATED, {
        v: '1',
        type: ServerEvents.MESSAGE_CREATED,
        payload: message,
        timestamp: new Date().toISOString(),
      });
    } catch { /* ignore duplicate idempotency */ }

    this.server.to(`conversation:${body.conversationId}`).emit(ServerEvents.CALL_ENDED, {
      v: '1',
      type: ServerEvents.CALL_ENDED,
      payload: { callId: body.callId, conversationId: body.conversationId, endedBy: userId, durationSeconds: body.durationSeconds },
      timestamp: new Date().toISOString(),
    });
    return { ok: true };
  }
}
