// Two multiplexed 7-segment digits. O0-O6 drive the segments of whichever digit O7 selects
// (O7 = 0: left, O7 = 1: right) until the next TDO. The ROM alternates digits, so only one is lit
// at a time; like the eye, we keep an exponentially decaying brightness per segment so that a
// steadily refreshed digit reads as lit and a blanked or abandoned one fades out.

import { OUTPUT_PLA } from '../cpu/pla.ts';

const CHAR_FOR_SEGMENTS = new Map<number, string>();
for (let a = 0; a < 16; a++) {
  if (a === 10) continue; // undocumented
  CHAR_FOR_SEGMENTS.set(OUTPUT_PLA[a] & 0x7f, a < 10 ? String(a) : ' CPL- '[a - 10]);
}
CHAR_FOR_SEGMENTS.set(0, ' ');

export function segmentsToChar(segs: number): string {
  return CHAR_FOR_SEGMENTS.get(segs & 0x7f) ?? '?';
}

const LIT_THRESHOLD = 0.2;

export class Display {
  /** Brightness 0..1 of each segment (bit n = O<n>) of [left, right]. */
  readonly brightness = [new Float32Array(7), new Float32Array(7)];
  private driveDigit = 0;
  private driveSegments = 0;
  private since = 0;
  private readonly tau: number;

  /** @param tauCycles persistence time constant in instruction cycles */
  constructor(tauCycles: number) {
    this.tau = tauCycles;
  }

  /** Everything dark: no segments driven, no afterglow. */
  reset(): void {
    for (const b of this.brightness) b.fill(0);
    this.driveDigit = 0;
    this.driveSegments = 0;
    this.since = 0;
  }

  private integrate(cycle: number): void {
    const dt = cycle - this.since;
    if (dt <= 0) return;
    this.since = cycle;
    const keep = Math.exp(-dt / this.tau);
    for (let d = 0; d < 2; d++) {
      const b = this.brightness[d];
      for (let s = 0; s < 7; s++) {
        const target = d === this.driveDigit && this.driveSegments & (1 << s) ? 1 : 0;
        b[s] = b[s] * keep + target * (1 - keep);
      }
    }
  }

  update(o: number, cycle: number): void {
    this.integrate(cycle);
    this.driveDigit = (o >> 7) & 1;
    this.driveSegments = o & 0x7f;
  }

  /** Segment bits currently perceived as lit for a digit. */
  litSegments(digit: number, cycle: number): number {
    this.integrate(cycle);
    let bits = 0;
    for (let s = 0; s < 7; s++) if (this.brightness[digit][s] > LIT_THRESHOLD) bits |= 1 << s;
    return bits;
  }

  text(cycle: number): string {
    return segmentsToChar(this.litSegments(0, cycle)) + segmentsToChar(this.litSegments(1, cycle));
  }
}
