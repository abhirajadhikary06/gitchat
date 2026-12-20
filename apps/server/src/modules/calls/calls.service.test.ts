import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CallsService } from './calls.service';

describe('CallsService', () => {
  const mockPrisma = {
    conversationMember: {
      findMany: vi.fn(),
    },
    callSession: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    callParticipant: {
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  };
  const mockConfig = {
    get: vi.fn().mockReturnValue(undefined),
  };

  const mockConversations = {
    assertMembership: vi.fn().mockResolvedValue(true),
  };

  let service: CallsService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockConversations.assertMembership.mockResolvedValue(true);
    service = new CallsService(mockPrisma as any, mockConversations as any, mockConfig as any);
  });

  it('throws ForbiddenException when initiating call outside conversation', async () => {
    mockConversations.assertMembership.mockRejectedValue(new ForbiddenException());
    await expect(service.initiate('u1', 'conv1')).rejects.toThrow(ForbiddenException);
  });

  it('creates a ringing call session for conversation members', async () => {
    mockPrisma.conversationMember.findMany.mockResolvedValue([
      { userId: 'u1' },
      { userId: 'u2' },
    ]);
    mockPrisma.callSession.create.mockResolvedValue({ id: 'call-1', status: 'ringing' });

    const call = await service.initiate('u1', 'conv1');
    expect(call.status).toBe('ringing');
    expect(mockPrisma.callSession.create).toHaveBeenCalledTimes(1);
  });

  it('throws NotFoundException when accepting non-existent call', async () => {
    mockPrisma.callSession.findUnique.mockResolvedValue(null);
    await expect(service.accept('u1', 'missing')).rejects.toThrow(NotFoundException);
  });
});
