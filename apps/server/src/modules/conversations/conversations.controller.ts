import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ConversationsService } from './conversations.service';
import { SessionGuard } from '../../common/guards/session.guard';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';

@Controller('conversations')
@UseGuards(SessionGuard)
export class ConversationsController {
  constructor(private readonly conversationsService: ConversationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.conversationsService.listForUser(user.id);
  }

  @Post('direct')
  createDirect(
    @CurrentUser() user: AuthUser,
    @Body() body: { userId: string },
  ) {
    return this.conversationsService.createDirect(user.id, body.userId);
  }

  @Post('group')
  createGroup(
    @CurrentUser() user: AuthUser,
    @Body() body: { name: string; memberIds: string[] },
  ) {
    return this.conversationsService.createGroup(user.id, body.name, body.memberIds || []);
  }

  @Get(':id')
  getOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.conversationsService.getById(id, user.id);
  }

  @Post(':id/members')
  addMember(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { userId: string },
  ) {
    return this.conversationsService.addMember(id, user.id, body.userId);
  }

  @Delete(':id/members/:userId')
  removeMember(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('userId') targetUserId: string,
  ) {
    return this.conversationsService.removeMember(id, user.id, targetUserId);
  }

  @Post(':id/read')
  markRead(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.conversationsService.markRead(id, user.id);
  }

  @Delete(':id')
  leaveConversation(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.conversationsService.leaveConversation(id, user.id);
  }
}
