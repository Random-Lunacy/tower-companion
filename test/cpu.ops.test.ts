import { describe, expect, it } from 'vitest';
import { REV3, REV4 } from '../src/cpu/tms1400.ts';
import { run } from './helpers/rig.ts';

const mem = (c: { ram: Uint8Array }, x: number, y: number) => c.ram[(x << 4) | y];

describe('status-producing instructions', () => {
  it.each([
    ['mnea', 0x00, 5, 5, 0], ['mnea', 0x00, 5, 6, 1],
    ['alem', 0x01, 5, 5, 1], ['alem', 0x01, 6, 5, 0], ['alem', 0x01, 4, 5, 1],
  ])('%s A=%i M=%i', (_n, op, a, m, want) => {
    const c = run([op], (c) => { c.a = a; c.m = m; });
    expect(c.status).toBe(want);
  });

  it('ynea sets status and the status latch', () => {
    expect(run([0x02], (c) => { c.y = 3; c.a = 4; }).statusLatch).toBe(1);
    const c = run([0x02], (c) => { c.y = 4; c.a = 4; c.statusLatch = 1; });
    expect([c.status, c.statusLatch]).toEqual([0, 0]);
  });

  it('amaac / saman / imac / dman carry and borrow', () => {
    let c = run([0x06], (c) => { c.a = 9; c.m = 8; });
    expect([c.a, c.status]).toEqual([1, 1]);
    c = run([0x06], (c) => { c.a = 3; c.m = 4; });
    expect([c.a, c.status]).toEqual([7, 0]);
    c = run([0x3c], (c) => { c.a = 3; c.m = 5; }); // M - A
    expect([c.a, c.status]).toEqual([2, 1]);
    c = run([0x3c], (c) => { c.a = 5; c.m = 3; });
    expect([c.a, c.status]).toEqual([14, 0]);
    c = run([0x3e], (c) => { c.m = 15; });
    expect([c.a, c.status]).toEqual([0, 1]);
    c = run([0x07], (c) => { c.m = 0; });
    expect([c.a, c.status]).toEqual([15, 0]);
    c = run([0x07], (c) => { c.m = 7; });
    expect([c.a, c.status]).toEqual([6, 1]);
  });

  it('cpaiz negates and flags zero', () => {
    let c = run([0x3d], (c) => { c.a = 0; });
    expect([c.a, c.status]).toEqual([0, 1]);
    c = run([0x3d], (c) => { c.a = 3; });
    expect([c.a, c.status]).toEqual([13, 0]);
  });

  it('iyc / dyn', () => {
    let c = run([0x05], (c) => { c.y = 15; });
    expect([c.y, c.status]).toEqual([0, 1]);
    c = run([0x05], (c) => { c.y = 4; });
    expect([c.y, c.status]).toEqual([5, 0]);
    c = run([0x04], (c) => { c.y = 0; });
    expect([c.y, c.status]).toEqual([15, 0]);
    c = run([0x04], (c) => { c.y = 5; });
    expect([c.y, c.status]).toEqual([4, 1]);
  });

  it('mnez / tbit1 / ynec / knez', () => {
    expect(run([0x3f], (c) => { c.m = 0; }).status).toBe(0);
    expect(run([0x3f], (c) => { c.m = 2; }).status).toBe(1);
    expect(run([0x59], (c) => { c.y = REV4[9]; }).status).toBe(0); 
    expect(run([0x0e], (c) => { c.readK = () => 4; }).status).toBe(1);
    expect(run([0x0e]).status).toBe(0);
  });

  it('status defaults back to 1 after a non-testing instruction', () => {
    expect(run([0x00, 0x20], (c) => { c.a = 1; c.m = 1; }).status).toBe(1);
  });
});

describe('operand encodings', () => {
  it('tcy / ldx / tcmiy use bit-reversed constants', () => {
    expect(run([0x41]).y).toBe(8);
    expect(run([0x4c]).y).toBe(3);
    expect(run([0x29]).x).toBe(REV3[1]);
    expect(run([0x29]).x).toBe(4);
    const c = run([0x61], (c) => { c.y = 2; });
    expect([mem(c, 0, 2), c.y]).toEqual([8, 3]);
  });

  it('sbit/rbit/tbit1 map operand to bit with 1 and 2 swapped', () => {
    // opcode low bits 0,1,2,3 -> memory bit 0,2,1,3
    for (const [i, bit] of [[0, 0], [1, 2], [2, 1], [3, 3]]) {
      let c = run([0x30 + i]);
      expect(c.m).toBe(1 << bit);
      c = run([0x34 + i], (c) => { c.m = 15; });
      expect(c.m).toBe(15 & ~(1 << bit));
      c = run([0x38 + i], (c) => { c.m = 1 << bit; });
      expect(c.status).toBe(1);
      c = run([0x38 + i], (c) => { c.m = 15 & ~(1 << bit); });
      expect(c.status).toBe(0);
    }
  });

  it('add-constant family', () => {
    expect(run([0x70], (c) => { c.a = 5; }).a).toBe(6); // iac
    expect(run([0x77], (c) => { c.a = 5; }).a).toBe(4); // dan
    let c = run([0x77], (c) => { c.a = 0; });
    expect([c.a, c.status]).toEqual([15, 0]);
    c = run([0x71], (c) => { c.a = 8; }); // a9aac
    expect([c.a, c.status]).toEqual([1, 1]);
    expect(run([0x7f], (c) => { c.a = 9; }).a).toBe(0); // cla
  });
});

describe('data movement', () => {
  it('xma, tamza, tamdyn, tamiyc, transfers', () => {
    let c = run([0x03], (c) => { c.a = 3; c.m = 9; });
    expect([c.a, c.m]).toEqual([9, 3]);
    c = run([0x26], (c) => { c.a = 7; });
    expect([c.a, c.m]).toEqual([0, 7]);
    c = run([0x24], (c) => { c.a = 6; c.y = 2; });
    expect([mem(c, 0, 2), c.y, c.status]).toEqual([6, 1, 1]);
    c = run([0x25], (c) => { c.a = 6; c.y = 15; });
    expect([mem(c, 0, 15), c.y, c.status]).toEqual([6, 0, 1]);
    expect(run([0x20], (c) => { c.a = 5; }).y).toBe(5);
    expect(run([0x23], (c) => { c.y = 5; }).a).toBe(5);
    expect(run([0x22], (c) => { c.m = 5; }).y).toBe(5);
  });

  it('comx toggles the msb of x', () => {
    expect(run([0x09]).x).toBe(4);
    expect(run([0x09], (c) => { c.x = 5; }).x).toBe(1);
  });
});

describe('I/O', () => {
  it('tka reads K with the current R state', () => {
    const c = run([0x08], (c) => { c.r = 0b100; c.readK = (r) => (r === 0b100 ? 9 : 0); });
    expect(c.a).toBe(9);
  });

  it('setr / rstr address R by Y', () => {
    let c = run([0x0d], (c) => { c.y = 9; });
    expect(c.r).toBe(1 << 9);
    c = run([0x0c], (c) => { c.y = 9; c.r = 0x7ff; });
    expect(c.r).toBe(0x7ff & ~(1 << 9));
  });

  it('tdo drives O through the PLA; SL selects O7', () => {
    let c = run([0x0a], (c) => { c.a = 1; });
    expect(c.o).toBe(0x42); // segments b,c
    c = run([0x0a], (c) => { c.a = 0xf; c.statusLatch = 1; });
    expect(c.o).toBe(0x80);
    c = run([0x0a], (c) => { c.a = 8; });
    expect(c.o).toBe(0x7f);
  });
});

describe('control flow', () => {
  it('br taken / not taken', () => {
    let c = run([0x00, 0x80 | 0x15], (c) => { c.a = 1; c.m = 2; }); // mnea true -> branch
    expect(c.address).toBe((0xf << 6) | 0x15);
    c = run([0x00, 0x80 | 0x15], (c) => { c.a = 2; c.m = 2; }); // mnea false -> falls through
    expect(c.address).toBe((0xf << 6) | 0x03);
  });

  it('ldp + br changes page; tpc + ldp + br changes chapter', () => {
    let c = run([0x1e /* ldp 7 */, 0x80 | 3]);
    expect([c.pa, c.ca, c.pc]).toEqual([7, 0, 3]);
    c = run([0x1c /* ldp 3 */, 0x0b /* tpc */, 0x1e /* ldp 7 */, 0x80 | 3]);
    expect([c.ca, c.pa, c.pc]).toEqual([3, 7, 3]);
  });

  it('a not-taken br keeps the page buffer', () => {
    const c = run([0x1e, 0x00, 0x80 | 3], (c) => { c.a = 1; c.m = 1; });
    expect(c.pb).toBe(7);
    expect(c.pa).toBe(0xf);
  });

  it('call/retn nest three deep and restore page and chapter', () => {
    const c = run([0x1e /* ldp 7 */, 0xc0 | 9]);
    expect([c.pa, c.pc, c.depth]).toEqual([7, 9, 1]);
    // put a RETN at the call target and run it
    c.rom[(7 << 6) | 9] = 0x0f;
    c.step();
    expect([c.pa, c.pb, c.ca, c.cb, c.depth]).toEqual([0xf, 0xf, 0, 0, 0]);
    expect(c.pc).toBe(0x03); // instruction after the call
  });

  it('counts stack overflow and underflow', () => {
    const c = run([]);
    c.rom[0x3c0] = 0xc0 | 0; // call to itself
    for (let i = 0; i < 4; i++) c.step();
    expect([c.depth, c.stackOverflows]).toEqual([3, 1]);
    const d = run([0x0f]);
    expect(d.stackUnderflows).toBe(1);
  });
});
