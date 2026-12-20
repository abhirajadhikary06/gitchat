/**
 * Versioned real-time event protocol for GitChat.
 * All events are namespaced and versioned for forward compatibility.
 */

export const REALTIME_PROTOCOL_VERSION = '1';

/** Client → Server events */
export const ClientEvents = {
  MESSAGE_SEND: 'message.send',
  MESSAGE_EDIT: 'message.edit',
  MESSAGE_DELETE: 'message.delete',
  MESSAGE_READ: 'message.read',
  TYPING_START: 'typing.start',
  TYPING_STOP: 'typing.stop',
  REACTION_ADD: 'reaction.add',
  REACTION_REMOVE: 'reaction.remove',
  PRESENCE_UPDATE: 'presence.update',
  CALL_SIGNAL: 'call.signal',
  CALL_ACCEPT: 'call.accept',
  CALL_REJECT: 'call.reject',
  CALL_END: 'call.end',
  LOCATION_UPDATE: 'location.update',
} as const;

/** Server → Client events */
export const ServerEvents = {
  MESSAGE_CREATED: 'message.created',
  MESSAGE_EDITED: 'message.edited',
  MESSAGE_DELETED: 'message.deleted',
  MESSAGE_DELIVERED: 'message.delivered',
  MESSAGE_READ: 'message.read',
  TYPING_START: 'typing.start',
  TYPING_STOP: 'typing.stop',
  PRESENCE_UPDATE: 'presence.update',
  REACTION_ADDED: 'reaction.added',
  REACTION_REMOVED: 'reaction.removed',
  CONVERSATION_CREATED: 'conversation.created',
  CONVERSATION_UPDATED: 'conversation.updated',
  CALL_INCOMING: 'call.incoming',
  CALL_ACCEPTED: 'call.accepted',
  CALL_REJECTED: 'call.rejected',
  CALL_ENDED: 'call.ended',
  CALL_SIGNAL: 'call.signal',
  NOTIFICATION: 'notification',
  ERROR: 'error',
} as const;

export type ClientEvent = (typeof ClientEvents)[keyof typeof ClientEvents];
export type ServerEvent = (typeof ServerEvents)[keyof typeof ServerEvents];

/** Base event envelope */
export interface RealtimeEvent<T = unknown> {
  v: typeof REALTIME_PROTOCOL_VERSION;
  type: string;
  payload: T;
  id?: string; // client-generated idempotency key
  timestamp: string;
}
