import { Module, forwardRef } from '@nestjs/common';
import { ChatGateway } from './gateways/chat.gateway';
import { MessagesModule } from '../modules/messages/messages.module';
import { PresenceModule } from '../modules/presence/presence.module';
import { ConversationsModule } from '../modules/conversations/conversations.module';

@Module({
  imports: [
    forwardRef(() => MessagesModule),
    PresenceModule,
    forwardRef(() => ConversationsModule),
  ],
  providers: [ChatGateway],
  exports: [ChatGateway],
})
export class RealtimeModule {}
