import { describe, expect, it } from 'vitest';
import { DEFAULT_OSC_HZ } from '../src/machine/darktower.ts';
import { haveRom } from './helpers/rig.ts';
import { recordStartTune } from './helpers/tunes.ts';
import { bootTower } from './helpers/tower.ts';

// Notes of the start-of-game tune as transcribed in ~/repos/DarkTower/sounds/midi2csv/intro.csv
// (MIDI note numbers and tick offsets at 480 ticks per quarter note, 526316 us per quarter note).
const INTRO_NOTES = [57, 52, 57, 52, 57, 60, 57, 60, 57, 60, 64, 52, 57, 52, 57, 61];
const INTRO_TICKS = [0, 433, 840, 955, 1111, 1278, 1649, 1966, 2051, 2180, 2329, 2718, 3036, 3184, 3327, 3508];
const secondsOf = (ticks: number) => (ticks * 526316) / 480 / 1e6;

describe.skipIf(!haveRom)('clock calibration against the recorded intro tune', () => {
  it('plays the same 16 notes at the pitches (within 0.3 semitones) and pace (within 5%) of intro.mid', () => {
    const m = bootTower();
    const notes = recordStartTune(m, 8);
    expect(notes.length).toBe(INTRO_NOTES.length);

    const midiOf = (hz: number) => 69 + 12 * Math.log2(hz / 440);
    const errors = notes.map((n, i) => midiOf(n.hz) - INTRO_NOTES[i]);
    const rms = Math.sqrt(errors.reduce((s, e) => s + e * e, 0) / errors.length);
    expect(rms).toBeLessThan(0.3);
    expect(Math.max(...errors.map(Math.abs))).toBeLessThan(0.6);

    const first = notes[0].start;
    const lastOffset = notes[notes.length - 1].start - first;
    expect(lastOffset / secondsOf(INTRO_TICKS[INTRO_TICKS.length - 1])).toBeGreaterThan(0.95);
    expect(lastOffset / secondsOf(INTRO_TICKS[INTRO_TICKS.length - 1])).toBeLessThan(1.05);
  });

  it('uses the calibrated oscillator rate', () => {
    expect(DEFAULT_OSC_HZ).toBe(425_000);
  });
});
