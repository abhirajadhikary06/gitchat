import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { ConversationsService } from '../conversations/conversations.service';

@Injectable()
export class CallsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversationsService: ConversationsService,
    private readonly config: ConfigService,
  ) {}

  async initiate(userId: string, conversationId: string) {
    await this.conversationsService.assertMembership(conversationId, userId);

    const members = await this.prisma.conversationMember.findMany({
      where: { conversationId, leftAt: null },
    });

    const call = await this.prisma.callSession.create({
      data: {
        conversationId,
        initiatedById: userId,
        status: 'ringing',
        participants: {
          create: members.map((m: { userId: string }) => ({
            userId: m.userId,
            status: m.userId === userId ? 'joined' : 'invited',
            joinedAt: m.userId === userId ? new Date() : null,
          })),
        },
      },
      include: { participants: true },
    });

    return call;
  }

  async accept(userId: string, callId: string) {
    const call = await this.prisma.callSession.findUnique({
      where: { id: callId },
      include: { participants: true },
    });
    if (!call) throw new NotFoundException('Call not found');

    const participant = call.participants.find((p: { userId: string }) => p.userId === userId);
    if (!participant) throw new ForbiddenException('Not a participant');

    await this.prisma.callParticipant.update({
      where: { id: participant.id },
      data: { status: 'joined', joinedAt: new Date() },
    });

    if (call.status === 'ringing') {
      await this.prisma.callSession.update({
        where: { id: callId },
        data: { status: 'active', startedAt: new Date() },
      });
    }

    return this.prisma.callSession.findUnique({
      where: { id: callId },
      include: { participants: true },
    });
  }

  async reject(userId: string, callId: string) {
    const call = await this.prisma.callSession.findUnique({
      where: { id: callId },
      include: { participants: true },
    });
    if (!call) throw new NotFoundException('Call not found');

    await this.prisma.callParticipant.updateMany({
      where: { callSessionId: callId, userId },
      data: { status: 'rejected' },
    });

    await this.prisma.callSession.update({
      where: { id: callId },
      data: { status: 'rejected', endedAt: new Date() },
    });

    return { success: true };
  }

  async end(userId: string, callId: string) {
    const call = await this.prisma.callSession.findUnique({
      where: { id: callId },
      include: { participants: true },
    });
    if (!call) throw new NotFoundException('Call not found');

    const isParticipant = call.participants.some((p: { userId: string }) => p.userId === userId);
    if (!isParticipant) throw new ForbiddenException();

    await this.prisma.callSession.update({
      where: { id: callId },
      data: { status: 'ended', endedAt: new Date() },
    });

    await this.prisma.callParticipant.updateMany({
      where: { callSessionId: callId, status: 'joined' },
      data: { status: 'left', leftAt: new Date() },
    });

    return { success: true };
  }

  getIceServers() {
    const stun = this.config.get<string>('STUN_SERVER_URL') || 'stun:stun.l.google.com:19302';
    const turn = this.config.get<string>('TURN_SERVER_URL');
    const turnUser = this.config.get<string>('TURN_USERNAME');
    const turnPass = this.config.get<string>('TURN_PASSWORD');

    const servers: Array<Record<string, unknown>> = [{ urls: stun }];
    if (turn) {
      servers.push({
        urls: turn,
        username: turnUser,
        credential: turnPass,
      });
    }
    return { iceServers: servers };
  }

  async history(userId: string, limit = 20) {
    return this.prisma.callSession.findMany({
      where: {
        participants: { some: { userId } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        participants: {
          include: {
            user: { select: { id: true, displayName: true, avatarUrl: true } },
          },
        },
      },
    });
  }
}
