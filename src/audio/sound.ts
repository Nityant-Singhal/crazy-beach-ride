// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.

import type { SimVisualEvent } from '../sim/types';

/**
 * Procedural Web Audio synthesizer for Crazy Beach Ride.
 * Continuous RPM-reactive buggy engine drone + crisp synthesized SFX.
 * Safe no-op fallback if Web Audio is unavailable or blocked.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private muted = false;
  private unlocked = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.34, this.ctx.currentTime, 0.04);
    }
  }

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.34;
      this.master.connect(this.ctx.destination);

      // Gentle RPM-reactive buggy engine synth drone
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 68;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 280;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();
      this.unlocked = true;
    } catch {
      this.ctx = null;
    }
  }

  updateEngine(speed: number, boosting: boolean, drifting: boolean, active: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const norm = Math.max(0, Math.min(1.4, speed / 42));
    const freq = 62 + norm * 115 + (boosting ? 42 : 0) + (drifting ? 18 : 0);
    const cutoff = 240 + norm * 620 + (boosting ? 380 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.055 + norm * 0.045, now, 0.08);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume = 0.25,
    delay = 0
  ): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, volume = 0.22, cutoff = 900): void {
    if (!this.ctx || !this.master || this.muted) return;
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * duration);
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(now);
  }

  processVisualEvents(events: SimVisualEvent[]): void {
    if (!this.ctx || this.muted) return;
    for (const e of events) {
      switch (e.kind) {
        case 'countdown_beep':
          this.playTone(440, 420, 0.16, 'triangle', 0.28);
          break;
        case 'countdown_go':
          this.playTone(587, 880, 0.34, 'sawtooth', 0.26);
          this.playTone(880, 1175, 0.4, 'triangle', 0.2, 0.05);
          break;
        case 'pickup':
          if (e.isPlayer) {
            this.playTone(520, 980, 0.14, 'sine', 0.22);
            this.playTone(780, 1280, 0.14, 'triangle', 0.18, 0.06);
          }
          break;
        case 'boost_burst':
          if (e.isPlayer) {
            this.playTone(180, 520, 0.28, 'sawtooth', 0.18);
            this.playNoise(0.24, 0.14, 1400);
          }
          break;
        case 'drift_pop':
          if (e.isPlayer) {
            const pitch = 380 + (e.tier ?? 1) * 140;
            this.playTone(pitch, pitch * 1.6, 0.18, 'square', 0.16);
          }
          break;
        case 'jump_launch':
          if (e.isPlayer) this.playTone(220, 660, 0.22, 'sine', 0.22);
          break;
        case 'fire_weapon':
          if (e.isPlayer) this.playTone(480, 180, 0.16, 'sawtooth', 0.2);
          break;
        case 'explosion':
        case 'prop_destroy':
          this.playNoise(0.28, e.isPlayer ? 0.28 : 0.12, 650);
          this.playTone(120, 42, 0.26, 'sine', e.isPlayer ? 0.26 : 0.1);
          break;
        case 'big_bang':
          this.playNoise(0.65, 0.36, 520);
          this.playTone(160, 32, 0.55, 'sawtooth', 0.28);
          break;
        case 'crash':
          if (e.isPlayer) {
            this.playNoise(0.32, 0.3, 850);
            this.playTone(210, 60, 0.32, 'square', 0.22);
          }
          break;
        case 'lightning_arc':
          this.playTone(920, 240, 0.18, 'sawtooth', 0.16);
          break;
        case 'freeze_hit':
          this.playTone(1320, 880, 0.25, 'sine', 0.2);
          this.playTone(1760, 1180, 0.25, 'triangle', 0.16, 0.06);
          break;
        case 'shield_block':
          if (e.isPlayer) this.playTone(620, 920, 0.18, 'triangle', 0.22);
          break;
        case 'cure_sparkle':
          if (e.isPlayer) {
            this.playTone(660, 990, 0.14, 'sine', 0.2);
            this.playTone(990, 1480, 0.22, 'sine', 0.18, 0.08);
          }
          break;
        case 'ability_cast':
          if (e.isPlayer) {
            this.playTone(320, 880, 0.28, 'sawtooth', 0.2);
            this.playTone(540, 1080, 0.25, 'triangle', 0.18, 0.09);
          }
          break;
        case 'lap_complete':
          this.playTone(523, 659, 0.16, 'triangle', 0.22);
          this.playTone(659, 784, 0.18, 'triangle', 0.22, 0.12);
          this.playTone(784, 1046, 0.28, 'triangle', 0.24, 0.24);
          break;
        case 'race_finish':
          this.playTone(523, 523, 0.18, 'triangle', 0.24, 0);
          this.playTone(659, 659, 0.18, 'triangle', 0.24, 0.14);
          this.playTone(784, 784, 0.18, 'triangle', 0.24, 0.28);
          this.playTone(1046, 1046, 0.55, 'triangle', 0.28, 0.42);
          break;
        case 'splash':
          if (e.isPlayer) this.playNoise(0.14, 0.1, 1800);
          break;
        case 'lava_splash':
          if (e.isPlayer) this.playNoise(0.28, 0.22, 700);
          break;
        default:
          break;
      }
    }
  }
}
