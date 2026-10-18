// Mnemonic decoder matching the syntax of darktower.lst (used for tests and debugging).
import { REV2, REV3, REV4 } from './tms1400.ts';

const SIMPLE: Record<number, string> = {
  0x00: 'mnea', 0x01: 'alem', 0x02: 'ynea', 0x03: 'xma', 0x04: 'dyn', 0x05: 'iyc', 0x06: 'amaac', 0x07: 'dman',
  0x08: 'tka', 0x09: 'comx', 0x0a: 'tdo', 0x0b: 'tpc', 0x0c: 'rstr', 0x0d: 'setr', 0x0e: 'knez', 0x0f: 'retn',
  0x20: 'tay', 0x21: 'tma', 0x22: 'tmy', 0x23: 'tya', 0x24: 'tamdyn', 0x25: 'tamiyc', 0x26: 'tamza', 0x27: 'tam',
  0x3c: 'saman', 0x3d: 'cpaiz', 0x3e: 'imac', 0x3f: 'mnez', 0x70: 'iac', 0x77: 'dan', 0x7f: 'cla',
};

/** Returns e.g. "tcy   8", "a9aac", or "br    <6-bit target>" (branch targets are not resolved to labels). */
export function disassemble(op: number): string {
  const simple = SIMPLE[op];
  if (simple) return simple;
  if (op >= 0xc0) return `call  ${op & 0x3f}`;
  if (op >= 0x80) return `br    ${op & 0x3f}`;
  const n = op & 15;
  switch (op >> 4) {
    case 0x1: return `ldp   ${REV4[n]}`;
    case 0x2: return `ldx   ${REV3[op & 7]}`;
    case 0x3: return `${['sbit ', 'rbit ', 'tbit1'][((op - 0x30) >> 2)]} ${REV2[op & 3]}`;
    case 0x4: return `tcy   ${REV4[n]}`;
    case 0x5: return `ynec  ${REV4[n]}`;
    case 0x6: return `tcmiy ${REV4[n]}`;
    case 0x7: return `a${REV4[n] + 1}aac`;
    default: return `??? ${op.toString(16)}`;
  }
}
