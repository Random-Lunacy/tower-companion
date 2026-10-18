// 12-button keypad: key = (R column driven high) x (K row read back). From the pinout file:
//          R2          R1        R0
//   K1  Dark Tower  Frontier  Inventory
//   K2  Yes/Buy     Repeat    No/End
//   K4  Haggle      Bazaar    Clear
//   K8  Tomb/Ruin   Move      Sanctuary/Citadel

export const KEY_NAMES = [
  'yes', 'haggle', 'tomb', 'darktower', 'repeat', 'bazaar', 'move', 'frontier', 'no', 'clear', 'sanctuary', 'inventory',
] as const; // index = the code returned by the ROM's PROMPT routine
export type KeyName = (typeof KEY_NAMES)[number];

/** [R column, K row bit] */
export const KEY_MATRIX: Record<KeyName, readonly [number, number]> = {
  darktower: [2, 1], yes: [2, 2], haggle: [2, 4], tomb: [2, 8],
  frontier: [1, 1], repeat: [1, 2], bazaar: [1, 4], move: [1, 8],
  inventory: [0, 1], no: [0, 2], clear: [0, 4], sanctuary: [0, 8],
};

export class Keypad {
  readonly held = new Set<KeyName>();

  press(key: KeyName): void {
    this.held.add(key);
  }
  release(key: KeyName): void {
    this.held.delete(key);
  }
  releaseAll(): void {
    this.held.clear();
  }

  /** K1/K2/K4/K8 bits for the currently driven R lines. */
  read(r: number): number {
    let k = 0;
    for (const key of this.held) {
      const [col, row] = KEY_MATRIX[key];
      if (r & (1 << col)) k |= row;
    }
    return k;
  }
}
