import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const mockPrisma = {
    session: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
  };
  const mockConfig = {
    get: vi.fn((key: string, def?: string) => {
      if (key === 'TOKEN_ENCRYPTION_KEY') return 'test-encryption-key-32-bytes-long!';
      if (key === 'GITHUB_CLIENT_ID') return 'gh-client-id';
      if (key === 'GITHUB_CALLBACK_URL') return 'http://localhost:3001/api/v1/auth/github/callback';
      return def;
    }),
  };

  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AuthService(mockPrisma as any, mockConfig as any);
  });

  it('generates a 48-char hex OAuth state', () => {
    const state = service.generateState();
    expect(state).toMatch(/^[0-9a-f]{48}$/);
  });

  it('builds GitHub OAuth authorization URL with state', () => {
    const url = service.getGitHubAuthUrl('test-state-123');
    expect(url).toContain('https://github.com/login/oauth/authorize');
    expect(url).toContain('client_id=gh-client-id');
    expect(url).toContain('state=test-state-123');
  });

  it('returns null for expired or missing session', async () => {
    mockPrisma.session.findFirst.mockResolvedValue(null);
    const result = await service.validateSession('invalid-token');
    expect(result).toBeNull();
  });

  it('revokes session on logout by updating hashed token', async () => {
    mockPrisma.session.updateMany.mockResolvedValue({ count: 1 });
    await service.logout('raw-token');
    expect(mockPrisma.session.updateMany).toHaveBeenCalledTimes(1);
  });
});
