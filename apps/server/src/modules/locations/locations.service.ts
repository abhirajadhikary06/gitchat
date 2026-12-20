import { Injectable, BadRequestException } from '@nestjs/common';
import { MessagesService } from '../messages/messages.service';

@Injectable()
export class LocationsService {
  constructor(private readonly messagesService: MessagesService) {}

  /**
   * Share a static location as a message.
   * Coordinates are validated server-side. Live location uses the real-time channel.
   */
  async shareLocation(
    userId: string,
    data: {
      conversationId: string;
      latitude: number;
      longitude: number;
      label?: string;
      idempotencyKey?: string;
    },
  ) {
    if (
      typeof data.latitude !== 'number' ||
      typeof data.longitude !== 'number' ||
      data.latitude < -90 ||
      data.latitude > 90 ||
      data.longitude < -180 ||
      data.longitude > 180
    ) {
      throw new BadRequestException('Invalid coordinates');
    }

    const content = JSON.stringify({
      lat: data.latitude,
      lng: data.longitude,
      label: data.label || null,
      sharedAt: new Date().toISOString(),
    });

    return this.messagesService.create(userId, {
      conversationId: data.conversationId,
      content,
      type: 'location',
      idempotencyKey: data.idempotencyKey,
    });
  }
}
