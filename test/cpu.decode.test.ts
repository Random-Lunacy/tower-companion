import { describe, expect, it } from 'vitest';
import { disassemble } from '../src/cpu/disasm.ts';
import { NEXT_PC } from '../src/cpu/tms1400.ts';
import { haveListing, labelAddr as labels, romMap as map } from './helpers/rig.ts';
const norm = (s: string) => s.trim().split(/\s+/).join(' ');

describe('decoder', () => {
  it('decodes every opcode', () => {
    for (let op = 0; op < 256; op++) expect(disassemble(op), op.toString(16)).not.toContain('???');
  });

  it('the program counter chain visits all 64 values and returns to 0', () => {
    let pc = 0;
    const seen = new Set<number>();
    for (let i = 0; i < 64; i++) {
      seen.add(pc);
      pc = NEXT_PC[pc];
    }
    expect([seen.size, pc]).toEqual([64, 0]);
  });
});

describe.skipIf(!haveListing)('decoder vs listing (needs the local listing map)', () => {
  it('reproduces every mnemonic and operand in darktower.lst', () => {
    const bad: string[] = [];
    for (const e of map) {
      let want = norm(e.text);
      let got = norm(disassemble(e.opcode));
      if (e.opcode >= 0x80) {
        const [mn, label] = want.split(' ');
        const target = labels.get(label);
        if (target === undefined) bad.push(`${e.addr.toString(16)}: unknown label ${label}`);
        else if ((target & 0x3f) !== (e.opcode & 0x3f)) bad.push(`${e.addr.toString(16)}: label ${label} low bits != opcode`);
        want = mn;
        got = got.split(' ')[0];
      }
      if (want !== got) bad.push(`${e.addr.toString(16)}: listing "${want}" vs decoder "${got}"`);
    }
    expect(bad).toEqual([]);
  });

  it('PC sequence follows the NEXT_PC chain on every page', () => {
    for (let page = 0; page < 64; page++) {
      const entries = map.filter((e) => e.addr >> 6 === page);
      let pc = 0;
      const seen = new Set<number>();
      for (let i = 0; i < 64; i++) {
        seen.add(pc);
        pc = NEXT_PC[pc];
      }
      expect(seen.size).toBe(64);
      expect(pc).toBe(0);
      // listing order within a page is the NEXT_PC chain from pc 0
      let want = 0;
      for (const e of entries.sort((a, b) => a.line - b.line)) {
        expect(e.pc, `page ${page} line ${e.line}`).toBe(want);
        want = NEXT_PC[want];
      }
    }
  });
});
