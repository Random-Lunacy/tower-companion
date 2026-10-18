// Which symbol the drum window shows. The drum has 7 positions, each carrying three symbols
// (upper / middle / lower ring); the lit lamp picks the ring. Order from "Dark Tower Info.txt".

export type Ring = 'upper' | 'middle' | 'lower';

const FRAMES: Record<number, readonly [string, string, string]> = {
  1: ['warrior', 'food', 'beast'],
  2: ['scout', 'healer', 'gold'],
  3: ['goldkey', 'silverkey', 'brasskey'],
  4: ['dragon', 'sword', 'pegasus'],
  5: ['wizard', 'bazaar', 'keymissing'],
  6: ['victory', 'warriors', 'brigands'],
  7: ['cursed', 'lost', 'plague'],
};

const RING_INDEX: Record<Ring, number> = { upper: 0, middle: 1, lower: 2 };

/** Frame (file stem) for a drum position and lit ring, or null when nothing is lit / at home. */
export function drumFrame(position: number, lamps: { upper: boolean; middle: boolean; lower: boolean }): string | null {
  const frames = FRAMES[position];
  if (!frames) return null;
  if (lamps.upper) return frames[RING_INDEX.upper];
  if (lamps.middle) return frames[RING_INDEX.middle];
  if (lamps.lower) return frames[RING_INDEX.lower];
  return null;
}

export const ALL_FRAMES: string[] = Object.values(FRAMES).flat();
