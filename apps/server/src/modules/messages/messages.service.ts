import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { ConversationsService } from '../conversations/conversations.service';

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversationsService: ConversationsService,
  ) {}

  /**
   * Persist message first, then return it for broadcast.
   * Idempotent via client-supplied idempotencyKey.
   */
  async create(
    senderId: string,
    data: {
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
        checksum?: string;
        width?: number;
        height?: number;
        durationMs?: number;
      }>;
    },
  ) {
    await this.conversationsService.assertMembership(data.conversationId, senderId);

    if (data.idempotencyKey) {
      const existing = await this.prisma.message.findUnique({
        where: {
          conversationId_idempotencyKey: {
            conversationId: data.conversationId,
            idempotencyKey: data.idempotencyKey,
          },
        },
        include: this.messageInclude(),
      });
      if (existing) return existing;
    }

    if (!data.content && (!data.attachments || data.attachments.length === 0) && data.type === 'text') {
      throw new BadRequestException('Message content or attachments required');
    }

    const message = await this.prisma.$transaction(async (tx: any) => {
      const msg = await tx.message.create({
        data: {
          conversationId: data.conversationId,
          senderId,
          content: data.content,
          type: data.type || 'text',
          replyToId: data.replyToId,
          idempotencyKey: data.idempotencyKey,
          attachments: data.attachments
            ? {
                create: data.attachments.map((a) => ({
                  storageKey: a.storageKey,
                  fileName: a.fileName,
                  mimeType: a.mimeType,
                  sizeBytes: a.sizeBytes,
                  checksum: a.checksum,
                  width: a.width,
                  height: a.height,
                  durationMs: a.durationMs,
                })),
              }
            : undefined,
        },
        include: this.messageInclude(),
      });

      // Bump conversation updatedAt
      await tx.conversation.update({
        where: { id: data.conversationId },
        data: { updatedAt: new Date() },
      });

      return msg;
    });

    return message;
  }

  async list(
    conversationId: string,
    userId: string,
    opts: { cursor?: string; limit?: number },
  ) {
    await this.conversationsService.assertMembership(conversationId, userId);

    const limit = Math.min(opts.limit ?? 50, 100);

    const messages = await this.prisma.message.findMany({
      where: {
        conversationId,
        deletedAt: null,
        ...(opts.cursor ? { createdAt: { lt: new Date(opts.cursor) } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
      include: this.messageInclude(),
    });

    const hasMore = messages.length > limit;
    const items = hasMore ? messages.slice(0, limit) : messages;

    return {
      items: items.reverse(), // chronological order for UI
      nextCursor: hasMore ? items[0]?.createdAt.toISOString() ?? null : null,
      hasMore,
    };
  }

  async edit(messageId: string, userId: string, content: string) {
    const message = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!message || message.deletedAt) throw new NotFoundException('Message not found');
    if (message.senderId !== userId) throw new ForbiddenException('Can only edit your own messages');

    return this.prisma.message.update({
      where: { id: messageId },
      data: { content, editedAt: new Date() },
      include: this.messageInclude(),
    });
  }

  async softDelete(messageId: string, userId: string) {
    const message = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!message || message.deletedAt) throw new NotFoundException('Message not found');
    if (message.senderId !== userId) throw new ForbiddenException('Can only delete your own messages');

    return this.prisma.message.update({
      where: { id: messageId },
      data: { deletedAt: new Date(), content: null },
    });
  }

  async addReaction(messageId: string, userId: string, emoji: string) {
    const message = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!message || message.deletedAt) throw new NotFoundException('Message not found');
    await this.conversationsService.assertMembership(message.conversationId, userId);

    return this.prisma.messageReaction.upsert({
      where: {
        messageId_userId_emoji: { messageId, userId, emoji },
      },
      create: { messageId, userId, emoji },
      update: {},
    });
  }

  async removeReaction(messageId: string, userId: string, emoji: string) {
    await this.prisma.messageReaction.deleteMany({
      where: { messageId, userId, emoji },
    });
    return { success: true };
  }

  async markDelivered(messageId: string, userId: string) {
    const message = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!message) return;
    if (message.senderId === userId) return; // don't receipt own messages

    await this.prisma.messageReceipt.upsert({
      where: {
        messageId_userId_status: { messageId, userId, status: 'delivered' },
      },
      create: { messageId, userId, status: 'delivered' },
      update: {},
    });
  }

  async markRead(messageIds: string[], userId: string) {
    for (const messageId of messageIds) {
      const message = await this.prisma.message.findUnique({ where: { id: messageId } });
      if (!message || message.senderId === userId) continue;

      await this.prisma.messageReceipt.upsert({
        where: {
          messageId_userId_status: { messageId, userId, status: 'read' },
        },
        create: { messageId, userId, status: 'read' },
        update: {},
      });
    }
    return { success: true };
  }

  private messageInclude() {
    return {
      sender: { select: { id: true, displayName: true, avatarUrl: true } },
      attachments: true,
      reactions: {
        include: { user: { select: { id: true, displayName: true } } },
      },
      receipts: true,
      replyTo: {
        select: {
          id: true,
          content: true,
          sender: { select: { id: true, displayName: true } },
        },
      },
    } as const;
  }
}
