// Which symbol the drum window shows. The drum has 8 positions: 0 has no film over the lamps (the
// window just glows when a lamp is lit, as in the tower's start-up lamp check), and 1-7 each carry three symbols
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

/** Frame (file stem) for a drum position and lit ring, or null when nothing is lit or the position is the blank 0. */
export function drumFrame(position: number, lamps: { upper: boolean; middle: boolean; lower: boolean }): string | null {
  const frames = FRAMES[position];
  if (!frames) return null;
  if (lamps.upper) return frames[RING_INDEX.upper];
  if (lamps.middle) return frames[RING_INDEX.middle];
  if (lamps.lower) return frames[RING_INDEX.lower];
  return null;
}

export const ALL_FRAMES: string[] = Object.values(FRAMES).flat();

export interface FrameInfo {
  name: string;
  title: string;
  position: number;
  ring: Ring;
}

const TITLES: Record<string, string> = {
  warrior: 'Warrior', food: 'Food', beast: 'Beast', scout: 'Scout', healer: 'Healer', gold: 'Gold',
  goldkey: 'Gold Key', silverkey: 'Silver Key', brasskey: 'Brass Key', dragon: 'Dragon', sword: 'Sword',
  pegasus: 'Pegasus', wizard: 'Wizard', bazaar: 'Bazaar', keymissing: 'Key Missing', victory: 'Victory',
  warriors: 'Warriors', brigands: 'Brigands', cursed: 'Cursed', lost: 'Lost', plague: 'Plague',
};

const RINGS: Ring[] = ['upper', 'middle', 'lower'];

/** Every symbol the drum can show, with where it lives on the drum. */
export const FRAME_INFO: FrameInfo[] = Object.entries(FRAMES).flatMap(([position, names]) =>
  names.map((name, i) => ({ name, title: TITLES[name], position: Number(position), ring: RINGS[i] })),
);
