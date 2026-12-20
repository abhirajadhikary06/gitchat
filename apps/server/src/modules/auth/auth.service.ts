import { Injectable, Logger, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { createHash, randomBytes, createCipheriv, createDecipheriv } from 'crypto';
import type { AuthUser } from '../../common/decorators/current-user.decorator';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly encryptionKey: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    const key = this.config.get<string>('TOKEN_ENCRYPTION_KEY') || 'dev-encryption-key-32b!!';
    this.encryptionKey = createHash('sha256').update(key).digest();
  }

  // ─── OAuth URL builders ───────────────────────────────────────────

  getGitHubAuthUrl(state: string): string {
    const clientId = this.config.get<string>('GITHUB_CLIENT_ID');
    const callback = this.config.get<string>('GITHUB_CALLBACK_URL');
    if (!clientId || !callback) {
      throw new BadRequestException('GitHub OAuth is not configured');
    }
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callback,
      scope: 'read:user user:email',
      state,
    });
    return `https://github.com/login/oauth/authorize?${params}`;
  }

  getGitLabAuthUrl(state: string): string {
    const clientId = this.config.get<string>('GITLAB_CLIENT_ID');
    const callback = this.config.get<string>('GITLAB_CALLBACK_URL');
    if (!clientId || !callback) {
      throw new BadRequestException('GitLab OAuth is not configured');
    }
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callback,
      response_type: 'code',
      scope: 'read_user',
      state,
    });
    return `https://gitlab.com/oauth/authorize?${params}`;
  }

  // ─── OAuth callbacks ──────────────────────────────────────────────

  async handleGitHubCallback(code: string): Promise<{ user: AuthUser; sessionToken: string }> {
    const clientId = this.config.get<string>('GITHUB_CLIENT_ID')!;
    const clientSecret = this.config.get<string>('GITHUB_CLIENT_SECRET')!;
    const callback = this.config.get<string>('GITHUB_CALLBACK_URL')!;

    // Exchange code for token
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: callback,
      }),
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenData.access_token) {
      throw new UnauthorizedException(tokenData.error || 'GitHub token exchange failed');
    }

    // Fetch profile
    const profileRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'GitChat',
      },
    });
    const profile = (await profileRes.json()) as {
      id: number;
      login: string;
      name: string | null;
      email: string | null;
      avatar_url: string;
      html_url: string;
      bio: string | null;
    };

    // Fetch primary email if missing
    let email = profile.email;
    if (!email) {
      const emailRes = await fetch('https://api.github.com/user/emails', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'GitChat',
        },
      });
      const emails = (await emailRes.json()) as Array<{ email: string; primary: boolean; verified: boolean }>;
      const primary = emails.find((e) => e.primary && e.verified) || emails[0];
      email = primary?.email ?? null;
    }

    return this.upsertIdentityAndSession({
      provider: 'github',
      providerUserId: String(profile.id),
      username: profile.login,
      displayName: profile.name || profile.login,
      email,
      avatarUrl: profile.avatar_url,
      profileUrl: profile.html_url,
      bio: profile.bio,
      accessToken: tokenData.access_token,
    });
  }

  async handleGitLabCallback(code: string): Promise<{ user: AuthUser; sessionToken: string }> {
    const clientId = this.config.get<string>('GITLAB_CLIENT_ID')!;
    const clientSecret = this.config.get<string>('GITLAB_CLIENT_SECRET')!;
    const callback = this.config.get<string>('GITLAB_CALLBACK_URL')!;

    const tokenRes = await fetch('https://gitlab.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: callback,
      }),
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenData.access_token) {
      throw new UnauthorizedException(tokenData.error || 'GitLab token exchange failed');
    }

    const profileRes = await fetch('https://gitlab.com/api/v4/user', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = (await profileRes.json()) as {
      id: number;
      username: string;
      name: string;
      email: string | null;
      avatar_url: string;
      web_url: string;
      bio: string | null;
    };

    return this.upsertIdentityAndSession({
      provider: 'gitlab',
      providerUserId: String(profile.id),
      username: profile.username,
      displayName: profile.name || profile.username,
      email: profile.email,
      avatarUrl: profile.avatar_url,
      profileUrl: profile.web_url,
      bio: profile.bio,
      accessToken: tokenData.access_token,
    });
  }

  // ─── Core identity + session ──────────────────────────────────────

  private async upsertIdentityAndSession(data: {
    provider: string;
    providerUserId: string;
    username: string;
    displayName: string;
    email: string | null;
    avatarUrl: string;
    profileUrl: string;
    bio: string | null;
    accessToken: string;
  }): Promise<{ user: AuthUser; sessionToken: string }> {
    const existing = await this.prisma.userIdentity.findUnique({
      where: {
        provider_providerUserId: {
          provider: data.provider,
          providerUserId: data.providerUserId,
        },
      },
      include: { user: true },
    });

    let userId: string;

    if (existing) {
      userId = existing.userId;
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          displayName: data.displayName,
          avatarUrl: data.avatarUrl,
          bio: data.bio,
          email: data.email ?? undefined,
        },
      });
      await this.prisma.userIdentity.update({
        where: { id: existing.id },
        data: {
          username: data.username,
          profileUrl: data.profileUrl,
          accessTokenEncrypted: this.encrypt(data.accessToken),
        },
      });
    } else {
      // Create new user + identity (never auto-merge by email alone)
      const user = await this.prisma.user.create({
        data: {
          displayName: data.displayName,
          email: data.email,
          avatarUrl: data.avatarUrl,
          bio: data.bio,
          identities: {
            create: {
              provider: data.provider,
              providerUserId: data.providerUserId,
              username: data.username,
              profileUrl: data.profileUrl,
              accessTokenEncrypted: this.encrypt(data.accessToken),
            },
          },
          settings: { create: {} },
        },
      });
      userId = user.id;
    }

    const sessionToken = await this.createSession(userId);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });

    return {
      user: {
        id: user.id,
        displayName: user.displayName,
        email: user.email,
        avatarUrl: user.avatarUrl,
      },
      sessionToken,
    };
  }

  async createSession(userId: string, meta?: { userAgent?: string; ipAddress?: string }): Promise<string> {
    const raw = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(raw).digest('hex');

    await this.prisma.session.create({
      data: {
        userId,
        tokenHash,
        userAgent: meta?.userAgent,
        ipAddress: meta?.ipAddress,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
    });

    return raw;
  }

  async validateSession(rawToken: string): Promise<AuthUser | null> {
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const session = await this.prisma.session.findFirst({
      where: {
        tokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    if (!session || session.user.deletedAt) return null;

    return {
      id: session.user.id,
      displayName: session.user.displayName,
      email: session.user.email,
      avatarUrl: session.user.avatarUrl,
    };
  }

  async logout(rawToken: string): Promise<void> {
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    await this.prisma.session.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        identities: {
          select: {
            id: true,
            provider: true,
            username: true,
            profileUrl: true,
            createdAt: true,
          },
        },
        settings: true,
      },
    });
    if (!user || user.deletedAt) throw new UnauthorizedException();
    return user;
  }

  async linkIdentity(
    userId: string,
    data: {
      provider: string;
      providerUserId: string;
      username: string;
      profileUrl: string;
      accessToken: string;
    },
  ) {
    const existing = await this.prisma.userIdentity.findUnique({
      where: {
        provider_providerUserId: {
          provider: data.provider,
          providerUserId: data.providerUserId,
        },
      },
    });
    if (existing && existing.userId !== userId) {
      throw new BadRequestException('This identity is already linked to another account');
    }
    if (existing) return existing;

    return this.prisma.userIdentity.create({
      data: {
        userId,
        provider: data.provider,
        providerUserId: data.providerUserId,
        username: data.username,
        profileUrl: data.profileUrl,
        accessTokenEncrypted: this.encrypt(data.accessToken),
      },
    });
  }

  // ─── Crypto helpers ───────────────────────────────────────────────

  private encrypt(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, encrypted]).toString('base64');
  }

  private decrypt(ciphertext: string): string {
    const buf = Buffer.from(ciphertext, 'base64');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  }

  generateState(): string {
    return randomBytes(24).toString('hex');
  }
}
