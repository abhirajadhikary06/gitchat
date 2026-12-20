import { Controller, Post, Get, Body, Query, UseGuards } from '@nestjs/common';
import { MediaService } from './media.service';
import { SessionGuard } from '../../common/guards/session.guard';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';

@Controller('media')
@UseGuards(SessionGuard)
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('upload-url')
  requestUpload(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      purpose: 'avatar' | 'attachment' | 'sticker';
    },
  ) {
    return this.mediaService.requestUpload(user.id, body);
  }

  @Get('download-url')
  getDownload(
    @CurrentUser() user: AuthUser,
    @Query('key') key: string,
  ) {
    return this.mediaService.getDownloadUrl(key, user.id);
  }
}
