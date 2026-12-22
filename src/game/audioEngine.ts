import { CarSpec } from './types';

/**
 * Procedural Web Audio synthesizer for realistic per-car engine harmonics,
 * turbo whine, gear shifts, turn-signal clicks, horn, tire screech, and impacts.
 */
export class EngineAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engGain: GainNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;
  private hornGain: GainNode | null = null;
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;

  private spec: CarSpec | null = null;
  private muted = false;
  private started = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public unlock(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic stack
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 320;
      engFilter.Q.value = 2.4;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0;
      engFilter.connect(engGain);
      engGain.connect(master);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      const oscSub = ctx.createOscillator();
      oscSub.type = 'sine';

      const g1 = ctx.createGain();
      g1.gain.value = 0.45;
      const g2 = ctx.createGain();
      g2.gain.value = 0.42;
      const gSub = ctx.createGain();
      gSub.gain.value = 0.55;

      osc1.connect(g1).connect(engFilter);
      osc2.connect(g2).connect(engFilter);
      oscSub.connect(gSub).connect(engFilter);
      osc1.start();
      osc2.start();
      oscSub.start();

      // Subtle turbo spool whistle
      const turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 900;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboOsc.connect(turboGain).connect(master);
      turboOsc.start();

      // Tire screech filtered noise
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1650;
      screechFilter.Q.value = 8;
      const screechGain = ctx.createGain();
      screechGain.gain.value = 0;
      screechSrc.connect(screechFilter).connect(screechGain).connect(master);
      screechSrc.start();

      // Dual-tone car horn
      const hornOsc1 = ctx.createOscillator();
      const hornOsc2 = ctx.createOscillator();
      hornOsc1.type = 'sawtooth';
      hornOsc2.type = 'sawtooth';
      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = 'lowpass';
      hornFilter.frequency.value = 1900;
      const hornGain = ctx.createGain();
      hornGain.gain.value = 0;
      hornOsc1.connect(hornFilter);
      hornOsc2.connect(hornFilter);
      hornFilter.connect(hornGain).connect(master);
      hornOsc1.start();
      hornOsc2.start();

      this.engFilter = engFilter;
      this.engGain = engGain;
      this.osc1 = osc1;
      this.osc2 = osc2;
      this.oscSub = oscSub;
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;
      this.screechGain = screechGain;
      this.hornOsc1 = hornOsc1;
      this.hornOsc2 = hornOsc2;
      this.hornGain = hornGain;

      this.started = true;
      if (this.spec) this.setCar(this.spec);
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  public setCar(spec: CarSpec): void {
    this.spec = spec;
    if (this.hornOsc1 && this.hornOsc2 && this.ctx) {
      this.hornOsc1.frequency.setValueAtTime(spec.hornFreqs[0], this.ctx.currentTime);
      this.hornOsc2.frequency.setValueAtTime(spec.hornFreqs[1], this.ctx.currentTime);
    }
  }

  public update(params: {
    active: boolean;
    rpm: number;
    redlineRpm: number;
    throttle: number;
    slip: number; // 0..1 tire skid intensity
    horn: boolean;
  }): void {
    if (!this.started || !this.ctx || !this.spec || !this.engGain || !this.engFilter) return;
    const now = this.ctx.currentTime;
    const { active, rpm, redlineRpm, throttle, slip, horn } = params;

    if (!active) {
      this.engGain.gain.setTargetAtTime(0, now, 0.12);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.1);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.08);
      this.hornGain?.gain.setTargetAtTime(0, now, 0.03);
      return;
    }

    const normRpm = Math.max(0.1, rpm / redlineRpm);
    const cylFactor = this.spec.cylinders === 3 ? 1.5 : this.spec.cylinders === 6 ? 0.78 : 1.0;
    const base = this.spec.basePitchHz * (0.85 + normRpm * 3.15);

    this.osc1?.frequency.setTargetAtTime(base * cylFactor, now, 0.045);
    this.osc2?.frequency.setTargetAtTime(base * cylFactor * 1.99, now, 0.045);
    this.oscSub?.frequency.setTargetAtTime(base * 0.5, now, 0.045);

    const filterFreq = 220 + normRpm * 1050 + throttle * 480;
    this.engFilter.frequency.setTargetAtTime(filterFreq, now, 0.06);

    const vol = 0.08 + normRpm * 0.12 + throttle * 0.1;
    this.engGain.gain.setTargetAtTime(vol, now, 0.05);

    if (this.turboOsc && this.turboGain) {
      if (this.spec.turbo) {
        this.turboOsc.frequency.setTargetAtTime(820 + normRpm * 2400, now, 0.08);
        this.turboGain.gain.setTargetAtTime(Math.max(0, (normRpm - 0.35) * throttle * 0.025), now, 0.08);
      } else {
        this.turboGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    this.screechGain?.gain.setTargetAtTime(Math.min(0.14, slip * 0.12), now, 0.04);
    this.hornGain?.gain.setTargetAtTime(horn ? 0.16 : 0, now, 0.025);
  }

  public playIndicatorTick(on: boolean): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 920 : 690, now);
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playGearShift(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.07);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playCrash(intensity: number): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(0.45, 0.1 + intensity * 0.3);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playRefuelChime(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      g.gain.setValueAtTime(0.11, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.18);
      osc.connect(g).connect(this.masterGain!);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.2);
    });
  }

  public playPhoneNotification(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [880, 1174.66].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      g.gain.setValueAtTime(0.09, now + idx * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.16);
      osc.connect(g).connect(this.masterGain!);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.18);
    });
  }

  public playCashEarned(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 783.99, 1046.5, 1318.5].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      g.gain.setValueAtTime(0.11, now + idx * 0.065);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.22);
      osc.connect(g).connect(this.masterGain!);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.24);
    });
  }

  public playDoorSound(open: boolean): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(open ? 190 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(open ? 90 : 42, now + 0.09);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playPassengerChime(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [440, 554.37, 659.25].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.075);
      g.gain.setValueAtTime(0.09, now + idx * 0.075);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.16);
      osc.connect(g).connect(this.masterGain!);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.18);
    });
  }

  public playServiceWrench(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [620, 480, 740].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      g.gain.setValueAtTime(0.05, now + idx * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.08);
      osc.connect(g).connect(this.masterGain!);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.09);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.started = false;
  }
}
