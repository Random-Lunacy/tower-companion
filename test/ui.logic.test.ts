import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_FRAMES, drumFrame, FRAME_INFO } from '../src/ui/drum-frames.ts';
import { loadArt, matchFrame, storeArt } from '../src/ui/art-store.ts';
import { placeholderSvg, placeholderUrl } from '../src/ui/placeholders.ts';
import { MAX_FRAME_MS, Pacer } from '../src/ui/loop.ts';
import { checkRom, kvGet, kvSet, sha256Hex } from '../src/ui/rom-store.ts';
import { haveRom } from './helpers/rig.ts';
import { bootTower, startGame } from './helpers/tower.ts';
import { DarkTower } from '../src/machine/darktower.ts';

if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto });

describe('drum frames', () => {
  const lit = (u: boolean, m: boolean, l: boolean) => ({ upper: u, middle: m, lower: l });

  it('picks the symbol by drum position and lit lamp', () => {
    expect(drumFrame(1, lit(true, false, false))).toBe('warrior');
    expect(drumFrame(1, lit(false, true, false))).toBe('food');
    expect(drumFrame(2, lit(false, false, true))).toBe('gold');
    expect(drumFrame(4, lit(false, false, true))).toBe('pegasus');
    expect(drumFrame(7, lit(false, true, false))).toBe('lost');
  });

  it('shows nothing when no lamp is lit or the drum is at home', () => {
    expect(drumFrame(3, lit(false, false, false))).toBeNull();
    expect(drumFrame(0, lit(true, true, true))).toBeNull();
  });

  it('describes all 21 symbols with their position and ring', () => {
    expect(ALL_FRAMES.length).toBe(21);
    expect(FRAME_INFO.length).toBe(21);
    expect(FRAME_INFO.filter((f) => f.position === 3).map((f) => `${f.name}:${f.ring}`)).toEqual([
      'goldkey:upper', 'silverkey:middle', 'brasskey:lower',
    ]);
  });
});

describe('artwork', () => {
  it('matches files to frames by name, ignoring case, spaces and extension', () => {
    expect(matchFrame('dragon.png')).toBe('dragon');
    expect(matchFrame('Gold Key.JPG')).toBe('goldkey');
    expect(matchFrame('key_missing.webp')).toBe('keymissing');
    expect(matchFrame('C:\\art\\Warriors.png')).toBe('warriors');
    expect(matchFrame('warrior.png')).toBe('warrior'); // distinct from "warriors"
    expect(matchFrame('darktower.png')).toBeNull(); // the game's logo, not a drum image: ignored
    expect(matchFrame('readme.txt')).toBeNull();
  });

  it('has a placeholder for every frame, escaped and self-contained', () => {
    for (const f of FRAME_INFO) {
      const url = placeholderUrl(f.name);
      expect(url.startsWith('data:image/svg+xml')).toBe(true);
      const svg = decodeURIComponent(url.slice(url.indexOf(',') + 1));
      expect(svg).toContain(f.title.toUpperCase());
      expect(svg).toContain(`position ${f.position}`);
    }
    expect(() => placeholderUrl('nonsense')).toThrow();
    expect(placeholderSvg({ name: 'x', title: '<b>&"', position: 1, ring: 'upper' })).not.toContain('<b>');
  });

  it('rejects files without a matching name or that are not images, and degrades without storage', async () => {
    const r = await storeArt([
      new File(['x'], 'notes.png', { type: 'image/png' }),
      new File(['x'], 'dragon.txt', { type: 'text/plain' }),
      new File(['x'], 'sword.png', { type: 'image/png' }), // valid, but no IndexedDB here
    ]);
    expect(r.skipped.map((s) => s.file)).toEqual(['notes.png', 'dragon.txt', 'sword.png']);
    expect(r.stored).toEqual([]);
    expect((await loadArt()).size).toBe(0);
  });
});

describe('pacer', () => {
  it('runs nothing on the first frame, then the elapsed time', () => {
    const p = new Pacer();
    expect(p.advance(1000)).toBe(0);
    expect(p.advance(1016)).toBe(16);
    expect(p.advance(1032, 2)).toBe(32);
  });

  it('caps long gaps and ignores time going backwards', () => {
    const p = new Pacer();
    p.advance(0);
    expect(p.advance(60_000)).toBe(MAX_FRAME_MS);
    expect(p.advance(59_000)).toBe(0);
  });

  it('reset forgets the last frame', () => {
    const p = new Pacer();
    p.advance(0);
    p.reset();
    expect(p.advance(5000)).toBe(0);
  });
});

describe('rom check', () => {
  it('rejects wrong sizes and wrong content', async () => {
    expect((await checkRom(new Uint8Array(10))).ok).toBe(false);
    const r = await checkRom(new Uint8Array(4096));
    expect(r.ok).toBe(false);
    expect(await sha256Hex(new Uint8Array(0))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it.skipIf(!haveRom)('accepts the real ROM', async () => {
    expect((await checkRom(new Uint8Array(readFileSync('roms/darktower.bin')))).ok).toBe(true);
  });

  it('storage helpers degrade gracefully without IndexedDB', async () => {
    expect(await kvGet('x')).toBeUndefined();
    expect(await kvSet('x', 1)).toBe(false);
  });
});

describe.skipIf(!haveRom)('machine snapshots', () => {
  it('restoring a snapshot continues exactly as the original would', () => {
    const a = bootTower({ ram: { seed: 5 } });
    startGame(a, 2);
    a.runMs(777);
    const saved = JSON.parse(JSON.stringify(a.saveState())); // must survive JSON / structured clone
    const b = new DarkTower(new Uint8Array(readFileSync('roms/darktower.bin')));
    b.restoreState(saved);
    for (const m of [a, b]) {
      m.tap('inventory', 120, 50);
      m.runMs(3000);
    }
    expect(b.cpu.saveState()).toEqual(a.cpu.saveState());
    expect(b.drum.saveState()).toEqual(a.drum.saveState());
    expect(b.displayText).toBe(a.displayText);
  });

  it('boots to the level prompt from many different random power-on RAM contents', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const m = bootTower({ ram: { seed } });
      m.runMs(500);
      m.tap('yes', 120, 50);
      const ok = m.runUntil(() => m.displayText === 'L1', 30000);
      expect(ok, `seed ${seed}`).toBe(true);
    }
  });
});
