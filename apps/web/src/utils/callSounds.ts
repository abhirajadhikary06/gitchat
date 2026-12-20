/**
 * Zero-dependency Web Audio API call sound generator.
 * - startRingback(): soft dual-tone calling sound on the caller side
 * - startRingtone(): gentle repeating ring on the receiver side
 */
class CallSoundManager {
  private ctx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  private ensureContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return null;
        this.ctx = new Ctx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(freqs: number[], durationMs: number, volume = 0.06) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    gain.connect(ctx.destination);

    freqs.forEach((f) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + durationMs / 1000 + 0.05);
    });
  }

  startRingback() {
    this.stop();
    const beep = () => this.playTone([440, 480], 1100, 0.05);
    beep();
    this.timer = setInterval(beep, 3000);
  }

  startRingtone() {
    this.stop();
    const chime = () => {
      this.playTone([523.25, 659.25], 350, 0.08);
      setTimeout(() => this.playTone([659.25, 783.99], 450, 0.08), 380);
    };
    chime();
    this.timer = setInterval(chime, 2400);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export const callSounds = new CallSoundManager();
