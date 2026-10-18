import { existsSync, readFileSync } from 'node:fs';
import { NEXT_PC, Tms1400 } from '../../src/cpu/tms1400.ts';
import type { RomMapEntry } from '../../tools/gen-rom-map.ts';

export const ROM_PATH = 'roms/darktower.bin';
export const haveRom = existsSync(ROM_PATH);
/**
 * The assembler listing (darktower.lst) is a disassembly of the ROM, so its derived map is never
 * committed: generate it locally with `node tools/gen-rom-map.ts <path to darktower.lst>`. Tests that
 * check the CPU against the listing skip when it is absent.
 */
export const LISTING_MAP_PATH = 'test/fixtures/rom-map.json';
export const haveListing = existsSync(LISTING_MAP_PATH);
export const romMap: RomMapEntry[] = haveListing ? JSON.parse(readFileSync(LISTING_MAP_PATH, 'utf8')) : [];
export const labelAddr = new Map(romMap.filter((e) => e.label).map((e) => [e.label, e.addr]));

/** Keypad matrix: key name -> [R column bit, K row bit]. From the pinout file. */
export const KEYS: Record<string, [number, number]> = {
  darktower: [2, 1], yes: [2, 2], haggle: [2, 4], tomb: [2, 8],
  frontier: [1, 1], repeat: [1, 2], bazaar: [1, 4], move: [1, 8],
  inventory: [0, 1], no: [0, 2], clear: [0, 4], sanctuary: [0, 8],
};

/** A small CPU with the ROM at 0x3C0 chain filled by `prog` (for unit tests). */
export function cpuWith(prog: number[]): Tms1400 {
  const cpu = new Tms1400();
  let pc = 0;
  for (const op of prog) {
    cpu.rom[(0xf << 6) | pc] = op;
    pc = NEXT_PC[pc];
  }
  return cpu;
}

/** Runs the whole of `prog` (straight-line) and returns the cpu. */
export function run(prog: number[], init?: (c: Tms1400) => void): Tms1400 {
  const cpu = cpuWith(prog);
  init?.(cpu);
  for (let i = 0; i < prog.length; i++) cpu.step();
  return cpu;
}

/** Checks every taken BR/CALL against the listing label and every RETN against the matching CALL. */
export class FlowChecker {
  readonly mismatches: string[] = [];
  notTakenCalls = 0;
  readonly visited = new Set<number>();
  private readonly shadow: number[] = [];

  /** Executes one instruction on `cpu` and checks it. */
  step(cpu: Tms1400, doStep: () => void = () => cpu.step()): void {
    const addr = cpu.address;
    const op = cpu.rom[addr];
    const taken = cpu.status === 1;
    this.visited.add(addr);
    doStep();
    if (!haveListing) return; // nothing to check against
    if (op >= 0x80 && taken) {
      const want = labelAddr.get(romMap[addr].text.split(/\s+/)[1]);
      if (want !== cpu.address)
        this.mismatches.push(`${addr.toString(16)}: ${romMap[addr].text} -> ${cpu.address.toString(16)} (label ${want?.toString(16)})`);
      if (op >= 0xc0) this.shadow.push((addr & ~63) | NEXT_PC[addr & 63]);
    } else if (op >= 0xc0) this.notTakenCalls++;
    if (op === 0x0f) {
      const want = this.shadow.pop();
      if (want !== cpu.address) this.mismatches.push(`${addr.toString(16)}: retn -> ${cpu.address.toString(16)}, expected ${want?.toString(16)}`);
    }
  }
}

export interface Rig {
  cpu: Tms1400;
  held: Set<string>;
  /** Instructions between sensor edges while the motor (R9) is on and the sensor (R8) is enabled. */
  sensorPeriod: number;
  mismatches: string[];
  notTakenCalls: number;
  /** Runs n instructions with runtime branch-target / return-address checking. */
  run(n: number, breakAt?: number): boolean;
}

export function makeRig(): Rig {
  const cpu = new Tms1400(new Uint8Array(readFileSync(ROM_PATH)));
  const held = new Set<string>();
  const checker = new FlowChecker();
  const rig: Rig = { cpu, held, sensorPeriod: 150, mismatches: checker.mismatches, notTakenCalls: 0, run };
  let sensor = 0;
  let sensorTimer = 0;

  cpu.readK = (r) => {
    let k = 0;
    for (const name of held) {
      const [col, row] = KEYS[name];
      if (r & (1 << col)) k |= row;
    }
    if (r & (1 << 8) && sensor) k |= 8; // R8 enables the rotation sensor on K8
    return k;
  };

  function run(n: number, breakAt?: number): boolean {
    for (let i = 0; i < n; i++) {
      if (cpu.address === breakAt) return true;
      if (cpu.r & (1 << 9) && ++sensorTimer >= rig.sensorPeriod) {
        sensor ^= 1;
        sensorTimer = 0;
      }
      checker.step(cpu);
      rig.notTakenCalls = checker.notTakenCalls;
    }
    return cpu.address === breakAt;
  }
  return rig;
}
