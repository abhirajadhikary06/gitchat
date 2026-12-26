import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientEvents, ServerEvents } from '@gitchat/shared';
import { api } from '@/services/api';
import { getSocket } from '@/services/socket';
import { CallManager } from './callManager';
import type { ActiveCall, CallManagerCallbacks, IncomingCall } from './callManager';

vi.mock('@/services/socket', () => ({ getSocket: vi.fn() }));
vi.mock('@/services/api', () => ({
  api: {
    getIceServers: vi.fn(),
    initiateCall: vi.fn(),
    acceptCall: vi.fn(),
    rejectCall: vi.fn(),
    endCall: vi.fn(),
  },
}));
vi.mock('@/utils/callSounds', () => ({
  callSounds: {
    startRingback: vi.fn(),
    startRingtone: vi.fn(),
    stop: vi.fn(),
  },
}));

type Listener = (event: unknown) => void;

class FakeSocket {
  readonly emitted: Array<{ event: string; payload: any }> = [];
  private readonly listeners = new Map<string, Set<Listener>>();

  on(event: string, listener: Listener) {
    const listeners = this.listeners.get(event) ?? new Set<Listener>();
    listeners.add(listener);
    this.listeners.set(event, listeners);
    return this;
  }

  off(event: string, listener: Listener) {
    this.listeners.get(event)?.delete(listener);
    return this;
  }

  emit(event: string, payload: unknown) {
    this.emitted.push({ event, payload });
    return true;
  }

  receive(event: string, payload: unknown) {
    const envelope = { v: '1', type: event, payload, timestamp: new Date().toISOString() };
    this.listeners.get(event)?.forEach((listener) => listener(envelope));
  }

  signals(type?: string) {
    return this.emitted.filter(
      (entry) =>
        entry.event === ClientEvents.CALL_SIGNAL && (!type || entry.payload.signal?.type === type),
    );
  }
}

class FakeTrack {
  readyState = 'live';
  readonly stop = vi.fn(() => {
    this.readyState = 'ended';
  });

  constructor(readonly id: string) {}
}

class FakeStream {
  private readonly tracks: FakeTrack[];

  constructor(...tracks: FakeTrack[]) {
    this.tracks = tracks;
  }

  getTracks() {
    return this.tracks;
  }

  addTrack(track: FakeTrack) {
    this.tracks.push(track);
  }
}

class FakeRTCPeerConnection {
  static instances: FakeRTCPeerConnection[] = [];

  localDescription: RTCSessionDescriptionInit | null = null;
  remoteDescription: RTCSessionDescriptionInit | null = null;
  connectionState = 'new';
  onicecandidate: any = null;
  ontrack: any = null;
  onconnectionstatechange: any = null;

  readonly addTrack = vi.fn();
  readonly close = vi.fn(() => {
    this.connectionState = 'closed';
  });
  readonly createOffer = vi.fn(async () => ({ type: 'offer' as const, sdp: 'offer-sdp' }));
  readonly createAnswer = vi.fn(async () => ({ type: 'answer' as const, sdp: 'answer-sdp' }));
  readonly setLocalDescription = vi.fn(async (description: RTCSessionDescriptionInit) => {
    this.localDescription = description;
    this.onicecandidate?.({
      candidate: {
        toJSON: () => ({ candidate: 'candidate:local', sdpMid: '0' }),
      },
    });
  });
  readonly setRemoteDescription = vi.fn(async (description: RTCSessionDescriptionInit) => {
    this.remoteDescription = description;
  });
  readonly addIceCandidate = vi.fn(async (_candidate: RTCIceCandidateInit) => {});

  constructor(readonly configuration?: RTCConfiguration) {
    FakeRTCPeerConnection.instances.push(this);
  }
}

const conversation = {
  id: 'conv-1',
  members: [{ userId: 'caller' }, { userId: 'receiver' }],
};

let socket: FakeSocket;
let localMediaStream: FakeStream;
let remoteMediaStream: FakeStream;
let localTrack: FakeTrack;
let remoteTrack: FakeTrack;
let getUserMedia: ReturnType<typeof vi.fn>;
let incomingCall: IncomingCall | null;
let activeCall: ActiveCall | null;
let currentLocalStream: MediaStream | null;
let currentRemoteStream: MediaStream | null;
let currentError: string | null;
let callbacks: CallManagerCallbacks;

async function flushSignals() {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
}

describe('CallManager WebRTC signaling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    FakeRTCPeerConnection.instances = [];
    socket = new FakeSocket();
    vi.mocked(getSocket).mockReturnValue(socket as any);

    localTrack = new FakeTrack('local-audio');
    remoteTrack = new FakeTrack('remote-audio');
    localMediaStream = new FakeStream(localTrack);
    remoteMediaStream = new FakeStream(remoteTrack);
    getUserMedia = vi.fn().mockResolvedValue(localMediaStream);

    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    vi.stubGlobal('RTCPeerConnection', FakeRTCPeerConnection);
    vi.stubGlobal('MediaStream', FakeStream);

    vi.mocked(api.getIceServers).mockResolvedValue({
      iceServers: [{ urls: 'stun:test' }],
    });
    vi.mocked(api.initiateCall).mockResolvedValue({ id: 'call-1' });
    vi.mocked(api.acceptCall).mockResolvedValue({ id: 'call-1' });
    vi.mocked(api.rejectCall).mockResolvedValue({ success: true });
    vi.mocked(api.endCall).mockResolvedValue({ success: true });

    incomingCall = null;
    activeCall = null;
    currentLocalStream = null;
    currentRemoteStream = null;
    currentError = null;
    callbacks = {
      onIncomingCall: (call) => {
        incomingCall = call;
      },
      onActiveCall: (call) => {
        activeCall = call;
      },
      onLocalStream: (stream) => {
        currentLocalStream = stream;
      },
      onRemoteStream: (stream) => {
        currentRemoteStream = stream;
      },
      onError: (message) => {
        currentError = message;
      },
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('creates an SDP offer and sends buffered ICE candidates', async () => {
    const manager = new CallManager('caller', callbacks);
    await manager.startCall(conversation, false);

    expect(FakeRTCPeerConnection.instances).toHaveLength(1);
    const peerConnection = FakeRTCPeerConnection.instances[0]!;
    expect(peerConnection.addTrack).toHaveBeenCalledWith(localTrack, localMediaStream);
    expect(currentLocalStream).toBe(localMediaStream);
    expect(currentError).toBeNull();

    const offer = socket.signals('offer')[0];
    expect(offer?.payload).toMatchObject({
      targetUserId: 'receiver',
      signal: {
        callId: 'call-1',
        conversationId: 'conv-1',
        type: 'offer',
        sdp: { type: 'offer', sdp: 'offer-sdp' },
      },
    });
    expect(socket.signals('ice-candidate')).toHaveLength(1);

    manager.destroy();
    expect(peerConnection.close).toHaveBeenCalled();
    expect(localTrack.stop).toHaveBeenCalled();
  });

  it('answers an offer and drains candidates received before it', async () => {
    const manager = new CallManager('receiver', callbacks);
    const candidate = { candidate: 'candidate:remote', sdpMid: '0' };
    const offer = { type: 'offer' as const, sdp: 'offer-sdp' };

    socket.receive(ServerEvents.CALL_SIGNAL, {
      fromUserId: 'caller',
      signal: {
        callId: 'call-1',
        conversationId: 'conv-1',
        video: true,
        type: 'ice-candidate',
        candidate,
      },
    });
    socket.receive(ServerEvents.CALL_SIGNAL, {
      fromUserId: 'caller',
      signal: {
        callId: 'call-1',
        conversationId: 'conv-1',
        video: true,
        type: 'offer',
        sdp: offer,
      },
    });
    await flushSignals();

    expect(incomingCall).toMatchObject({ callId: 'call-1', fromUserId: 'caller' });
    const call = incomingCall;
    if (!call) throw new Error('Expected an incoming call');
    await manager.acceptCall(call);

    const peerConnection = FakeRTCPeerConnection.instances[0]!;
    expect(peerConnection.remoteDescription).toEqual(offer);
    expect(peerConnection.addIceCandidate).toHaveBeenCalledWith(candidate);

    const answer = socket.signals('answer')[0];
    expect(answer?.payload).toMatchObject({
      targetUserId: 'caller',
      signal: {
        callId: 'call-1',
        type: 'answer',
        sdp: { type: 'answer', sdp: 'answer-sdp' },
      },
    });
    expect(activeCall?.id).toBe('call-1');
    expect(incomingCall).toBeNull();

    peerConnection.ontrack({
      streams: [remoteMediaStream],
      track: remoteTrack,
    });
    expect(currentRemoteStream).toBe(remoteMediaStream);
    manager.destroy();
  });

  it('applies the answer and buffers remote candidates on the caller', async () => {
    const manager = new CallManager('caller', callbacks);
    await manager.startCall(conversation, false);
    const peerConnection = FakeRTCPeerConnection.instances[0]!;
    const candidate = { candidate: 'candidate:answerer', sdpMid: '0' };
    const answer = { type: 'answer' as const, sdp: 'answer-sdp' };

    socket.receive(ServerEvents.CALL_SIGNAL, {
      fromUserId: 'receiver',
      signal: {
        callId: 'call-1',
        conversationId: 'conv-1',
        type: 'ice-candidate',
        candidate,
      },
    });
    socket.receive(ServerEvents.CALL_SIGNAL, {
      fromUserId: 'receiver',
      signal: {
        callId: 'call-1',
        conversationId: 'conv-1',
        type: 'answer',
        sdp: answer,
      },
    });
    await flushSignals();

    expect(peerConnection.remoteDescription).toEqual(answer);
    expect(peerConnection.addIceCandidate).toHaveBeenCalledWith(candidate);
    manager.destroy();
  });

  it('stops media and closes the peer connection when the call ends', async () => {
    const manager = new CallManager('caller', callbacks);
    await manager.startCall(conversation, true);
    const peerConnection = FakeRTCPeerConnection.instances[0]!;
    peerConnection.ontrack({ streams: [remoteMediaStream], track: remoteTrack });

    manager.endCall();

    expect(peerConnection.close).toHaveBeenCalled();
    expect(localTrack.stop).toHaveBeenCalled();
    expect(remoteTrack.stop).toHaveBeenCalled();
    expect(activeCall).toBeNull();
    expect(api.endCall).toHaveBeenCalledWith('call-1');
    expect(socket.emitted.some((entry) => entry.event === ClientEvents.CALL_END)).toBe(true);
    manager.destroy();
  });

  it('ignores a second start while media permission is pending', async () => {
    let resolveMedia!: (stream: FakeStream) => void;
    getUserMedia.mockReturnValue(
      new Promise<FakeStream>((resolve) => {
        resolveMedia = resolve;
      }),
    );
    const manager = new CallManager('caller', callbacks);

    const firstStart = manager.startCall(conversation, false);
    const secondStart = manager.startCall(conversation, false);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    resolveMedia(localMediaStream);
    await Promise.all([firstStart, secondStart]);

    expect(api.initiateCall).toHaveBeenCalledTimes(1);
    expect(FakeRTCPeerConnection.instances).toHaveLength(1);
    manager.destroy();
  });

  it('does not revive state when destroyed during media setup', async () => {
    let resolveMedia!: (stream: FakeStream) => void;
    getUserMedia.mockReturnValue(
      new Promise<FakeStream>((resolve) => {
        resolveMedia = resolve;
      }),
    );
    const manager = new CallManager('caller', callbacks);
    const starting = manager.startCall(conversation, false);

    manager.destroy();
    resolveMedia(localMediaStream);
    await starting;

    expect(activeCall).toBeNull();
    expect(incomingCall).toBeNull();
    expect(currentLocalStream).toBeNull();
    expect(localTrack.stop).toHaveBeenCalled();
    expect(api.initiateCall).not.toHaveBeenCalled();
    expect(FakeRTCPeerConnection.instances).toHaveLength(0);
  });

  it('recognizes a flat legacy answer from its SDP type', async () => {
    const manager = new CallManager('caller', callbacks);
    await manager.startCall(conversation, false);
    const peerConnection = FakeRTCPeerConnection.instances[0]!;
    const answer = { type: 'answer' as const, sdp: 'answer-sdp' };

    socket.receive(ServerEvents.CALL_SIGNAL, {
      fromUserId: 'receiver',
      callId: 'call-1',
      conversationId: 'conv-1',
      sdp: answer,
    });
    await flushSignals();

    expect(peerConnection.remoteDescription).toEqual(answer);
    manager.destroy();
  });

  it('keeps a failed ICE candidate queued for a later retry', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const manager = new CallManager('caller', callbacks);
    await manager.startCall(conversation, false);
    const peerConnection = FakeRTCPeerConnection.instances[0]!;
    const firstCandidate = { candidate: 'candidate:first', sdpMid: '0' };
    const secondCandidate = { candidate: 'candidate:second', sdpMid: '0' };
    peerConnection.addIceCandidate.mockRejectedValueOnce(new Error('bad candidate'));

    socket.receive(ServerEvents.CALL_SIGNAL, {
      fromUserId: 'receiver',
      signal: {
        callId: 'call-1',
        conversationId: 'conv-1',
        type: 'ice-candidate',
        candidate: firstCandidate,
      },
    });
    socket.receive(ServerEvents.CALL_SIGNAL, {
      fromUserId: 'receiver',
      signal: {
        callId: 'call-1',
        conversationId: 'conv-1',
        type: 'answer',
        sdp: { type: 'answer', sdp: 'answer-sdp' },
      },
    });
    await flushSignals();
    await vi.waitFor(() => expect(currentError).toBe('bad candidate'));

    socket.receive(ServerEvents.CALL_SIGNAL, {
      fromUserId: 'receiver',
      signal: {
        callId: 'call-1',
        conversationId: 'conv-1',
        type: 'ice-candidate',
        candidate: secondCandidate,
      },
    });
    await flushSignals();
    await vi.waitFor(() => expect(peerConnection.addIceCandidate).toHaveBeenCalledTimes(3));

    expect(peerConnection.addIceCandidate).toHaveBeenNthCalledWith(1, firstCandidate);
    expect(peerConnection.addIceCandidate).toHaveBeenNthCalledWith(2, firstCandidate);
    expect(peerConnection.addIceCandidate).toHaveBeenNthCalledWith(3, secondCandidate);
    manager.destroy();
    consoleError.mockRestore();
  });

  it('accepts a flat string SDP answer', async () => {
    const manager = new CallManager('caller', callbacks);
    await manager.startCall(conversation, false);
    const peerConnection = FakeRTCPeerConnection.instances[0]!;

    socket.receive(ServerEvents.CALL_SIGNAL, {
      fromUserId: 'receiver',
      callId: 'call-1',
      conversationId: 'conv-1',
      type: 'answer',
      sdp: 'answer-sdp',
    });
    await flushSignals();

    expect(peerConnection.remoteDescription).toEqual({ type: 'answer', sdp: 'answer-sdp' });
    manager.destroy();
  });

  it('does not flush pre-offer candidates from a different sender', async () => {
    const manager = new CallManager('receiver', callbacks);
    socket.receive(ServerEvents.CALL_SIGNAL, {
      fromUserId: 'attacker',
      signal: {
        callId: 'call-1',
        conversationId: 'conv-1',
        type: 'ice-candidate',
        candidate: { candidate: 'candidate:attacker' },
      },
    });
    socket.receive(ServerEvents.CALL_SIGNAL, {
      fromUserId: 'caller',
      signal: {
        callId: 'call-1',
        conversationId: 'conv-1',
        type: 'offer',
        sdp: { type: 'offer', sdp: 'offer-sdp' },
      },
    });
    await flushSignals();
    const call = incomingCall;
    if (!call) throw new Error('Expected an incoming call');
    await manager.acceptCall(call);

    expect(FakeRTCPeerConnection.instances[0]!.addIceCandidate).not.toHaveBeenCalled();
    manager.destroy();
  });

  it('ignores a late ring event after the call has ended', async () => {
    const manager = new CallManager('caller', callbacks);
    await manager.startCall(conversation, false);
    manager.endCall();

    socket.receive(ServerEvents.CALL_INCOMING, {
      callId: 'call-1',
      conversationId: 'conv-1',
      fromUserId: 'receiver',
      video: false,
    });
    await flushSignals();

    expect(incomingCall).toBeNull();
    manager.destroy();
  });

  it('cancels outgoing setup when an incoming call arrives', async () => {
    let resolveInitiate!: (call: { id: string }) => void;
    vi.mocked(api.initiateCall).mockReturnValue(
      new Promise<{ id: string }>((resolve) => {
        resolveInitiate = resolve;
      }),
    );
    const manager = new CallManager('caller', callbacks);
    const starting = manager.startCall(conversation, false);
    await flushSignals();
    expect(api.initiateCall).toHaveBeenCalledTimes(1);

    socket.receive(ServerEvents.CALL_INCOMING, {
      callId: 'incoming-1',
      conversationId: 'conv-1',
      fromUserId: 'receiver',
      video: false,
    });
    expect(incomingCall).toMatchObject({ callId: 'incoming-1' });
    expect(activeCall).toBeNull();

    resolveInitiate({ id: 'call-1' });
    await starting;
    expect(activeCall).toBeNull();
    expect(incomingCall).toMatchObject({ callId: 'incoming-1' });
    expect(api.endCall).toHaveBeenCalledWith('call-1');
    manager.destroy();
  });
});
