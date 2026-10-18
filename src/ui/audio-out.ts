// Browser audio: the ROM's speaker output as a synthesized square wave (AudioWorklet), plus a
// synthesized drum motor sound. Everything degrades to silence if Web Audio or AudioWorklet isn't available.

import { EdgeClock } from '../audio/edge-clock.ts';
import { createMotorSound } from '../audio/motor.ts';
import type { SpeakerEdge } from '../machine/audio.ts';
import workletUrl from '../audio/speaker-worklet.ts?worker&url';

export class AudioOut {
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private master: GainNode | null = null;
  private motorGain: GainNode | null = null;
  private starting: Promise<void> | null = null;
  private readonly clock: EdgeClock;
  private volume = 0.6;
  private muted = false;
  private motorOn = false;

  constructor(cyclesPerSec: number) {
    this.clock = new EdgeClock(cyclesPerSec);
  }

  get ready(): boolean {
    return this.node !== null;
  }

  /** Create the audio graph. Must be called from a user gesture the first time. */
  start(): Promise<void> {
    this.starting ??= this.init().catch(() => {
      this.node = null; // no audio available: stay silent
    });
    return this.starting;
  }

  private async init(): Promise<void> {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    await ctx.audioWorklet.addModule(workletUrl);
    const node = new AudioWorkletNode(ctx, 'speaker', { numberOfInputs: 0, outputChannelCount: [1] });
    const master = ctx.createGain();
    node.connect(master).connect(ctx.destination);

    const motorGain = ctx.createGain();
    motorGain.gain.value = 0;
    motorGain.connect(master);
    this.ctx = ctx;
    this.node = node;
    this.master = master;
    this.motorGain = motorGain;
    this.applyVolume();
    await ctx.resume();

    createMotorSound(ctx, motorGain);
    this.setMotor(this.motorOn);
  }

  private applyVolume(): void {
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.01);
  }

  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    this.applyVolume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolume();
  }

  setMotor(on: boolean): void {
    this.motorOn = on;
    if (this.motorGain && this.ctx) this.motorGain.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.05);
  }

  /** Send one frame's speaker edges. `frameStartCycle` is the emulated cycle count before the frame ran. */
  push(edges: SpeakerEdge[], frameStartCycle: number): void {
    const { ctx, node } = this;
    if (!ctx || !node || ctx.state !== 'running') return;
    this.clock.sync(frameStartCycle, ctx.currentTime);
    if (edges.length === 0) return;
    // edges already in the past (e.g. produced while the drum wait was being skipped) are dropped
    // rather than played as a burst
    const now = ctx.currentTime;
    const times: number[] = [];
    const levels: number[] = [];
    for (const e of edges) {
      const t = this.clock.timeOf(e.cycle);
      if (t >= now) {
        times.push(t);
        levels.push(e.level);
      }
    }
    if (times.length === 0) return;
    node.port.postMessage({ times: Float64Array.from(times), levels: Uint8Array.from(levels) });
  }

  /** Stop sound immediately (pause). */
  async suspend(): Promise<void> {
    this.node?.port.postMessage({ clear: true });
    this.clock.reset();
    await this.ctx?.suspend();
  }

  async resume(): Promise<void> {
    this.clock.reset();
    await this.ctx?.resume();
  }
}
