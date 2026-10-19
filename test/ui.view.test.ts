// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DarkTower } from '../src/machine/darktower.ts';
import type { KeyName } from '../src/machine/keypad.ts';
import { KEY_LAYOUT, TowerView } from '../src/ui/tower-view.ts';
import { haveRom } from './helpers/rig.ts';

describe('tower view (DOM)', () => {
  it('builds 12 labelled buttons and reports presses and releases', () => {
    const root = document.createElement('div');
    const events: string[] = [];
    new TowerView(root, { press: (k) => events.push(`+${k}`), release: (k) => events.push(`-${k}`) });
    const buttons = root.querySelectorAll<HTMLButtonElement>('button.key');
    expect(buttons.length).toBe(12);
    expect(new Set(KEY_LAYOUT.map((k) => k.shortcut)).size).toBe(12);
    const yes = root.querySelector<HTMLButtonElement>('[data-key="yes"]')!;
    expect(yes.getAttribute('aria-label')).toBe('Yes / Buy');
    yes.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    yes.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, cancelable: true }));
    expect(events).toEqual(['+yes', '-yes']);
  });

  it.skipIf(!haveRom)('renders LED segments, lamps and the drum symbol from machine state', () => {
    const root = document.createElement('div');
    const view = new TowerView(root, { press() {}, release() {} });
    const m = new DarkTower(new Uint8Array(readFileSync('roms/darktower.bin')));
    m.runMs(500);
    m.tap('yes', 120, 50);
    m.runUntil(() => m.displayText === '88' && m.lamps.upper, 30000);
    m.runMs(200); // let the persistence settle
    view.update(m, 1000);
    const segs = root.querySelectorAll<SVGPolygonElement>('.seg');
    expect(segs.length).toBe(14);
    expect(root.querySelectorAll('.seg-off').length).toBe(14);
    expect(Array.from(segs).every((s) => Number(s.style.opacity) > 0.5)).toBe(true); // "88": all segments lit
    expect(root.querySelectorAll('.lamp.on').length).toBe(1);
    expect(root.querySelector('.lamp.on')).toBe(root.querySelectorAll('.lamp')[0]);
    expect(root.querySelector('.leds')!.getAttribute('aria-label')).toBe('Display 88');
    const key: KeyName = 'yes';
    view.setPressed(key, true);
    expect(root.querySelector('[data-key="yes"]')!.classList.contains('pressed')).toBe(true);
  });

  it('shows the spinning animation only while the motor runs and drum effects are on', () => {
    const root = document.createElement('div');
    const view = new TowerView(root, { press() {}, release() {} });
    const m = new DarkTower(new Uint8Array(4096)); // blank ROM: nothing runs, we just drive the drum
    const drum = root.querySelector('.drum')!;
    m.drum.motor = true;
    view.update(m, 0);
    expect(drum.classList.contains('spinning')).toBe(true);

    view.setDrumEffects(false);
    view.update(m, 100);
    expect(drum.classList.contains('spinning')).toBe(false);

    view.setDrumEffects(true);
    m.drum.motor = false;
    view.update(m, 200);
    expect(drum.classList.contains('spinning')).toBe(false);
  });

  it('shows the symbol for the lit lamp even with drum effects off', () => {
    const root = document.createElement('div');
    const view = new TowerView(root, { press() {}, release() {} });
    view.setDrumEffects(false);
    const m = new DarkTower(new Uint8Array(4096));
    m.drum.detent = 4;
    m.lamps.update(1 << 7); // upper lamp
    view.update(m, 0);
    expect(root.querySelector('.drum')!.classList.contains('lit')).toBe(true);
    const src = decodeURIComponent(root.querySelector<HTMLImageElement>('.drum-img')!.src);
    expect(src).toContain('DRAGON'); // position 4, upper ring (placeholder, as no art was supplied)
  });

  it('glows when a lamp is lit at the blank position 0 (the start-up lamp check) and shows no picture', () => {
    const root = document.createElement('div');
    const view = new TowerView(root, { press() {}, release() {} });
    const m = new DarkTower(new Uint8Array(4096));
    const drum = root.querySelector('.drum')!;
    m.drum.detent = 0;
    m.lamps.update(1 << 6); // middle lamp
    view.update(m, 0);
    expect(drum.classList.contains('glow')).toBe(true);
    expect(drum.classList.contains('lit')).toBe(false);

    m.lamps.update(0); // lamps off: dark again
    view.update(m, 100);
    expect(drum.classList.contains('glow')).toBe(false);

    m.drum.detent = 3; // a position with film: the symbol, not the glow
    m.lamps.update(1 << 6);
    view.update(m, 200);
    expect(drum.classList.contains('glow')).toBe(false);
    expect(drum.classList.contains('lit')).toBe(true);
  });
});
