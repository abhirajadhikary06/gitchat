import {
  Controller,
  Get,
  Patch,
  Post,
  Delete,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { SessionGuard } from '../../common/guards/session.guard';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get(':id')
  @UseGuards(SessionGuard)
  getProfile(@Param('id') id: string) {
    return this.usersService.getById(id);
  }

  @Patch('me')
  @UseGuards(SessionGuard)
  updateMe(
    @CurrentUser() user: AuthUser,
    @Body() body: { displayName?: string; bio?: string; avatarUrl?: string },
  ) {
    return this.usersService.updateProfile(user.id, body);
  }

  @Patch('me/settings')
  @UseGuards(SessionGuard)
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      theme?: string;
      notificationEmail?: boolean;
      notificationPush?: boolean;
      notificationInApp?: boolean;
      showOnlineStatus?: boolean;
      allowDiscovery?: boolean;
    },
  ) {
    return this.usersService.updateSettings(user.id, body);
  }

  @Post(':id/block')
  @UseGuards(SessionGuard)
  block(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.usersService.blockUser(user.id, id);
  }

  @Delete(':id/block')
  @UseGuards(SessionGuard)
  unblock(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.usersService.unblockUser(user.id, id);
  }

  @Post(':id/report')
  @UseGuards(SessionGuard)
  report(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { reason: string; details?: string },
  ) {
    return this.usersService.reportUser(user.id, id, body.reason, body.details);
  }

  @Delete('me')
  @UseGuards(SessionGuard)
  deleteAccount(@CurrentUser() user: AuthUser) {
    return this.usersService.deleteAccount(user.id);
  }
}
