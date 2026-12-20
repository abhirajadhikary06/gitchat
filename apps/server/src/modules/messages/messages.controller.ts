import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { MessagesService } from './messages.service';
import { SessionGuard } from '../../common/guards/session.guard';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';

@Controller()
@UseGuards(SessionGuard)
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Get('conversations/:conversationId/messages')
  list(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.messagesService.list(conversationId, user.id, {
      cursor,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Post('conversations/:conversationId/messages')
  create(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Body()
    body: {
      content?: string;
      type?: string;
      replyToId?: string;
      idempotencyKey?: string;
      attachments?: Array<{
        storageKey: string;
        fileName: string;
        mimeType: string;
        sizeBytes: number;
        checksum?: string;
        width?: number;
        height?: number;
        durationMs?: number;
      }>;
    },
  ) {
    return this.messagesService.create(user.id, { conversationId, ...body });
  }

  @Patch('messages/:id')
  edit(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { content: string },
  ) {
    return this.messagesService.edit(id, user.id, body.content);
  }

  @Delete('messages/:id')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('scope') scope?: string,
  ) {
    if (scope === 'everyone') {
      return this.messagesService.deleteForEveryone(id, user.id);
    }
    return this.messagesService.deleteForMe(id, user.id);
  }

  @Post('messages/:id/reactions')
  addReaction(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { emoji: string },
  ) {
    return this.messagesService.addReaction(id, user.id, body.emoji);
  }

  @Delete('messages/:id/reactions/:emoji')
  removeReaction(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('emoji') emoji: string,
  ) {
    return this.messagesService.removeReaction(id, user.id, decodeURIComponent(emoji));
  }

  @Post('messages/read')
  markRead(
    @CurrentUser() user: AuthUser,
    @Body() body: { messageIds: string[] },
  ) {
    return this.messagesService.markRead(body.messageIds || [], user.id);
  }
}
