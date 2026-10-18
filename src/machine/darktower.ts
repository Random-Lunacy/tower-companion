// The tower: TMS1400 + keypad, display, lamps, speaker and drum wired per the pinout file.

import { Tms1400, type CpuState } from '../cpu/tms1400.ts';
import { Speaker } from './audio.ts';
import { Display } from './display.ts';
import { Drum, type DrumState, type DrumTiming } from './drum.ts';
import { Keypad, type KeyName } from './keypad.ts';
import { Lamps } from './lamps.ts';

/**
 * Oscillator (43k / 56pF RC); one instruction cycle is 6 oscillator periods. Calibrated in M4 by
 * matching the pitches of the ROM's start-of-game tune to the notes transcribed in intro.mid:
 * best fit 425-430 kHz (rms error 0.14 semitones); the note timing alone suggests ~412 kHz.
 */
export const DEFAULT_OSC_HZ = 425_000;

export interface MachineOptions {
  oscHz?: number;
  drum?: Partial<DrumTiming>;
  /** Power-on RAM contents: all zero, or deterministic noise from this seed (the real chip powers up random). */
  ram?: 'zero' | { seed: number };
}

export interface MachineState {
  version: 1;
  cpu: CpuState;
  drum: DrumState;
}

export function defaultDrumTiming(cyclesPerMs: number): DrumTiming {
  return {
    // 107 ms is the pulse width at which ROTDRUM measures 38 counts (0x26): the listing's
    // landmark of 0/0=0, 1/0=4, 2/0=12 after homing.
    shortHigh: Math.round(cyclesPerMs * 107),
    longHigh: Math.round(cyclesPerMs * 107 * 3),
    gap: Math.round(cyclesPerMs * 66),
  };
}

export class DarkTower {
  readonly cpu: Tms1400;
  readonly keypad = new Keypad();
  readonly display: Display;
  readonly lamps = new Lamps();
  readonly speaker = new Speaker();
  readonly drum: Drum;
  readonly cyclesPerMs: number;
  /**
   * Real-time-equivalent cycles elapsed: equals cpu.cycles, except while the drum wait is being
   * skipped (see runMsSkippingDrum), when it advances more slowly. Speaker edges are stamped with it
   * so audio stays on the real clock.
   */
  wallCycles = 0;
  private skipBoost = 1;

  constructor(rom: Uint8Array, opts: MachineOptions = {}) {
    const oscHz = opts.oscHz ?? DEFAULT_OSC_HZ;
    this.cyclesPerMs = oscHz / 6 / 1000;
    this.display = new Display(this.cyclesPerMs * 30);
    this.drum = new Drum({ ...defaultDrumTiming(this.cyclesPerMs), ...opts.drum });
    this.cpu = new Tms1400(rom);
    this.cpu.readK = (r) => this.keypad.read(r) | (r & (1 << 8) && this.drum.sensor ? 8 : 0);
    this.cpu.onOutput = () => this.outputsChanged();
    this.powerOn(opts.ram ?? 'zero');
  }

  powerOn(ram: 'zero' | { seed: number } = 'zero'): void {
    this.cpu.reset();
    this.wallCycles = 0;
    // the outputs all drop with the chip: digits and lamps go dark, the motor stops, the speaker falls silent
    this.keypad.releaseAll();
    this.display.reset();
    this.speaker.update(0, 0);
    this.speaker.drain();
    this.outputsChanged();
    if (ram !== 'zero') {
      let s = ram.seed >>> 0 || 1;
      for (let i = 0; i < this.cpu.ram.length; i++) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0; // LCG
        this.cpu.ram[i] = s >>> 28;
      }
    }
  }

  /** What the two digits currently show (with persistence). */
  get displayText(): string {
    return this.display.text(this.cpu.cycles);
  }

  /** Serializable snapshot (the display's persistence and the speaker log are not part of it). */
  saveState(): MachineState {
    return { version: 1, cpu: this.cpu.saveState(), drum: this.drum.saveState() };
  }

  restoreState(s: MachineState): void {
    if (s.version !== 1) throw new Error(`unsupported snapshot version ${s.version}`);
    this.cpu.restoreState(s.cpu);
    this.wallCycles = this.cpu.cycles;
    this.drum.restoreState(s.drum);
    this.keypad.releaseAll();
    this.speaker.drain();
    this.outputsChanged();
  }

  private outputsChanged(): void {
    const { cpu } = this;
    this.display.update(cpu.o, cpu.cycles);
    this.lamps.update(cpu.r);
    this.speaker.update(cpu.r, this.wallCycles);
    this.drum.motor = !!(cpu.r & (1 << 9));
  }

  step(): void {
    this.wallCycles += this.drum.motor ? 1 / this.skipBoost : 1;
    this.drum.tick();
    this.cpu.step();
  }

  runCycles(n: number): void {
    for (let i = 0; i < n; i++) this.step();
  }

  runMs(ms: number): void {
    this.runCycles(Math.round(ms * this.cyclesPerMs));
  }

  /**
   * Like runMs, but emulated time passes `boost` times faster while the drum motor runs. The ROM
   * counts the sensor pulses (it never reads a clock), so the machine goes through exactly the same
   * states as a normal run; only the wall-clock wait for the drum to turn disappears.
   */
  runMsSkippingDrum(ms: number, boost: number): void {
    const target = this.wallCycles + ms * this.cyclesPerMs;
    this.skipBoost = boost;
    try {
      while (this.wallCycles < target) this.step();
    } finally {
      this.skipBoost = 1;
    }
  }

  /** Runs until `done()` is true (checked every instruction); returns false if `maxMs` elapsed first. */
  runUntil(done: () => boolean, maxMs: number): boolean {
    const limit = this.cpu.cycles + Math.round(maxMs * this.cyclesPerMs);
    while (this.cpu.cycles < limit) {
      if (done()) return true;
      this.step();
    }
    return done();
  }

  /** Press, hold, release, then let the ROM settle. */
  tap(key: KeyName, holdMs = 100, settleMs = 100): void {
    this.keypad.press(key);
    this.runMs(holdMs);
    this.keypad.release(key);
    this.runMs(settleMs);
  }
}
