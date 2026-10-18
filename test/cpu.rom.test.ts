import { describe, expect, it } from 'vitest';
import { haveListing, haveRom, makeRig, Rig } from './helpers/rig.ts';

const ram = (rig: Rig, x: number, y: number) => rig.cpu.ram[(x << 4) | y];

function callRoutine(rig: Rig, addr: number): void {
  const c = rig.cpu;
  c.ca = c.cb = addr >> 10;
  c.pa = c.pb = (addr >> 6) & 15;
  c.pc = addr & 63;
  c.status = 1;
  c.depth = 0;
  for (let i = 0; i < 10000; i++) {
    if (c.rom[c.address] === 0x0f && c.depth === 0) return void c.step();
    c.step();
  }
  throw new Error('routine did not return');
}

describe.skipIf(!haveRom)('real ROM', () => {
  it('AD2B10 adds two BCD numbers (README vector)', () => {
    const rig = makeRig();
    const set = (x: number, ys: number[]) => ys.forEach((v, i) => (rig.cpu.ram[(x << 4) | (i + 1)] = v));
    set(4, [1, 9]);
    set(5, [2, 2]);
    callRoutine(rig, 0x100);
    expect([ram(rig, 5, 0), ram(rig, 5, 1), ram(rig, 5, 2)]).toEqual([0, 4, 1]);
    expect(ram(rig, 4, 0)).toBe(0);
  });

  it('boots, takes a keypress at PROMPT, and reaches the ROTDRUM call with the documented RAM init', () => {
    const rig = makeRig();
    // INIT waits for the keys to be released, then PROMPT waits for a key: alternate released/held.
    let atRotdrumCall = false;
    for (let slice = 0; slice < 400 && !atRotdrumCall; slice++) {
      rig.held.clear();
      if (Math.floor(slice / 5) % 2 === 1) rig.held.add('yes');
      atRotdrumCall = rig.run(2000, 0x3cb);
    }
    expect(atRotdrumCall).toBe(true);
    expect([ram(rig, 0, 0), ram(rig, 1, 0), ram(rig, 2, 0)]).toEqual([8, 15, 15]); // listing lines 1373-1379
    expect(rig.cpu.depth).toBe(0);
  });

  it.skipIf(!haveListing)('runs 1M instructions with every taken BR/CALL hitting its listing label and every RETN returning correctly', () => {
    // Beyond the ROTDRUM call this stub rig has no drum model; the full-machine version is in machine.scenarios.test.ts.
    const rig = makeRig();
    for (let slice = 0; slice < 200; slice++) {
      rig.held.clear();
      if (Math.floor(slice / 5) % 2 === 1) rig.held.add('yes');
      rig.run(5000);
    }
    expect(rig.mismatches.slice(0, 5)).toEqual([]);
    expect(rig.cpu.stackOverflows).toBe(0);
    expect(rig.cpu.stackUnderflows).toBe(0);
  });
});
