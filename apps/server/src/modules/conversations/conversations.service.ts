import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { UsersService } from '../users/users.service';

@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
  ) {}

  async createDirect(userId: string, otherUserId: string) {
    if (userId === otherUserId) {
      throw new BadRequestException('Cannot create a conversation with yourself');
    }

    const blocked = await this.usersService.isBlocked(userId, otherUserId);
    if (blocked) throw new ForbiddenException('Cannot start a conversation with this user');

    // Prevent duplicate direct conversations between the same pair
    const existing = await this.prisma.conversation.findFirst({
      where: {
        type: 'direct',
        deletedAt: null,
        AND: [
          { members: { some: { userId, leftAt: null } } },
          { members: { some: { userId: otherUserId, leftAt: null } } },
        ],
      },
      include: {
        members: {
          where: { leftAt: null },
          include: {
            user: {
              select: { id: true, displayName: true, avatarUrl: true },
            },
          },
        },
      },
    });

    if (existing) return existing;

    return this.prisma.conversation.create({
      data: {
        type: 'direct',
        createdById: userId,
        members: {
          create: [
            { userId, role: 'member' },
            { userId: otherUserId, role: 'member' },
          ],
        },
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, displayName: true, avatarUrl: true } },
          },
        },
      },
    });
  }

  async createGroup(userId: string, name: string, memberIds: string[]) {
    const uniqueMembers = [...new Set([userId, ...memberIds])];

    return this.prisma.conversation.create({
      data: {
        type: 'group',
        name,
        createdById: userId,
        members: {
          create: uniqueMembers.map((id) => ({
            userId: id,
            role: id === userId ? 'admin' : 'member',
          })),
        },
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, displayName: true, avatarUrl: true } },
          },
        },
      },
    });
  }

  async listForUser(userId: string) {
    const memberships = await this.prisma.conversationMember.findMany({
      where: { userId, leftAt: null },
      include: {
        conversation: {
          include: {
            members: {
              where: { leftAt: null },
              include: {
                user: { select: { id: true, displayName: true, avatarUrl: true } },
              },
            },
            messages: {
              where: { deletedAt: null },
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: {
                sender: { select: { id: true, displayName: true } },
              },
            },
          },
        },
      },
      orderBy: { conversation: { updatedAt: 'desc' } },
    });

    return memberships
      .filter((m: any) => !m.conversation.deletedAt)
      .map((m: any) => {
        const lastMessage = m.conversation.messages[0] ?? null;
        const unread =
          lastMessage && lastMessage.senderId !== userId
            ? !m.lastReadAt || lastMessage.createdAt > m.lastReadAt
              ? 1
              : 0
            : 0;

        return {
          id: m.conversation.id,
          type: m.conversation.type,
          name: m.conversation.name,
          avatarUrl: m.conversation.avatarUrl,
          members: m.conversation.members,
          lastMessage,
          unreadCount: unread,
          updatedAt: m.conversation.updatedAt,
          myRole: m.role,
        };
      });
  }

  async getById(conversationId: string, userId: string) {
    await this.assertMembership(conversationId, userId);

    return this.prisma.conversation.findFirstOrThrow({
      where: { id: conversationId, deletedAt: null },
      include: {
        members: {
          where: { leftAt: null },
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                avatarUrl: true,
                identities: { select: { provider: true, username: true } },
              },
            },
          },
        },
      },
    });
  }

  async addMember(conversationId: string, actorId: string, newUserId: string) {
    const membership = await this.assertMembership(conversationId, actorId);
    if (membership.role !== 'admin') {
      throw new ForbiddenException('Only admins can add members');
    }

    const conv = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
    });
    if (conv.type !== 'group') {
      throw new BadRequestException('Cannot add members to a direct conversation');
    }

    const existing = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: newUserId } },
    });
    if (existing && !existing.leftAt) {
      throw new ConflictException('User is already a member');
    }

    if (existing) {
      return this.prisma.conversationMember.update({
        where: { id: existing.id },
        data: { leftAt: null, joinedAt: new Date(), role: 'member' },
      });
    }

    return this.prisma.conversationMember.create({
      data: { conversationId, userId: newUserId, role: 'member' },
    });
  }

  async removeMember(conversationId: string, actorId: string, targetUserId: string) {
    const membership = await this.assertMembership(conversationId, actorId);
    if (membership.role !== 'admin' && actorId !== targetUserId) {
      throw new ForbiddenException('Only admins can remove other members');
    }

    await this.prisma.conversationMember.updateMany({
      where: { conversationId, userId: targetUserId, leftAt: null },
      data: { leftAt: new Date() },
    });
    return { success: true };
  }

  async assertMembership(conversationId: string, userId: string) {
    const membership = await this.prisma.conversationMember.findFirst({
      where: { conversationId, userId, leftAt: null },
    });
    if (!membership) {
      throw new ForbiddenException('Not a member of this conversation');
    }
    return membership;
  }

  async markRead(conversationId: string, userId: string) {
    await this.assertMembership(conversationId, userId);
    await this.prisma.conversationMember.updateMany({
      where: { conversationId, userId },
      data: { lastReadAt: new Date() },
    });
    return { success: true };
  }

  /**
   * Removes the user from the conversation (sets leftAt).
   * For direct conversations this hides it from their list permanently.
   * The other participant's history is unaffected.
   */
  /**
   * Returns all active member userIds for a conversation (excluding the caller).
   */
  async getOtherMemberIds(conversationId: string, excludeUserId: string): Promise<string[]> {
    const members = await this.prisma.conversationMember.findMany({
      where: { conversationId, leftAt: null, userId: { not: excludeUserId } },
      select: { userId: true },
    });
    return members.map((m: { userId: string }) => m.userId);
  }

  async leaveConversation(conversationId: string, userId: string) {
    await this.assertMembership(conversationId, userId);
    await this.prisma.conversationMember.updateMany({
      where: { conversationId, userId, leftAt: null },
      data: { leftAt: new Date() },
    });
    return { success: true };
  }
}
