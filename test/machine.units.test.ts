import { describe, expect, it } from 'vitest';
import { Speaker } from '../src/machine/audio.ts';
import { Display } from '../src/machine/display.ts';
import { Drum } from '../src/machine/drum.ts';
import { Keypad, KEY_MATRIX, KEY_NAMES } from '../src/machine/keypad.ts';
import { Lamps } from '../src/machine/lamps.ts';
import { plaOutput } from '../src/cpu/pla.ts';

describe('keypad', () => {
  it('has 12 keys at distinct matrix positions', () => {
    expect(KEY_NAMES.length).toBe(12);
    expect(new Set(KEY_NAMES.map((k) => KEY_MATRIX[k].join(','))).size).toBe(12);
  });

  it('only reports a key while its column is driven', () => {
    const pad = new Keypad();
    pad.press('yes'); // R2 / K2
    expect(pad.read(0)).toBe(0);
    expect(pad.read(1 << 1)).toBe(0);
    expect(pad.read(1 << 2)).toBe(2);
    pad.press('tomb'); // R2 / K8
    expect(pad.read(1 << 2)).toBe(2 | 8);
    pad.release('yes');
    expect(pad.read(1 << 2)).toBe(8);
  });
});

describe('lamps', () => {
  it('follow R5-R7 and go dark while R4 (75494 enable) is high', () => {
    const l = new Lamps();
    l.update(1 << 5);
    expect(l.text).toBe('--L');
    l.update((1 << 6) | (1 << 7));
    expect(l.text).toBe('UM-');
    l.update((1 << 4) | (1 << 7));
    expect(l.text).toBe('---');
  });
});

describe('speaker', () => {
  it('logs R10 edges with timestamps', () => {
    const s = new Speaker();
    s.update(0, 1);
    s.update(1 << 10, 5);
    s.update(1 << 10, 6);
    s.update(0, 9);
    expect(s.drain()).toEqual([{ cycle: 5, level: 1 }, { cycle: 9, level: 0 }]);
    expect(s.edges).toEqual([]);
  });
});

describe('display', () => {
  const drive = (d: Display, digit: number, a: number, cycle: number) => d.update(plaOutput(a, digit), cycle);

  it('shows two alternately refreshed digits', () => {
    const d = new Display(1000);
    for (let i = 0; i < 40; i++) {
      drive(d, 0, 4, i * 200);
      drive(d, 1, 2, i * 200 + 100);
    }
    expect(d.text(40 * 200)).toBe('42');
  });

  it('fades a blanked digit and renders the ROM glyphs', () => {
    const d = new Display(1000);
    for (let i = 0; i < 40; i++) {
      drive(d, 0, 13, i * 200); // L
      drive(d, 1, 14, i * 200 + 100); // dash
    }
    expect(d.text(8000)).toBe('L-');
    for (let i = 40; i < 80; i++) {
      drive(d, 0, 15, i * 200); // blank
      drive(d, 1, 15, i * 200 + 100);
    }
    expect(d.text(16000)).toBe('  ');
  });
});

describe('drum', () => {
  const timing = { shortHigh: 10, longHigh: 30, gap: 5 };

  it('does not move while the motor is off', () => {
    const d = new Drum(timing, 2);
    for (let i = 0; i < 100; i++) d.tick();
    expect([d.detent, d.sensor]).toEqual([2, false]);
  });

  it('emits one long home pulse and seven short pulses per revolution', () => {
    const d = new Drum(timing, 3);
    d.motor = true;
    const highs: number[] = [];
    let run = 0;
    for (let i = 0; i < 8 * 15 + 30 + 40; i++) {
      d.tick();
      if (d.sensor) run++;
      else if (run) {
        highs.push(run);
        run = 0;
      }
    }
    // starting at detent 3: 4,5,6,7 short, then home (long), then 1,2,3 short
    expect(highs.slice(0, 8)).toEqual([10, 10, 10, 10, 30, 10, 10, 10]);
    expect(d.detent).toBeGreaterThanOrEqual(0);
  });
});
