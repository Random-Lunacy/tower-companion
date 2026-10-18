import { describe, expect, it } from 'vitest';
import { EdgeClock } from '../src/audio/edge-clock.ts';
import { createMotorSound } from '../src/audio/motor.ts';
import { SquareRenderer } from '../src/audio/square.ts';

describe('SquareRenderer', () => {
  const SR = 48000;

  it('is silent with no edges and after the level settles (DC blocked)', () => {
    const r = new SquareRenderer();
    const out = new Float32Array(2000);
    r.push([0], [1]); // goes high once and stays there
    r.render(out, 0);
    expect(Math.max(...out.slice(1500).map(Math.abs))).toBeLessThan(0.01);
  });

  it('produces a square wave at the scheduled frequency', () => {
    const r = new SquareRenderer();
    const f = 1000;
    const frames: number[] = [];
    const levels: number[] = [];
    for (let i = 0; i < 100; i++) {
      frames.push(Math.round((i * SR) / (2 * f)));
      levels.push((i + 1) & 1);
    }
    r.push(frames, levels);
    const out = new Float32Array(SR / 20); // the 100 edges span 50 ms
    r.render(out, 0);
    let crossings = 0;
    for (let i = 1; i < out.length; i++) if (out[i - 1] < 0 !== out[i] < 0) crossings++;
    expect(crossings / 2 / 0.05).toBeGreaterThan(900); // ~1000 Hz (rounded up edges at the ends)
    expect(crossings / 2 / 0.05).toBeLessThan(1100);
    expect(Math.max(...out)).toBeGreaterThan(0.2);
  });

  it('applies edges at the right sample even across render blocks', () => {
    const a = new SquareRenderer();
    const b = new SquareRenderer();
    a.push([10, 90, 300], [1, 0, 1]);
    b.push([10, 90, 300], [1, 0, 1]);
    const whole = new Float32Array(512);
    a.render(whole, 0);
    const parts = new Float32Array(512);
    for (let s = 0; s < 512; s += 128) b.render(parts.subarray(s, s + 128), s);
    expect(Array.from(parts)).toEqual(Array.from(whole));
  });

  it('drops processed edges from memory', () => {
    const r = new SquareRenderer();
    const n = 10000;
    r.push(Array.from({ length: n }, (_, i) => i), Array.from({ length: n }, (_, i) => i & 1));
    r.render(new Float32Array(n + 1), 0);
    expect(r.pending).toBe(0);
  });
});

describe('EdgeClock', () => {
  const CPS = 70000;

  it('anchors the first frame one latency ahead and keeps cycles on a steady course', () => {
    const c = new EdgeClock(CPS, 0.08);
    c.sync(0, 1.0);
    expect(c.timeOf(0)).toBeCloseTo(1.08);
    expect(c.timeOf(CPS)).toBeCloseTo(2.08);
    c.sync(CPS * 0.016, 1.016); // next frame, in step: no re-anchor
    expect(c.timeOf(CPS * 0.016)).toBeCloseTo(1.096);
  });

  it('re-anchors after a stall (we fell behind the audio clock)', () => {
    const c = new EdgeClock(CPS, 0.08);
    c.sync(0, 1.0);
    c.sync(CPS * 0.016, 1.5);
    expect(c.timeOf(CPS * 0.016)).toBeCloseTo(1.58);
  });

  it('re-anchors if emulation runs far ahead of real time', () => {
    const c = new EdgeClock(CPS, 0.08);
    c.sync(0, 1.0);
    c.sync(CPS * 2, 1.016);
    expect(c.timeOf(CPS * 2)).toBeCloseTo(1.096);
  });
});

describe('motor sound', () => {
  it('builds a graph of started sources feeding the output node, with no samples', () => {
    const started: string[] = [];
    const connected: string[] = [];
    const node = (kind: string): any => {
      const n: any = {
        kind,
        frequency: { value: 0 }, gain: { value: 0 }, Q: { value: 0 },
        connect: (to: any) => { connected.push(`${kind}->${to.kind}`); return to; },
        start: () => started.push(kind),
        getChannelData: () => new Float32Array(100),
      };
      return n;
    };
    const ctx: any = {
      sampleRate: 100,
      createOscillator: () => node('osc'),
      createBiquadFilter: () => node('filter'),
      createGain: () => node('gain'),
      createBuffer: () => node('buffer'),
      createBufferSource: () => node('noise'),
    };
    const out = node('out');
    const sources = createMotorSound(ctx, out);
    expect(sources.length).toBe(4);
    expect(started.length).toBe(4);
    expect(connected.filter((c) => c.endsWith('->out')).length).toBe(3); // rumble, whine, noise layers
  });
});
