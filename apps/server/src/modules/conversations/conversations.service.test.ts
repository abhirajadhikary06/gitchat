import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { ConversationsService } from './conversations.service';

describe('ConversationsService', () => {
  const mockPrisma = {
    conversationMember: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
  };
  const mockUsers = {
    isBlocked: vi.fn().mockResolvedValue(false),
  };

  let service: ConversationsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ConversationsService(mockPrisma as any, mockUsers as any);
  });

  it('throws ForbiddenException when user is not a member', async () => {
    mockPrisma.conversationMember.findFirst.mockResolvedValue(null);
    await expect(service.assertMembership('conv1', 'u1')).rejects.toThrow(ForbiddenException);
  });

  it('returns membership when user is a member', async () => {
    const member = { conversationId: 'conv1', userId: 'u1', role: 'member' };
    mockPrisma.conversationMember.findFirst.mockResolvedValue(member);
    const result = await service.assertMembership('conv1', 'u1');
    expect(result).toEqual(member);
  });
});
