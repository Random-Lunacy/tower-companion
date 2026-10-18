import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DARKTOWER_SHA256, sha256 } from '../tools/checksum.ts';
import type { RomMapEntry } from '../tools/gen-rom-map.ts';

const map: RomMapEntry[] = JSON.parse(readFileSync('test/fixtures/rom-map.json', 'utf8'));

describe('rom map', () => {
  it('covers every ROM address exactly once', () => {
    expect(map.map((e) => e.addr)).toEqual([...Array(4096).keys()]);
  });

  it('decodes chapter/page/pc consistently with the absolute address', () => {
    for (const e of map) {
      expect(e.addr >> 6, `addr ${e.addr.toString(16)}`).toBe((e.chapter << 4) | e.page);
      expect(e.pc).toBeLessThan(64);
    }
  });

  it.skipIf(!existsSync('roms/darktower.bin'))('matches roms/darktower.bin', () => {
    const rom = readFileSync('roms/darktower.bin');
    expect(sha256(rom)).toBe(DARKTOWER_SHA256);
    for (const e of map) expect(rom[e.addr], `addr ${e.addr.toString(16)}`).toBe(e.opcode);
  });
});
