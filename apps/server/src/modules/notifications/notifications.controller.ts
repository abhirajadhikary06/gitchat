import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { SessionGuard } from '../../common/guards/session.guard';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';

@Controller('notifications')
@UseGuards(SessionGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.notificationsService.list(user.id, {
      cursor,
      limit: limit ? parseInt(limit, 10) : 30,
    });
  }

  @Post('read')
  markRead(
    @CurrentUser() user: AuthUser,
    @Body() body: { notificationIds?: string[] },
  ) {
    return this.notificationsService.markRead(user.id, body.notificationIds);
  }
}
