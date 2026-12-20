# WebSocket Protocol

Version: `1`

## Transport

Abstracted behind an application interface. Default implementation: Socket.IO.

Connection requires a valid session cookie (or token for non-browser clients).

## Envelope

```ts
interface RealtimeEvent<T> {
  v: "1";
  type: string;
  payload: T;
  id?: string;       // client idempotency key
  timestamp: string; // ISO-8601
}
```

## Client → Server

| Event            | Description                |
|------------------|----------------------------|
| `message.send`   | Send a new message         |
| `message.edit`   | Edit an existing message   |
| `message.delete` | Soft-delete a message      |
| `message.read`   | Mark messages as read      |
| `typing.start`   | Start typing indicator     |
| `typing.stop`    | Stop typing indicator      |
| `reaction.add`   | Add emoji reaction         |
| `reaction.remove`| Remove emoji reaction      |
| `presence.update`| Explicit presence change   |
| `call.signal`    | WebRTC signalling payload  |

## Server → Client

| Event                  | Description                |
|------------------------|----------------------------|
| `message.created`      | New message persisted      |
| `message.edited`       | Message edited             |
| `message.deleted`      | Message soft-deleted       |
| `message.delivered`    | Delivery receipt           |
| `message.read`         | Read receipt               |
| `typing.start` / stop  | Typing indicators          |
| `presence.update`      | Presence change            |
| `reaction.added` / removed | Reactions             |
| `conversation.created` | New conversation           |
| `conversation.updated` | Conversation metadata      |
| `call.incoming` etc.   | Call lifecycle             |
| `notification`         | In-app notification        |
| `error`                | Protocol / auth error      |

## Rules

1. Persist the message (or other durable event) **before** broadcasting.
2. Authorize every event against the authenticated user and conversation membership.
3. Use client-supplied idempotency keys to prevent duplicate messages on retry.
4. On reconnect, clients request missed messages via the REST history endpoint using the last known cursor.
