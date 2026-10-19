// TMS1400 core: 4096x8 ROM, 128x4 RAM (X 3 bits, Y 4 bits), 3-level call stack.
// No Node/DOM dependencies; keep it portable (it could be ported to C for a hardware replacement, see docs/PLAN.md).

import { plaOutput } from './pla.ts';

/** The program counter is a 6-bit LFSR; this gives the successor of each PC value. */
export const NEXT_PC: Uint8Array = Uint8Array.from([
  0x01, 0x03, 0x05, 0x07, 0x09, 0x0b, 0x0d, 0x0f, 0x11, 0x13, 0x15, 0x17, 0x19, 0x1b, 0x1d, 0x1f,
  0x20, 0x22, 0x24, 0x26, 0x28, 0x2a, 0x2c, 0x2e, 0x30, 0x32, 0x34, 0x36, 0x38, 0x3a, 0x3c, 0x3f,
  0x00, 0x02, 0x04, 0x06, 0x08, 0x0a, 0x0c, 0x0e, 0x10, 0x12, 0x14, 0x16, 0x18, 0x1a, 0x1c, 0x1e,
  0x21, 0x23, 0x25, 0x27, 0x29, 0x2b, 0x2d, 0x2f, 0x31, 0x33, 0x35, 0x37, 0x39, 0x3b, 0x3d, 0x3e,
]);

export const REV4 = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15];
export const REV3 = [0, 4, 2, 6, 1, 5, 3, 7];
export const REV2 = [0, 2, 1, 3];

const STACK_LEVELS = 3;

/** Everything except the ROM; plain JSON-friendly data. */
export interface CpuState {
  a: number; x: number; y: number; status: number; statusLatch: number;
  pc: number; pa: number; pb: number; ca: number; cb: number; r: number; o: number;
  ram: number[];
  stack: { pc: number[]; pa: number[]; ca: number[]; sp: number; depth: number };
  cycles: number;
}

export class Tms1400 {
  readonly rom = new Uint8Array(4096);
  readonly ram = new Uint8Array(128); // index (x << 4) | y

  a = 0;
  x = 0;
  y = 0;
  status = 1; // result of the previous instruction, consumed by BR/CALL
  statusLatch = 0;
  pc = 0; // raw LFSR value
  pa = 0xf;
  pb = 0xf;
  ca = 0;
  cb = 0;
  r = 0; // 11 R latches
  o = 0; // 8 O latches

  // Subroutine stack (return pc, page, chapter), as a 3-deep ring.
  private readonly stPc = new Uint8Array(STACK_LEVELS);
  private readonly stPa = new Uint8Array(STACK_LEVELS);
  private readonly stCa = new Uint8Array(STACK_LEVELS);
  private sp = 0;
  /** Current call depth; diagnostic only (overflow/underflow are counted, execution wraps). */
  depth = 0;
  stackOverflows = 0;
  stackUnderflows = 0;

  cycles = 0;

  /** K inputs (4 bits), sampled with the current R latch state. */
  readK: (r: number) => number = () => 0;
  /** Called after the O or R latches change. */
  onOutput: (() => void) | null = null;

  constructor(rom?: Uint8Array) {
    if (rom) this.load(rom);
  }

  load(rom: Uint8Array): void {
    if (rom.length !== 4096) throw new Error(`ROM must be 4096 bytes, got ${rom.length}`);
    this.rom.set(rom);
  }

  reset(): void {
    this.ram.fill(0);
    this.a = this.x = this.y = 0;
    this.status = 1;
    this.statusLatch = 0;
    this.pc = 0;
    this.pa = this.pb = 0xf;
    this.ca = this.cb = 0;
    this.r = this.o = 0;
    this.sp = this.depth = 0;
    this.stackOverflows = this.stackUnderflows = 0;
    this.cycles = 0;
  }

  saveState(): CpuState {
    return {
      a: this.a, x: this.x, y: this.y, status: this.status, statusLatch: this.statusLatch,
      pc: this.pc, pa: this.pa, pb: this.pb, ca: this.ca, cb: this.cb, r: this.r, o: this.o,
      ram: Array.from(this.ram),
      stack: { pc: Array.from(this.stPc), pa: Array.from(this.stPa), ca: Array.from(this.stCa), sp: this.sp, depth: this.depth },
      cycles: this.cycles,
    };
  }

  restoreState(s: CpuState): void {
    this.a = s.a; this.x = s.x; this.y = s.y; this.status = s.status; this.statusLatch = s.statusLatch;
    this.pc = s.pc; this.pa = s.pa; this.pb = s.pb; this.ca = s.ca; this.cb = s.cb; this.r = s.r; this.o = s.o;
    this.ram.set(s.ram);
    this.stPc.set(s.stack.pc); this.stPa.set(s.stack.pa); this.stCa.set(s.stack.ca);
    this.sp = s.stack.sp; this.depth = s.stack.depth;
    this.cycles = s.cycles;
  }

  /** Absolute ROM address of the next instruction. */
  get address(): number {
    return (this.ca << 10) | (this.pa << 6) | this.pc;
  }

  get m(): number {
    return this.ram[(this.x << 4) | this.y];
  }
  set m(v: number) {
    this.ram[(this.x << 4) | this.y] = v & 15;
  }

  /** Execute one instruction. Returns the absolute address that was executed. */
  step(): number {
    const addr = this.address;
    const op = this.rom[addr];
    const s = this.status;
    let next = 1; // status produced for the following instruction
    const pcNext = NEXT_PC[this.pc];
    this.cycles++;

    if (op >= 0xc0) {
      // CALL
      if (s) {
        this.push(pcNext, this.pa, this.ca);
        this.pa = this.pb;
        this.ca = this.cb;
        this.pc = op & 0x3f;
      } else this.pc = pcNext;
      this.status = 1;
      return addr;
    }
    if (op >= 0x80) {
      // BR
      if (s) {
        this.pa = this.pb;
        this.ca = this.cb;
        this.pc = op & 0x3f;
      } else this.pc = pcNext;
      this.status = 1;
      return addr;
    }

    this.pc = pcNext;
    switch (op >> 4) {
      case 0x0:
        next = this.misc(op);
        break;
      case 0x1: // LDP
        this.pb = REV4[op & 15];
        break;
      case 0x2:
        next = op < 0x28 ? this.transfer(op) : (this.x = REV3[op & 7], 1);
        break;
      case 0x3:
        next = this.memory(op);
        break;
      case 0x4: // TCY
        this.y = REV4[op & 15];
        break;
      case 0x5: // YNEC
        next = this.y !== REV4[op & 15] ? 1 : 0;
        break;
      case 0x6: // TCMIY
        this.m = REV4[op & 15];
        this.y = (this.y + 1) & 15;
        break;
      default: {
        // 0x70-0x7E: add constant to A (status = carry); 0x7F: CLA
        if (op === 0x7f) this.a = 0;
        else {
          const sum = this.a + ((REV4[op & 15] + 1) & 15);
          this.a = sum & 15;
          next = sum > 15 ? 1 : 0;
        }
      }
    }
    this.status = next;
    return addr;
  }

  private misc(op: number): number {
    const m = this.m;
    switch (op) {
      case 0x00: return m !== this.a ? 1 : 0; // MNEA
      case 0x01: return this.a <= m ? 1 : 0; // ALEM
      case 0x02: // YNEA
        this.statusLatch = this.y !== this.a ? 1 : 0;
        return this.statusLatch;
      case 0x03: // XMA
        this.m = this.a;
        this.a = m;
        return 1;
      case 0x04: { // DYN
        const y = this.y;
        this.y = (y - 1) & 15;
        return y !== 0 ? 1 : 0;
      }
      case 0x05: { // IYC
        const y = this.y;
        this.y = (y + 1) & 15;
        return y === 15 ? 1 : 0;
      }
      case 0x06: { // AMAAC
        const sum = this.a + m;
        this.a = sum & 15;
        return sum > 15 ? 1 : 0;
      }
      case 0x07: // DMAN
        this.a = (m - 1) & 15;
        return m !== 0 ? 1 : 0;
      case 0x08: // TKA
        this.a = this.readK(this.r) & 15;
        return 1;
      case 0x09: // COMX
        this.x ^= 4;
        return 1;
      case 0x0a: // TDO
        this.o = plaOutput(this.a, this.statusLatch);
        this.onOutput?.();
        return 1;
      case 0x0b: // TPC
        this.cb = this.pb & 3;
        return 1;
      case 0x0c: // RSTR
        this.r &= ~(1 << this.y);
        this.onOutput?.();
        return 1;
      case 0x0d: // SETR
        this.r |= (1 << this.y) & 0x7ff;
        this.onOutput?.();
        return 1;
      case 0x0e: // KNEZ
        return (this.readK(this.r) & 15) !== 0 ? 1 : 0;
      case 0x0f: // RETN
        this.pop();
        return 1;
      default:
        throw new Error(`undefined opcode ${op.toString(16)} at ${this.address.toString(16)}`);
    }
  }

  private transfer(op: number): number {
    switch (op) {
      case 0x20: this.y = this.a; return 1; // TAY
      case 0x21: this.a = this.m; return 1; // TMA
      case 0x22: this.y = this.m; return 1; // TMY
      case 0x23: this.a = this.y; return 1; // TYA
      case 0x24: { // TAMDYN
        this.m = this.a;
        const y = this.y;
        this.y = (y - 1) & 15;
        return y !== 0 ? 1 : 0;
      }
      case 0x25: { // TAMIYC
        this.m = this.a;
        const y = this.y;
        this.y = (y + 1) & 15;
        return y === 15 ? 1 : 0;
      }
      case 0x26: this.m = this.a; this.a = 0; return 1; // TAMZA
      case 0x27: this.m = this.a; return 1; // TAM
      default:
        throw new Error(`undefined opcode ${op.toString(16)}`);
    }
  }

  private memory(op: number): number {
    const m = this.m;
    if (op < 0x34) { // SBIT
      this.m = m | (1 << REV2[op & 3]);
      return 1;
    }
    if (op < 0x38) { // RBIT
      this.m = m & ~(1 << REV2[op & 3]);
      return 1;
    }
    if (op < 0x3c) return (m >> REV2[op & 3]) & 1; // TBIT1
    switch (op) {
      case 0x3c: { // SAMAN
        const d = m - this.a;
        this.a = d & 15;
        return d >= 0 ? 1 : 0;
      }
      case 0x3d: // CPAIZ
        this.a = -this.a & 15;
        return this.a === 0 ? 1 : 0;
      case 0x3e: { // IMAC
        this.a = (m + 1) & 15;
        return m === 15 ? 1 : 0;
      }
      default: // 0x3f MNEZ
        return m !== 0 ? 1 : 0;
    }
  }

  private push(pc: number, pa: number, ca: number): void {
    if (this.depth >= STACK_LEVELS) this.stackOverflows++;
    else this.depth++;
    this.sp = (this.sp + 1) % STACK_LEVELS;
    this.stPc[this.sp] = pc;
    this.stPa[this.sp] = pa;
    this.stCa[this.sp] = ca;
  }

  private pop(): void {
    if (this.depth === 0) this.stackUnderflows++;
    else this.depth--;
    this.pc = this.stPc[this.sp];
    this.pa = this.pb = this.stPa[this.sp];
    this.ca = this.cb = this.stCa[this.sp];
    this.sp = (this.sp + STACK_LEVELS - 1) % STACK_LEVELS;
  }
}
