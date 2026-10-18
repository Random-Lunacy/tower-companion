// Prints the SHA-256 of a ROM file and compares it to the known-good value.
// Usage: node tools/checksum.ts [roms/darktower.bin]
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const DARKTOWER_SHA256 = '56ac0ec14aebd8ff4fe2895bf846be3a9a21c155d3367970fd141aa4ad7c2955';

export function sha256(buf: Uint8Array): string {
  return createHash('sha256').update(buf).digest('hex');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2] ?? 'roms/darktower.bin';
  const hash = sha256(readFileSync(file));
  console.log(`${hash}  ${file}`);
  if (hash !== DARKTOWER_SHA256) {
    console.error('MISMATCH: not the known-good Dark Tower ROM');
    process.exit(1);
  }
  console.log('OK');
}
