// The tower's face: drum window, two LED digits, three lamps and the 12-button keypad.
// Pure DOM, no framework. `update()` is cheap and is called every animation frame.

import type { DarkTower } from '../machine/darktower.ts';
import type { KeyName } from '../machine/keypad.ts';
import { drumFrame, ALL_FRAMES } from './drum-frames.ts';
import { placeholderUrl } from './placeholders.ts';

export const KEY_LAYOUT: ReadonlyArray<{ key: KeyName; label: string; shortcut: string }> = [
  { key: 'yes', label: 'Yes / Buy', shortcut: 'Y' },
  { key: 'repeat', label: 'Repeat', shortcut: 'R' },
  { key: 'no', label: 'No / End', shortcut: 'N' },
  { key: 'haggle', label: 'Haggle', shortcut: 'H' },
  { key: 'bazaar', label: 'Bazaar', shortcut: 'B' },
  { key: 'clear', label: 'Clear', shortcut: 'C' },
  { key: 'tomb', label: 'Tomb / Ruin', shortcut: 'T' },
  { key: 'move', label: 'Move', shortcut: 'M' },
  { key: 'sanctuary', label: 'Sanctuary / Citadel', shortcut: 'S' },
  { key: 'darktower', label: 'Dark Tower', shortcut: 'D' },
  { key: 'frontier', label: 'Frontier', shortcut: 'F' },
  { key: 'inventory', label: 'Inventory', shortcut: 'I' },
];

/** O-latch bit -> segment polygon (bit 0 = G, 1 = C, 2 = D, 3 = E, 4 = F, 5 = A, 6 = B). */
const SEGMENT_POINTS: Record<number, string> = {
  5: '12,4 48,4 42,10 18,10', // a
  6: '50,6 50,46 44,40 44,12', // b
  1: '50,54 50,94 44,88 44,60', // c
  2: '12,96 48,96 42,90 18,90', // d
  3: '10,54 10,94 16,88 16,60', // e
  4: '10,6 10,46 16,40 16,12', // f
  0: '13,50 18,45 42,45 47,50 42,55 18,55', // g
};
const SVG_NS = 'http://www.w3.org/2000/svg';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

export interface KeyHandlers {
  press(key: KeyName): void;
  release(key: KeyName): void;
}

export class TowerView {
  private readonly segments: SVGPolygonElement[][] = [[], []];
  private readonly lampEls: Record<'upper' | 'middle' | 'lower', HTMLElement>;
  private readonly drumImg: HTMLImageElement;
  private readonly drumEl: HTMLElement;
  private readonly displayEl: HTMLElement;
  private readonly keyEls = new Map<KeyName, HTMLButtonElement>();
  private lastFrame: string | null | undefined;
  private art = new Map<string, string>();
  private drumEffects = true;
  private lastLabel = '';
  private lastLabelAt = 0;

  constructor(root: HTMLElement, handlers: KeyHandlers) {
    const tower = el('section', 'tower');
    tower.setAttribute('aria-label', 'Tower');

    // drum window
    this.drumEl = el('div', 'drum');
    this.drumImg = el('img', 'drum-img');
    this.drumImg.alt = '';
    this.drumEl.append(this.drumImg, el('div', 'drum-shade'));

    // lamps, one per ring
    const lamps = el('div', 'lamps');
    this.lampEls = { upper: el('span', 'lamp'), middle: el('span', 'lamp'), lower: el('span', 'lamp') };
    for (const [name, lamp] of Object.entries(this.lampEls)) lamp.title = `${name} lamp`;
    lamps.append(this.lampEls.upper, this.lampEls.middle, this.lampEls.lower);

    const window_ = el('div', 'window');
    window_.append(lamps, this.drumEl);

    // LEDs
    this.displayEl = el('div', 'leds');
    this.displayEl.setAttribute('role', 'img');
    for (let d = 0; d < 2; d++) {
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 60 100');
      svg.setAttribute('class', 'led');
      svg.setAttribute('aria-hidden', 'true');
      for (let bit = 0; bit < 7; bit++) {
        const ghost = document.createElementNS(SVG_NS, 'polygon'); // the unlit segment, faintly visible
        ghost.setAttribute('points', SEGMENT_POINTS[bit]);
        ghost.setAttribute('class', 'seg-off');
        svg.appendChild(ghost);
        const poly = document.createElementNS(SVG_NS, 'polygon');
        poly.setAttribute('points', SEGMENT_POINTS[bit]);
        poly.setAttribute('class', 'seg');
        svg.appendChild(poly);
        this.segments[d][bit] = poly;
      }
      this.displayEl.appendChild(svg);
    }

    // keypad
    const pad = el('div', 'keypad');
    for (const { key, label, shortcut } of KEY_LAYOUT) {
      const b = el('button', 'key');
      b.type = 'button';
      b.dataset.key = key;
      b.setAttribute('aria-label', label);
      b.append(el('span', 'key-label', label), el('kbd', 'key-hint', shortcut));
      const down = (e: PointerEvent) => {
        e.preventDefault();
        b.setPointerCapture?.(e.pointerId);
        handlers.press(key);
      };
      const up = (e: PointerEvent) => {
        e.preventDefault();
        handlers.release(key);
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      pad.appendChild(b);
      this.keyEls.set(key, b);
    }

    tower.append(window_, this.displayEl, pad);
    root.appendChild(tower);

    // a user image that fails to decode falls back to the generated placeholder
    this.drumImg.addEventListener('error', () => {
      if (this.lastFrame && this.drumImg.src !== placeholderUrl(this.lastFrame)) this.drumImg.src = placeholderUrl(this.lastFrame);
    });
    this.preload();
  }

  private frameUrl(name: string): string {
    return this.art.get(name) ?? placeholderUrl(name);
  }

  /** Preload so symbol changes never flash. */
  private preload(): void {
    for (const name of ALL_FRAMES) new Image().src = this.frameUrl(name);
  }

  /** Show the spinning animation while the drum turns (off: the symbol just changes). */
  setDrumEffects(on: boolean): void {
    this.drumEffects = on;
  }

  /** Use these user-supplied images (frame name -> URL); other frames show placeholders. */
  setArt(urls: Map<string, string>): void {
    this.art = urls;
    this.lastFrame = undefined; // force the current symbol to refresh
    this.preload();
  }

  setPressed(key: KeyName, pressed: boolean): void {
    this.keyEls.get(key)?.classList.toggle('pressed', pressed);
  }

  update(m: DarkTower, nowMs: number): void {
    const cycle = m.cpu.cycles;
    for (let d = 0; d < 2; d++) {
      m.display.litSegments(d, cycle); // integrates brightness up to "now"
      const b = m.display.brightness[d];
      for (let bit = 0; bit < 7; bit++) {
        // a steadily multiplexed digit sits near 50% duty; scale so it reads fully lit, and
        // sharpen so the brief fade at the edges of a flash looks like an LED, not a dim bulb
        const level = Math.min(1, b[bit] * 2.6);
        this.segments[d][bit].style.opacity = level < 0.1 ? '0' : String(level);
      }
    }

    const { upper, middle, lower } = m.lamps;
    this.lampEls.upper.classList.toggle('on', upper);
    this.lampEls.middle.classList.toggle('on', middle);
    this.lampEls.lower.classList.toggle('on', lower);

    const frame = drumFrame(m.drum.detent, m.lamps);
    if (frame !== this.lastFrame) {
      this.lastFrame = frame;
      if (frame) this.drumImg.src = this.frameUrl(frame);
      this.drumEl.classList.toggle('lit', frame !== null);
    }
    // position 0 has no film: with a lamp lit the window simply glows (the start-up lamp check)
    const anyLamp = upper || middle || lower;
    this.drumEl.classList.toggle('glow', anyLamp && m.drum.detent === 0);
    this.drumEl.classList.toggle('spinning', this.drumEffects && m.drum.motor);

    // screen-reader label, throttled so it doesn't chatter while digits flash
    if (nowMs - this.lastLabelAt > 400) {
      this.lastLabelAt = nowMs;
      const label = `Display ${m.displayText.trim() || 'blank'}`;
      if (label !== this.lastLabel) {
        this.lastLabel = label;
        this.displayEl.setAttribute('aria-label', label);
      }
    }
  }
}
