import {
  Controller,
  Get,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { SessionGuard } from '../../common/guards/session.guard';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { SESSION_COOKIE_NAME } from '@gitchat/shared';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  private setSessionCookie(res: Response, token: string) {
    const isProd = this.config.get('NODE_ENV') === 'production';
    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      maxAge: 30 * 24 * 60 * 60 * 1000,
      path: '/',
    });
  }

  @Get('github')
  githubStart(@Res() res: Response) {
    const state = this.authService.generateState();
    res.cookie('oauth_state', state, {
      httpOnly: true,
      maxAge: 600_000,
      sameSite: 'lax',
      path: '/',
    });
    const url = this.authService.getGitHubAuthUrl(state);
    return res.redirect(url);
  }

  @Get('github/callback')
  async githubCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const storedState = req.cookies?.['oauth_state'];
    if (!state || !storedState || state !== storedState) {
      throw new BadRequestException('Invalid OAuth state');
    }
    res.clearCookie('oauth_state');

    if (!code) throw new BadRequestException('Missing authorization code');

    const { sessionToken } = await this.authService.handleGitHubCallback(code);
    this.setSessionCookie(res, sessionToken);

    const webUrl = this.config.get<string>('WEB_URL', 'http://localhost:5173');
    return res.redirect(`${webUrl}/`);
  }

  @Get('gitlab')
  gitlabStart(@Res() res: Response) {
    const state = this.authService.generateState();
    res.cookie('oauth_state', state, {
      httpOnly: true,
      maxAge: 600_000,
      sameSite: 'lax',
      path: '/',
    });
    const url = this.authService.getGitLabAuthUrl(state);
    return res.redirect(url);
  }

  @Get('gitlab/callback')
  async gitlabCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const storedState = req.cookies?.['oauth_state'];
    if (!state || !storedState || state !== storedState) {
      throw new BadRequestException('Invalid OAuth state');
    }
    res.clearCookie('oauth_state');

    if (!code) throw new BadRequestException('Missing authorization code');

    const { sessionToken } = await this.authService.handleGitLabCallback(code);
    this.setSessionCookie(res, sessionToken);

    const webUrl = this.config.get<string>('WEB_URL', 'http://localhost:5173');
    return res.redirect(`${webUrl}/`);
  }

  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = req.cookies?.[SESSION_COOKIE_NAME];
    if (token) {
      await this.authService.logout(token);
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return { success: true };
  }

  @Get('me')
  @UseGuards(SessionGuard)
  async me(@CurrentUser() user: AuthUser) {
    return this.authService.getMe(user.id);
  }
}
