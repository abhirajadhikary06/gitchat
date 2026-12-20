import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { LocationsService } from './locations.service';
import { SessionGuard } from '../../common/guards/session.guard';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';

@Controller('locations')
@UseGuards(SessionGuard)
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Post('share')
  share(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      conversationId: string;
      latitude: number;
      longitude: number;
      label?: string;
      idempotencyKey?: string;
    },
  ) {
    return this.locationsService.shareLocation(user.id, body);
  }
}
