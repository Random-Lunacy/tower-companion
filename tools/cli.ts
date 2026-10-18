// Headless harness: boot the ROM and drive it with scripted commands.
//
//   node tools/cli.ts [--rom roms/darktower.bin] [--seed N] <command>...
//
// Commands (quote each one):  "run <ms>"  "tap <key> [holdMs]"  "press <key>"  "release <key>"
//                             "until <text> [maxMs]" (display text)  "state"  "ram <x>"
// Keys: yes haggle tomb darktower repeat bazaar move frontier no clear sanctuary inventory

import { readFileSync } from 'node:fs';
import { DarkTower } from '../src/machine/darktower.ts';
import { KEY_NAMES, type KeyName } from '../src/machine/keypad.ts';

export function stateLine(m: DarkTower): string {
  const ms = Math.round(m.cpu.cycles / m.cyclesPerMs);
  return `t=${ms}ms display="${m.displayText}" lamps=${m.lamps.text} drum=${m.drum.detent}${m.drum.motor ? '*' : ''} speakerEdges=${m.speaker.edges.length} addr=${m.cpu.address.toString(16)}`;
}

function parseKey(s: string | undefined): KeyName {
  if (!KEY_NAMES.includes(s as KeyName)) throw new Error(`unknown key "${s}"`);
  return s as KeyName;
}

export function execute(m: DarkTower, command: string, out: (line: string) => void): void {
  const [cmd, a, b] = command.trim().split(/\s+/);
  switch (cmd) {
    case 'run': m.runMs(Number(a)); break;
    case 'tap': m.tap(parseKey(a), b ? Number(b) : 100); break;
    case 'press': m.keypad.press(parseKey(a)); break;
    case 'release': m.keypad.release(parseKey(a)); break;
    case 'until': {
      const want = command.trim().slice(6).replace(/\s+\d+$/, '').replace(/^"|"$/g, '');
      const max = /\s(\d+)$/.test(command.trim()) ? Number(command.trim().split(/\s+/).pop()) : 20000;
      const ok = m.runUntil(() => m.displayText === want, max);
      out(`until "${want}": ${ok ? 'reached' : 'TIMEOUT'}`);
      break;
    }
    case 'ram': {
      const x = Number(a);
      out(`ram ${x}: ` + Array.from(m.cpu.ram.slice(x << 4, (x + 1) * 16), (v) => v.toString(16).toUpperCase()).join(' '));
      break;
    }
    case 'state': break;
    default: throw new Error(`unknown command "${cmd}"`);
  }
  out(stateLine(m));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  let romPath = 'roms/darktower.bin';
  let seed: number | undefined;
  while (args[0]?.startsWith('--')) {
    const flag = args.shift();
    if (flag === '--rom') romPath = args.shift()!;
    else if (flag === '--seed') seed = Number(args.shift());
    else throw new Error(`unknown flag ${flag}`);
  }
  const m = new DarkTower(new Uint8Array(readFileSync(romPath)), { ram: seed === undefined ? 'zero' : { seed } });
  for (const c of args) {
    console.log(`> ${c}`);
    execute(m, c, console.log);
  }
}
