import { GiftSoundEffect } from '../types/vybe';

// Lightweight Web Audio API ambient beat synthesizer + virtual gift sound FX
class VybeSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private active = false;
  private currentTheme = 0;
  private currentVolume = 0.85;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && !this.masterGain) {
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.currentVolume, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isPlaying(): boolean {
    return this.active;
  }

  public setVolume(volume: number) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.85));
    this.currentVolume = clamped;
    if (this.ctx && this.masterGain) {
      try {
        this.masterGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.02);
      } catch {
        this.masterGain.gain.value = clamped;
      }
    }
  }

  public start(themeIndex: number, volume?: number) {
    this.currentTheme = Math.abs(Math.round(themeIndex)) || 0;
    if (typeof volume === 'number') {
      this.setVolume(volume);
    }
    if (this.active) {
      const ctx = this.ensureContext();
      if (ctx && this.masterGain) {
        this.masterGain.gain.setValueAtTime(this.currentVolume, ctx.currentTime);
      }
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.active = true;
    this.step = 0;

    // Gentle pentatonic synth chords per theme
    const scales = [
      [220, 261.63, 329.63, 392.0, 440.0], // A minor pentatonic
      [196, 233.08, 293.66, 349.23, 392.0], // G minor pentatonic
      [246.94, 293.66, 369.99, 440.0, 493.88], // B minor pentatonic
      [174.61, 207.65, 261.63, 311.13, 349.23], // F minor pentatonic
    ];

    const playTick = () => {
      if (!this.active || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const scale = scales[this.currentTheme % scales.length];

      // Soft warm sub-kick on beat 0 and 4
      if (this.step % 4 === 0) {
        const kick = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(110, now);
        kick.frequency.exponentialRampToValueAtTime(42, now + 0.16);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        kick.connect(gain);
        gain.connect(this.masterGain);
        kick.start(now);
        kick.stop(now + 0.21);
      }

      // Soft melodic synth pluck
      if (this.step % 2 === 0 || this.step % 8 === 5) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const freq = scale[(this.step + this.currentTheme) % scale.length];
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.3);
      }

      this.step = (this.step + 1) % 16;
    };

    playTick();
    this.timer = window.setInterval(playTick, 240);
  }

  public setTheme(themeIndex: number) {
    this.currentTheme = Math.abs(Math.round(themeIndex)) || 0;
  }

  public stop() {
    this.active = false;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public playGiftEffect(effect: GiftSoundEffect) {
    if (effect === 'none') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const playNote = (
      freq: number,
      delay: number,
      duration: number,
      type: OscillatorType,
      vol: number
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.linearRampToValueAtTime(vol, now + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    };

    if (effect === 'chime') {
      playNote(587.33, 0, 0.22, 'sine', 0.12);
      playNote(880, 0.08, 0.28, 'sine', 0.1);
    } else if (effect === 'sparkle') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) =>
        playNote(f, idx * 0.06, 0.26, 'triangle', 0.11)
      );
    } else if (effect === 'fanfare') {
      [440, 554.37, 659.25, 880, 1108.73].forEach((f, idx) =>
        playNote(f, idx * 0.07, 0.35, 'sawtooth', 0.07)
      );
    } else if (effect === 'cinematic_boom') {
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(140, now);
      sub.frequency.exponentialRampToValueAtTime(38, now + 0.55);
      subGain.gain.setValueAtTime(0.22, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.68);
      [392, 493.88, 587.33, 783.99].forEach((f, idx) =>
        playNote(f, 0.08 + idx * 0.08, 0.45, 'triangle', 0.1)
      );
    } else if (effect === 'cosmic_anthem') {
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(160, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.9);
      subGain.gain.setValueAtTime(0.25, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 1.0);
      [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, idx) =>
        playNote(f, idx * 0.08, 0.65, 'triangle', 0.11)
      );
    }
  }
}

export function resolveThemeIndexForSound(labelOrId?: string | null, fallback = 0): number {
  if (!labelOrId) return fallback;
  let hash = 0;
  for (let i = 0; i < labelOrId.length; i += 1) {
    hash = (hash * 31 + labelOrId.charCodeAt(i)) >>> 0;
  }
  return hash % 4;
}

export const vybeSoundEngine = new VybeSoundEngine();
