import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { CallsService } from './calls.service';
import { SessionGuard } from '../../common/guards/session.guard';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';

@Controller('calls')
@UseGuards(SessionGuard)
export class CallsController {
  constructor(private readonly callsService: CallsService) {}

  @Get('ice-servers')
  iceServers() {
    return this.callsService.getIceServers();
  }

  @Get('history')
  history(@CurrentUser() user: AuthUser) {
    return this.callsService.history(user.id);
  }

  @Post()
  initiate(
    @CurrentUser() user: AuthUser,
    @Body() body: { conversationId: string },
  ) {
    return this.callsService.initiate(user.id, body.conversationId);
  }

  @Post(':id/accept')
  accept(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.callsService.accept(user.id, id);
  }

  @Post(':id/reject')
  reject(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.callsService.reject(user.id, id);
  }

  @Post(':id/end')
  end(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.callsService.end(user.id, id);
  }
}
