import { ClientEvents, ServerEvents } from '@gitchat/shared';
import { api } from '@/services/api';
import { getSocket } from '@/services/socket';
import { callSounds } from '@/utils/callSounds';

export interface CallConversation {
  id: string;
  members: Array<{ userId: string }>;
}

export interface IncomingCall {
  callId: string;
  conversationId: string;
  fromUserId: string;
  video: boolean;
}

export interface ActiveCall {
  id: string;
  conversationId: string;
  remoteUserId: string;
  video: boolean;
  startedAt: number;
}

export interface CallManagerCallbacks {
  onIncomingCall: (call: IncomingCall | null) => void;
  onActiveCall: (call: ActiveCall | null) => void;
  onLocalStream: (stream: MediaStream | null) => void;
  onRemoteStream: (stream: MediaStream | null) => void;
  onError: (message: string | null) => void;
}

interface PendingCandidate {
  candidate: RTCIceCandidateInit;
  fromUserId: string;
  attempts: number;
}

interface PendingSignals {
  offer?: RTCSessionDescriptionInit;
  candidates: PendingCandidate[];
}

interface OfferWaiter {
  resolve: (offer: RTCSessionDescriptionInit) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}

type SignalDescription = {
  type: 'offer' | 'answer' | 'ice-candidate' | 'candidate';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function eventPayload(event: unknown): Record<string, unknown> | null {
  const envelope = asRecord(event);
  if (!envelope) return null;
  return asRecord(envelope.payload) ?? envelope;
}

function readDescription(
  value: unknown,
  fallbackType?: unknown,
): RTCSessionDescriptionInit | undefined {
  if (typeof value === 'string' && typeof fallbackType === 'string') {
    return { type: fallbackType as RTCSessionDescriptionInit['type'], sdp: value };
  }

  const description = asRecord(value);
  if (!description) return undefined;
  const type = description.type ?? fallbackType;
  if (typeof type !== 'string' || typeof description.sdp !== 'string') return undefined;

  return {
    type: type as RTCSessionDescriptionInit['type'],
    sdp: description.sdp,
  };
}

function readCandidate(value: unknown): RTCIceCandidateInit | undefined {
  const candidate = asRecord(value);
  return candidate ? (candidate as RTCIceCandidateInit) : undefined;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The call could not be established.';
}

/**
 * Owns the browser peer connection for the current one-to-one call.
 *
 * Signaling is deliberately kept here rather than in the two call buttons:
 * both sides need the same offer/answer and ICE handling, including candidates
 * that arrive before their remote description is available.
 */
export class CallManager {
  private readonly userId: string;
  private readonly callbacks: CallManagerCallbacks;
  private readonly socket: ReturnType<typeof getSocket>;

  private incomingCall: IncomingCall | null = null;
  private activeCall: ActiveCall | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private peerConnection: RTCPeerConnection | null = null;
  private peerCallId: string | null = null;
  private peerRemoteUserId: string | null = null;

  private readonly pendingSignals = new Map<string, PendingSignals>();
  private readonly terminalCallIds = new Set<string>();
  private readonly offerWaiters = new Map<string, OfferWaiter>();
  private localCandidates: RTCIceCandidateInit[] = [];
  private localCandidatesReady = false;
  private signalQueue: Promise<void> = Promise.resolve();
  private iceFlushQueue: Promise<void> = Promise.resolve();
  private acceptingCallId: string | null = null;
  private startingCall = false;
  private callGeneration = 0;
  private destroyed = false;

  constructor(userId: string, callbacks: CallManagerCallbacks) {
    this.userId = userId;
    this.callbacks = callbacks;
    this.socket = getSocket();

    this.socket.on(ServerEvents.CALL_INCOMING, this.onCallIncoming);
    this.socket.on(ServerEvents.CALL_SIGNAL, this.onCallSignal);
    this.socket.on(ServerEvents.CALL_ACCEPTED, this.onCallAccepted);
    this.socket.on(ServerEvents.CALL_REJECTED, this.onCallRejected);
    this.socket.on(ServerEvents.CALL_ENDED, this.onCallEnded);
  }

  async startCall(conversation: CallConversation, video: boolean): Promise<void> {
    if (this.destroyed || this.hasCall()) return;

    const generation = ++this.callGeneration;
    this.startingCall = true;
    this.callbacks.onError(null);
    let targetUserId: string;
    try {
      targetUserId = this.getTargetUserId(conversation);
    } catch (error) {
      this.startingCall = false;
      this.reportError(error);
      return;
    }

    let callId: string | null = null;
    let ringing = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video,
      });
      if (!this.isOperationCurrent(generation)) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.setLocalStream(stream);

      const call = (await api.initiateCall(conversation.id)) as { id: string };
      callId = call.id;
      if (!this.isOperationCurrent(generation)) {
        stream.getTracks().forEach((track) => track.stop());
        this.terminalCallIds.add(call.id);
        void api.endCall(call.id).catch(() => {});
        return;
      }
      if (this.incomingCall) {
        this.closeMedia();
        this.terminalCallIds.add(call.id);
        void api.endCall(call.id).catch(() => {});
        return;
      }

      const activeCall: ActiveCall = {
        id: call.id,
        conversationId: conversation.id,
        remoteUserId: targetUserId,
        video,
        startedAt: Date.now(),
      };
      this.setActiveCall(activeCall);

      const peerConnection = await this.createPeerConnection(
        activeCall,
        targetUserId,
        stream,
        generation,
      );
      const offer = await peerConnection.createOffer();
      if (!this.isOperationCurrent(generation) || this.peerConnection !== peerConnection) return;
      await peerConnection.setLocalDescription(offer);
      if (!this.isOperationCurrent(generation) || this.peerConnection !== peerConnection) return;

      // This notification starts the ringing UI. The actual SDP offer is a
      // separate targeted signal so it is not mistaken for the ring request.
      this.socket.emit(ClientEvents.CALL_SIGNAL, {
        conversationId: conversation.id,
        callId: call.id,
        type: 'offer',
        video,
      });
      ringing = true;
      this.sendSignal(
        activeCall,
        targetUserId,
        {
          type: 'offer',
          sdp: this.description(peerConnection.localDescription ?? offer),
        },
        generation,
      );
      this.flushLocalCandidates(activeCall, targetUserId, generation);
      if (this.isOperationCurrent(generation)) callSounds.startRingback();
    } catch (error) {
      // A newer call owns the manager after a generation change. Do not let
      // this operation's cleanup stop or clear that newer call's resources.
      if (this.callGeneration === generation) {
        this.closeMedia();
        if (callId && this.activeCall?.id === callId) this.setActiveCall(null);
        if (callId) {
          this.pendingSignals.delete(callId);
          this.terminalCallIds.add(callId);
        }
        callSounds.stop();

        if (callId) {
          void api.endCall(callId).catch(() => {});
          if (ringing) {
            this.socket.emit(ClientEvents.CALL_END, {
              callId,
              conversationId: conversation.id,
              durationSeconds: 0,
              callType: video ? 'video' : 'voice',
            });
          }
        }
        if (!this.destroyed) this.reportError(error);
      }
    } finally {
      if (this.callGeneration === generation) this.startingCall = false;
    }
  }

  async acceptCall(call: IncomingCall): Promise<void> {
    if (this.startingCall) {
      this.callbacks.onError('An outgoing call is still starting. Try accepting again shortly.');
      return;
    }
    if (
      this.destroyed ||
      this.activeCall ||
      this.acceptingCallId ||
      this.incomingCall?.callId !== call.callId
    ) {
      return;
    }

    const generation = this.callGeneration;
    this.acceptingCallId = call.callId;
    this.callbacks.onError(null);
    let accepted = false;
    let mediaStream: MediaStream | null = null;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: call.video,
      });
      mediaStream = stream;
      if (!this.isOperationCurrent(generation) || this.incomingCall?.callId !== call.callId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.setLocalStream(stream);

      const offer = await this.waitForOffer(call.callId);
      if (!this.isOperationCurrent(generation) || this.incomingCall?.callId !== call.callId) {
        throw new Error('The call was closed.');
      }
      const activeCall: ActiveCall = {
        id: call.callId,
        conversationId: call.conversationId,
        remoteUserId: call.fromUserId,
        video: call.video,
        startedAt: Date.now(),
      };
      const peerConnection = await this.createPeerConnection(
        activeCall,
        call.fromUserId,
        stream,
        generation,
      );
      await peerConnection.setRemoteDescription(offer);
      if (!this.isOperationCurrent(generation) || this.peerConnection !== peerConnection) {
        throw new Error('The call was closed.');
      }
      await this.flushRemoteCandidates(call.callId, peerConnection, generation, call.fromUserId);
      if (!this.isOperationCurrent(generation) || this.incomingCall?.callId !== call.callId) {
        throw new Error('The call was closed.');
      }

      await api.acceptCall(call.callId);
      accepted = true;
      if (!this.isOperationCurrent(generation) || this.incomingCall?.callId !== call.callId) {
        throw new Error('The call was closed.');
      }

      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);
      if (
        !this.isOperationCurrent(generation) ||
        this.peerConnection !== peerConnection ||
        this.incomingCall?.callId !== call.callId
      ) {
        throw new Error('The call was closed.');
      }
      this.sendSignal(
        activeCall,
        call.fromUserId,
        {
          type: 'answer',
          sdp: this.description(peerConnection.localDescription ?? answer),
        },
        generation,
      );
      this.flushLocalCandidates(activeCall, call.fromUserId, generation);

      this.socket.emit(ClientEvents.CALL_ACCEPT, {
        callId: call.callId,
        conversationId: call.conversationId,
      });
      this.setActiveCall(activeCall);
      this.setIncomingCall(null);
      callSounds.stop();
    } catch (error) {
      const isCurrent = this.callGeneration === generation;
      const shouldReportError = isCurrent && this.incomingCall?.callId === call.callId;
      if (!isCurrent) mediaStream?.getTracks().forEach((track) => track.stop());

      if (accepted) {
        this.terminalCallIds.add(call.callId);
        // The REST accept succeeded, so do not leave the caller ringing if
        // answer creation or another part of the WebRTC setup failed.
        void api.endCall(call.callId).catch(() => {});
        this.socket.emit(ClientEvents.CALL_END, {
          callId: call.callId,
          conversationId: call.conversationId,
          durationSeconds: 0,
          callType: call.video ? 'video' : 'voice',
        });
      }
      if (isCurrent) {
        if (accepted) {
          this.callGeneration += 1;
          this.acceptingCallId = null;
        }
        this.closeMedia();
        if (accepted) {
          this.setIncomingCall(null);
          this.pendingSignals.delete(call.callId);
        }
        if (shouldReportError) this.reportError(error);
      }
    } finally {
      if (this.callGeneration === generation) this.acceptingCallId = null;
    }
  }

  rejectCall(call: IncomingCall): void {
    if (this.incomingCall?.callId !== call.callId) return;

    this.clearCall();
    void api.rejectCall(call.callId).catch(() => {});
    this.socket.emit(ClientEvents.CALL_REJECT, {
      callId: call.callId,
      conversationId: call.conversationId,
    });
  }

  endCall(): void {
    const call = this.activeCall;
    if (!call) return;

    const durationSeconds = Math.round((Date.now() - call.startedAt) / 1000);
    this.clearCall();
    void api.endCall(call.id).catch(() => {});
    this.socket.emit(ClientEvents.CALL_END, {
      callId: call.id,
      conversationId: call.conversationId,
      durationSeconds,
      callType: call.video ? 'video' : 'voice',
    });
  }

  destroy(): void {
    if (this.destroyed) return;
    const activeCall = this.activeCall;
    const incomingCall = this.incomingCall;
    this.destroyed = true;

    this.socket.off(ServerEvents.CALL_INCOMING, this.onCallIncoming);
    this.socket.off(ServerEvents.CALL_SIGNAL, this.onCallSignal);
    this.socket.off(ServerEvents.CALL_ACCEPTED, this.onCallAccepted);
    this.socket.off(ServerEvents.CALL_REJECTED, this.onCallRejected);
    this.socket.off(ServerEvents.CALL_ENDED, this.onCallEnded);

    if (activeCall) {
      void api.endCall(activeCall.id).catch(() => {});
      this.socket.emit(ClientEvents.CALL_END, {
        callId: activeCall.id,
        conversationId: activeCall.conversationId,
        durationSeconds: Math.round((Date.now() - activeCall.startedAt) / 1000),
        callType: activeCall.video ? 'video' : 'voice',
      });
    } else if (incomingCall) {
      void api.rejectCall(incomingCall.callId).catch(() => {});
      this.socket.emit(ClientEvents.CALL_REJECT, {
        callId: incomingCall.callId,
        conversationId: incomingCall.conversationId,
      });
    }
    this.clearCall();
  }

  private hasCall(): boolean {
    return Boolean(
      this.activeCall || this.incomingCall || this.acceptingCallId || this.startingCall,
    );
  }

  private isOperationCurrent(generation: number): boolean {
    return !this.destroyed && this.callGeneration === generation;
  }

  private cancelOutgoingForIncoming(): void {
    if (!this.startingCall) return;
    const outgoingCall = this.activeCall;
    if (outgoingCall) {
      this.terminalCallIds.add(outgoingCall.id);
      this.pendingSignals.delete(outgoingCall.id);
      void api.endCall(outgoingCall.id).catch(() => {});
      this.socket.emit(ClientEvents.CALL_END, {
        callId: outgoingCall.id,
        conversationId: outgoingCall.conversationId,
        durationSeconds: 0,
        callType: outgoingCall.video ? 'video' : 'voice',
      });
    }

    this.callGeneration += 1;
    this.startingCall = false;
    this.acceptingCallId = null;
    this.closeMedia();
    this.setActiveCall(null);
    callSounds.stop();
  }

  private getTargetUserId(conversation: CallConversation): string {
    const otherMembers = (conversation.members ?? []).filter(
      (member) => member.userId !== this.userId,
    );
    if (otherMembers.length !== 1) {
      throw new Error('WebRTC calls currently support one-to-one conversations only.');
    }
    return otherMembers[0]!.userId;
  }

  private async getIceServers(): Promise<RTCIceServer[]> {
    try {
      const config = await api.getIceServers();
      if (Array.isArray(config.iceServers) && config.iceServers.length > 0) {
        return config.iceServers as RTCIceServer[];
      }
    } catch {
      // A public STUN server still allows host/srflx candidates when the
      // optional TURN configuration endpoint is unavailable.
    }
    return [{ urls: 'stun:stun.l.google.com:19302' }];
  }

  private async createPeerConnection(
    call: ActiveCall,
    remoteUserId: string,
    stream: MediaStream,
    generation: number,
  ): Promise<RTCPeerConnection> {
    const iceServers = await this.getIceServers();
    if (
      !this.isOperationCurrent(generation) ||
      (this.activeCall?.id !== call.id && this.incomingCall?.callId !== call.id)
    ) {
      throw new Error('The call was closed.');
    }

    this.peerConnection?.close();
    const peerConnection = new RTCPeerConnection({ iceServers });
    this.peerConnection = peerConnection;
    this.peerCallId = call.id;
    this.peerRemoteUserId = remoteUserId;
    this.localCandidates = [];
    this.localCandidatesReady = false;

    stream.getTracks().forEach((track) => peerConnection.addTrack(track, stream));

    peerConnection.onicecandidate = (event) => {
      if (
        !event.candidate ||
        this.peerConnection !== peerConnection ||
        !this.isOperationCurrent(generation)
      ) {
        return;
      }
      const candidate = event.candidate.toJSON();
      if (!this.localCandidatesReady) {
        this.localCandidates.push(candidate);
      } else {
        this.sendSignal(
          call,
          remoteUserId,
          {
            type: 'ice-candidate',
            candidate,
          },
          generation,
        );
      }
    };

    peerConnection.ontrack = (event) => {
      if (this.peerConnection !== peerConnection || !this.isOperationCurrent(generation)) return;
      const streamFromEvent = event.streams[0];
      if (streamFromEvent) {
        this.setRemoteStream(streamFromEvent);
        return;
      }

      const remoteStream = this.remoteStream ?? new MediaStream();
      if (!remoteStream.getTracks().some((track) => track.id === event.track.id)) {
        remoteStream.addTrack(event.track);
      }
      this.setRemoteStream(remoteStream);
    };

    peerConnection.onconnectionstatechange = () => {
      if (
        this.peerConnection === peerConnection &&
        this.isOperationCurrent(generation) &&
        peerConnection.connectionState === 'failed'
      ) {
        this.callbacks.onError('The peer connection failed. End the call and try again.');
        if (this.activeCall) {
          this.endCall();
        } else if (this.incomingCall) {
          this.rejectCall(this.incomingCall);
        }
      }
    };

    return peerConnection;
  }

  private description(description: RTCSessionDescription | RTCSessionDescriptionInit) {
    return { type: description.type, sdp: description.sdp };
  }

  private sendSignal(
    call: ActiveCall | IncomingCall,
    targetUserId: string,
    signal: SignalDescription,
    generation: number,
  ): void {
    if (!this.isOperationCurrent(generation)) return;
    const callId = 'id' in call ? call.id : call.callId;
    this.socket.emit(ClientEvents.CALL_SIGNAL, {
      targetUserId,
      signal: {
        ...signal,
        callId,
        conversationId: call.conversationId,
        video: call.video,
      },
    });
  }

  private flushLocalCandidates(
    call: ActiveCall | IncomingCall,
    targetUserId: string,
    generation: number,
  ): void {
    if (!this.isOperationCurrent(generation)) return;
    this.localCandidatesReady = true;
    const candidates = this.localCandidates;
    this.localCandidates = [];
    candidates.forEach((candidate) => {
      this.sendSignal(call, targetUserId, { type: 'ice-candidate', candidate }, generation);
    });
  }

  private getPendingSignals(callId: string): PendingSignals {
    let pending = this.pendingSignals.get(callId);
    if (!pending) {
      pending = { candidates: [] };
      this.pendingSignals.set(callId, pending);
    }
    return pending;
  }

  private waitForOffer(callId: string): Promise<RTCSessionDescriptionInit> {
    const existing = this.pendingSignals.get(callId)?.offer;
    if (existing) return Promise.resolve(existing);

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.offerWaiters.delete(callId);
        reject(new Error('Timed out waiting for the call offer.'));
      }, 5000);
      this.offerWaiters.set(callId, { resolve, reject, timeout });
    });
  }

  private resolveOffer(callId: string, offer: RTCSessionDescriptionInit): void {
    const waiter = this.offerWaiters.get(callId);
    if (!waiter) return;
    clearTimeout(waiter.timeout);
    this.offerWaiters.delete(callId);
    waiter.resolve(offer);
  }

  private rejectOfferWaiters(error: Error): void {
    this.offerWaiters.forEach((waiter) => {
      clearTimeout(waiter.timeout);
      waiter.reject(error);
    });
    this.offerWaiters.clear();
  }

  private flushRemoteCandidates(
    callId: string,
    peerConnection: RTCPeerConnection,
    generation: number,
    remoteUserId: string,
  ): Promise<void> {
    const flush = this.iceFlushQueue.then(() =>
      this.drainRemoteCandidates(callId, peerConnection, generation, remoteUserId),
    );
    // Keep the queue usable after an error while returning the original
    // rejection to the operation that requested this flush.
    this.iceFlushQueue = flush.catch(() => {});
    return flush;
  }

  private async drainRemoteCandidates(
    callId: string,
    peerConnection: RTCPeerConnection,
    generation: number,
    remoteUserId: string,
  ): Promise<void> {
    const pending = this.pendingSignals.get(callId);
    if (
      !pending ||
      !peerConnection.remoteDescription ||
      !this.isOperationCurrent(generation) ||
      this.peerConnection !== peerConnection
    ) {
      return;
    }

    // Candidates received before the offer do not carry a peer connection yet,
    // so use their sender to prevent a different sender's candidates leaking in.
    pending.candidates = pending.candidates.filter((entry) => entry.fromUserId === remoteUserId);
    while (pending.candidates.length > 0) {
      if (
        !this.isOperationCurrent(generation) ||
        this.peerConnection !== peerConnection ||
        !peerConnection.remoteDescription
      ) {
        return;
      }
      const entry = pending.candidates[0]!;
      try {
        await peerConnection.addIceCandidate(entry.candidate);
      } catch (error) {
        entry.attempts += 1;
        if (entry.attempts < 2) throw error;

        // A permanently invalid candidate must not block every later valid
        // candidate. Quarantine it after the bounded retry and continue.
        const index = pending.candidates.indexOf(entry);
        if (index >= 0) pending.candidates.splice(index, 1);
        console.warn('Discarding invalid ICE candidate', error);
        continue;
      }
      if (!this.isOperationCurrent(generation) || this.peerConnection !== peerConnection) return;
      const index = pending.candidates.indexOf(entry);
      if (index >= 0) pending.candidates.splice(index, 1);
    }
  }

  private readonly onCallIncoming = (event: unknown): void => {
    if (this.destroyed) return;
    const payload = eventPayload(event);
    const callId = typeof payload?.callId === 'string' ? payload.callId : null;
    const fromUserId = typeof payload?.fromUserId === 'string' ? payload.fromUserId : null;
    const conversationId =
      typeof payload?.conversationId === 'string' ? payload.conversationId : null;
    if (!callId || !fromUserId || !conversationId || fromUserId === this.userId) return;
    if (this.terminalCallIds.has(callId)) return;
    if (this.startingCall) this.cancelOutgoingForIncoming();
    if (this.activeCall || (this.incomingCall && this.incomingCall.callId !== callId)) return;

    const isNewCall = this.incomingCall?.callId !== callId;
    this.setIncomingCall({
      callId,
      conversationId,
      fromUserId,
      video: payload?.video === true,
    });
    if (isNewCall) callSounds.startRingtone();
  };

  private readonly onCallSignal = (event: unknown): void => {
    // Socket.IO can deliver candidates while an offer/answer is still being
    // applied. Serialize processing so remoteDescription is always current.
    this.signalQueue = this.signalQueue
      .then(() => this.processSignal(event))
      .catch((error: unknown) => {
        if (!this.destroyed) this.reportError(error);
      });
  };

  private async processSignal(event: unknown): Promise<void> {
    let generation = this.callGeneration;
    if (!this.isOperationCurrent(generation)) return;
    const payload = eventPayload(event);
    if (!payload) return;
    const signal = asRecord(payload.signal) ?? payload;
    const callId =
      typeof signal.callId === 'string'
        ? signal.callId
        : typeof payload.callId === 'string'
          ? payload.callId
          : null;
    const fromUserId =
      typeof payload.fromUserId === 'string'
        ? payload.fromUserId
        : typeof signal.fromUserId === 'string'
          ? signal.fromUserId
          : null;
    if (!callId || !fromUserId || fromUserId === this.userId) return;
    if (this.terminalCallIds.has(callId)) return;

    const signalType =
      typeof signal.type === 'string'
        ? signal.type
        : typeof payload.type === 'string'
          ? payload.type
          : undefined;
    const description =
      readDescription(signal.sdp, signalType) ?? readDescription(signal, signalType);
    const candidate = readCandidate(signal.candidate);
    const type =
      description?.type === 'offer' || description?.type === 'answer'
        ? description.type
        : typeof signal.type === 'string'
          ? signal.type
          : candidate
            ? 'ice-candidate'
            : null;

    if (type === 'offer' && description && this.startingCall) {
      this.cancelOutgoingForIncoming();
      generation = this.callGeneration;
      if (!this.isOperationCurrent(generation)) return;
    }

    if (type === 'offer' && description) {
      const conversationId =
        typeof signal.conversationId === 'string'
          ? signal.conversationId
          : typeof payload.conversationId === 'string'
            ? payload.conversationId
            : this.incomingCall?.conversationId;
      if (!conversationId) return;
      if (
        this.activeCall ||
        (this.incomingCall &&
          (this.incomingCall.callId !== callId || this.incomingCall.fromUserId !== fromUserId))
      ) {
        return;
      }

      const pending = this.getPendingSignals(callId);
      pending.candidates = pending.candidates.filter((entry) => entry.fromUserId === fromUserId);
      pending.offer = description;
      this.resolveOffer(callId, description);

      const isNewCall = this.incomingCall?.callId !== callId;
      this.setIncomingCall({
        callId,
        conversationId,
        fromUserId,
        video:
          typeof signal.video === 'boolean' ? signal.video : (this.incomingCall?.video ?? false),
      });
      if (isNewCall) callSounds.startRingtone();
      return;
    }

    if (type === 'answer' && description) {
      const peerConnection = this.peerConnection;
      if (
        this.activeCall?.id !== callId ||
        !peerConnection ||
        this.peerCallId !== callId ||
        this.peerRemoteUserId !== fromUserId
      ) {
        return;
      }
      await peerConnection.setRemoteDescription(description);
      if (!this.isOperationCurrent(generation) || this.peerConnection !== peerConnection) return;
      await this.flushRemoteCandidates(callId, peerConnection, generation, fromUserId);
      if (this.isOperationCurrent(generation)) callSounds.stop();
      return;
    }

    if ((type === 'ice-candidate' || type === 'candidate') && candidate) {
      if (
        (this.peerCallId === callId && this.peerRemoteUserId !== fromUserId) ||
        (this.incomingCall?.callId === callId && this.incomingCall.fromUserId !== fromUserId) ||
        (this.activeCall?.id === callId && this.activeCall.remoteUserId !== fromUserId)
      ) {
        return;
      }

      const pending = this.getPendingSignals(callId);
      pending.candidates.push({ candidate, fromUserId, attempts: 0 });
      const peerConnection = this.peerConnection;
      if (
        peerConnection &&
        this.peerCallId === callId &&
        this.peerRemoteUserId === fromUserId &&
        peerConnection.remoteDescription
      ) {
        await this.flushRemoteCandidates(callId, peerConnection, generation, fromUserId);
      }
    }
  }

  private readonly onCallAccepted = (event: unknown): void => {
    if (this.destroyed) return;
    const payload = eventPayload(event);
    if (this.activeCall?.id === payload?.callId && payload?.acceptedBy !== this.userId) {
      callSounds.stop();
    }
  };

  private readonly onCallRejected = (event: unknown): void => {
    if (this.destroyed) return;
    const payload = eventPayload(event);
    const callId = typeof payload?.callId === 'string' ? payload.callId : null;
    if (!callId || payload?.rejectedBy === this.userId) return;
    this.terminalCallIds.add(callId);
    if (this.activeCall?.id === callId || this.incomingCall?.callId === callId) {
      this.clearCall();
    }
  };

  private readonly onCallEnded = (event: unknown): void => {
    if (this.destroyed) return;
    const payload = eventPayload(event);
    const callId = typeof payload?.callId === 'string' ? payload.callId : null;
    if (!callId) return;
    this.terminalCallIds.add(callId);
    if (this.activeCall?.id === callId || this.incomingCall?.callId === callId) {
      this.clearCall();
    } else {
      this.pendingSignals.delete(callId);
    }
  };

  private setIncomingCall(call: IncomingCall | null): void {
    this.incomingCall = call;
    if (call) {
      const pending = this.pendingSignals.get(call.callId);
      if (pending) {
        pending.candidates = pending.candidates.filter(
          (entry) => entry.fromUserId === call.fromUserId,
        );
      }
    }
    this.callbacks.onIncomingCall(call);
  }

  private setActiveCall(call: ActiveCall | null): void {
    this.activeCall = call;
    this.callbacks.onActiveCall(call);
  }

  private setLocalStream(stream: MediaStream | null): void {
    this.localStream = stream;
    this.callbacks.onLocalStream(stream);
  }

  private setRemoteStream(stream: MediaStream | null): void {
    if (this.remoteStream && this.remoteStream !== stream) {
      this.remoteStream.getTracks().forEach((track) => track.stop());
    }
    this.remoteStream = stream;
    this.callbacks.onRemoteStream(stream);
  }

  private closeMedia(): void {
    const peerConnection = this.peerConnection;
    this.peerConnection = null;
    this.peerCallId = null;
    this.peerRemoteUserId = null;
    peerConnection?.close();

    this.localStream?.getTracks().forEach((track) => track.stop());
    this.localStream = null;
    this.callbacks.onLocalStream(null);

    this.remoteStream?.getTracks().forEach((track) => track.stop());
    this.remoteStream = null;
    this.callbacks.onRemoteStream(null);

    this.localCandidates = [];
    this.localCandidatesReady = false;
  }

  private clearCall(): void {
    if (this.activeCall) this.terminalCallIds.add(this.activeCall.id);
    if (this.incomingCall) this.terminalCallIds.add(this.incomingCall.callId);
    if (this.peerCallId) this.terminalCallIds.add(this.peerCallId);
    this.callGeneration += 1;
    this.signalQueue = Promise.resolve();
    this.iceFlushQueue = Promise.resolve();
    this.startingCall = false;
    this.acceptingCallId = null;
    this.closeMedia();
    this.pendingSignals.clear();
    this.rejectOfferWaiters(new Error('The call was closed.'));
    this.setActiveCall(null);
    this.setIncomingCall(null);
    callSounds.stop();
  }

  private reportError(error: unknown): void {
    console.error('Call failed:', error);
    this.callbacks.onError(errorMessage(error));
  }
}
