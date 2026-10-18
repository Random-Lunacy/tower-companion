// O-output PLA for the Dark Tower mask (see Dark Tower controller Pinout.txt).
// Input is the 4-bit accumulator plus the status latch (SL); SL drives O7 (digit select).
// O bits: O0=G O1=C O2=D O3=E O4=F O5=A O6=B O7=digit select.

const A = 0x20, B = 0x40, C = 0x02, D = 0x04, E = 0x08, F = 0x10, G = 0x01;

// Indexed by accumulator value. 0xA is not documented in the pinout file; it is treated as all-off.
const SEGMENTS = [
  B | A | F | E | D | C, // 0
  B | C, // 1
  B | A | E | D | G, // 2
  B | A | D | C | G, // 3
  B | F | C | G, // 4
  A | F | D | C | G, // 5
  A | F | E | D | C | G, // 6
  B | A | C, // 7
  B | A | F | E | D | C | G, // 8
  B | A | F | D | C | G, // 9
  0, // A (undocumented)
  A | F | E | D, // B -> "C"
  B | A | F | E | G, // C -> "P"
  F | E | D, // D -> "L"
  G, // E -> dash
  0, // F -> blank
];

/** The 32-entry PLA, indexed by (SL << 4) | A. */
export const OUTPUT_PLA: Uint8Array = Uint8Array.from({ length: 32 }, (_, i) => SEGMENTS[i & 15] | (i & 16 ? 0x80 : 0));

export function plaOutput(a: number, statusLatch: number): number {
  return OUTPUT_PLA[((statusLatch & 1) << 4) | (a & 15)];
}
