// Parses darktower.lst into test/fixtures/rom-map.json.
// Usage: node tools/gen-rom-map.ts [path/to/darktower.lst]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';

export interface RomMapEntry {
  chapter: number;
  page: number;
  pc: number; // 6-bit LFSR program counter value within the page
  addr: number; // absolute ROM byte offset (index into darktower.bin)
  opcode: number;
  line: number; // source line in darktower.asm
  label: string;
  text: string; // mnemonic + operand
}

const LINE = /^(\d):([0-9A-F]):([0-9A-F]{2}) ([0-9A-F]{3}):([0-9A-F]{2}) +(\d+) (.*)$/;

export function parseListing(src: string): RomMapEntry[] {
  const out: RomMapEntry[] = [];
  for (const raw of src.split(/\r?\n/)) {
    const m = LINE.exec(raw);
    if (!m) continue;
    const rest = m[7];
    out.push({
      chapter: +m[1],
      page: Number.parseInt(m[2], 16),
      pc: Number.parseInt(m[3], 16),
      addr: Number.parseInt(m[4], 16),
      opcode: Number.parseInt(m[5], 16),
      line: +m[6],
      label: rest.slice(0, 8).trim(),
      text: rest.slice(8).split(';')[0].trim(),
    });
  }
  return out.sort((a, b) => a.addr - b.addr);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const lst = process.argv[2] ?? `${homedir()}/repos/Dark-Tower/darktower.lst`;
  const entries = parseListing(readFileSync(lst, 'latin1'));
  if (entries.length !== 4096) throw new Error(`expected 4096 entries, got ${entries.length}`);
  mkdirSync('test/fixtures', { recursive: true });
  writeFileSync('test/fixtures/rom-map.json', JSON.stringify(entries) + '\n');
  console.log(`wrote ${entries.length} entries`);
}
