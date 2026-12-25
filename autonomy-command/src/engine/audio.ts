import type { SoundId } from "@/types/game";

/** Lightweight Web Audio synthesizer. Everything is generated; there are no audio files. */
class AudioEngine {
  private ctx: AudioContext | null = null;
  muted = false;

  /** Must be called from a user gesture so the browser allows playback. */
  unlock() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctor = window.AudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
      } catch {
        return;
      }
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  private tone(
    type: OscillatorType,
    from: number,
    to: number,
    duration: number,
    gain: number,
    delay = 0,
  ) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + duration);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private noise(duration: number, gain: number, cutoff: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + duration);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start();
  }

  play(id: SoundId) {
    if (this.muted || !this.ctx || this.ctx.state !== "running") return;
    switch (id) {
      case "ping":
        this.tone("sine", 1250, 1150, 0.5, 0.12);
        break;
      case "click":
        this.tone("square", 900, 700, 0.05, 0.05);
        break;
      case "select":
        this.tone("triangle", 520, 780, 0.09, 0.07);
        break;
      case "buzz":
        this.tone("sawtooth", 130, 95, 0.28, 0.1);
        break;
      case "launch":
        this.tone("sawtooth", 240, 1300, 0.38, 0.06);
        this.noise(0.35, 0.05, 2600);
        break;
      case "alarm":
        this.tone("square", 880, 880, 0.12, 0.05);
        this.tone("square", 660, 660, 0.12, 0.05, 0.15);
        this.tone("square", 880, 880, 0.12, 0.05, 0.3);
        break;
      case "explosion":
        this.noise(0.8, 0.28, 1400);
        this.tone("sine", 110, 35, 0.6, 0.2);
        break;
      case "phase":
        this.tone("triangle", 523, 523, 0.14, 0.08);
        this.tone("triangle", 659, 659, 0.14, 0.08, 0.13);
        this.tone("triangle", 784, 784, 0.26, 0.08, 0.26);
        break;
    }
  }
}

export const audio = new AudioEngine();
