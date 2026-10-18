import { readFileSync } from 'node:fs';
import { DarkTower, type MachineOptions } from '../../src/machine/darktower.ts';
import type { KeyName } from '../../src/machine/keypad.ts';

export function bootTower(opts?: MachineOptions): DarkTower {
  return new DarkTower(new Uint8Array(readFileSync('roms/darktower.bin')), opts);
}

/** Run until the display (with persistence) shows `text`; throws on timeout. */
export function waitText(m: DarkTower, text: string, maxMs = 20000): void {
  if (!m.runUntil(() => m.displayText === text, maxMs))
    throw new Error(`timed out waiting for "${text}" (display "${m.displayText}", lamps ${m.lamps.text}, addr ${m.cpu.address.toString(16)})`);
}

export function tapAndWait(m: DarkTower, key: KeyName, text: string, maxMs = 20000): void {
  m.runMs(300); // the prompt shows up before the ROM is scanning the keypad again
  m.tap(key, 120, 50);
  waitText(m, text, maxMs);
}

/** Power on, press a key at the "--" prompt, ride through the intro, and select level/players. */
export function startGame(m: DarkTower, players = 2): void {
  m.runMs(500);
  m.tap('yes', 120, 50);
  waitText(m, 'L1', 30000);
  tapAndWait(m, 'yes', 'P1');
  for (let p = 2; p <= players; p++) tapAndWait(m, 'no', `P${p}`);
  m.runMs(300);
  m.tap('yes', 120, 50);
  waitText(m, ' 1', 60000);
  m.runMs(300); // first player's turn, after the start-of-game tune
}

export function ram(m: DarkTower, x: number, y: number): number {
  return m.cpu.ram[(x << 4) | y];
}
