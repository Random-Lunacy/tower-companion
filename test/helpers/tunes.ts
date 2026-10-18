import type { DarkTower } from '../../src/machine/darktower.ts';
import { tapAndWait, waitText } from './tower.ts';

export interface Note {
  /** seconds from the start of recording */
  start: number;
  /** speaker frequency in Hz at the machine's clock */
  hz: number;
  periods: number;
}

/** Groups the speaker's rising edges into notes (runs of equal period). */
export function notesFromRisingEdges(rises: number[], cyclesPerSec: number, t0 = 0): Note[] {
  const runs: { start: number; n: number; period: number }[] = [];
  for (let i = 1; i < rises.length; i++) {
    const p = rises[i] - rises[i - 1];
    const last = runs[runs.length - 1];
    if (last && Math.abs(p - last.period) / last.period < 0.04 && p < cyclesPerSec * 0.02) {
      last.period = (last.period * last.n + p) / (last.n + 1);
      last.n++;
    } else runs.push({ start: rises[i - 1], n: 1, period: p });
  }
  return runs
    .filter((r) => r.n >= 8 && r.period < cyclesPerSec * 0.02)
    .map((r) => ({ start: (r.start - t0) / cyclesPerSec, hz: cyclesPerSec / r.period, periods: r.n }));
}

/** Plays the start-of-game tune (after confirming the player count) and returns its notes. */
export function recordStartTune(m: DarkTower, seconds = 12): Note[] {
  m.runMs(500);
  m.tap('yes', 120, 50);
  waitText(m, 'L1', 30000);
  tapAndWait(m, 'yes', 'P1');
  m.runMs(300);
  m.tap('yes', 120, 50);
  m.speaker.drain();
  const cps = m.cyclesPerMs * 1000;
  const t0 = m.cpu.cycles;
  const rises: number[] = [];
  for (let t = 0; t < seconds * 1000; t += 10) {
    m.runMs(10);
    for (const e of m.speaker.drain()) if (e.level === 1) rises.push(e.cycle);
  }
  return notesFromRisingEdges(rises, cps, t0);
}
