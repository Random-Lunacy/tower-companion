// Draws the app icons (an original tower silhouette: no Hasbro artwork) and writes PNGs to public/icons.
// Usage: node tools/gen-icons.ts
// No dependencies: shapes are rasterized with supersampling and encoded as PNG by hand.

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

type RGB = [number, number, number];
const hex = (h: string): RGB => [Number.parseInt(h.slice(1, 3), 16), Number.parseInt(h.slice(3, 5), 16), Number.parseInt(h.slice(5, 7), 16)];

const BG = hex('#17171d');
const STONE = hex('#c8a24a');
const SHADE = hex('#8f6f2a');
const DARK = hex('#2a2418');
const LAMP = hex('#ffd25a');

interface Shape {
  color: RGB;
  hit(x: number, y: number): boolean; // unit square coordinates
}
const rect = (x0: number, y0: number, x1: number, y1: number, color: RGB): Shape => ({ color, hit: (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 });
const circle = (cx: number, cy: number, r: number, color: RGB): Shape => ({ color, hit: (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r });
const trapezoid = (yTop: number, yBot: number, halfTop: number, halfBot: number, color: RGB): Shape => ({
  color,
  hit: (x, y) => y >= yTop && y <= yBot && Math.abs(x - 0.5) <= halfTop + ((halfBot - halfTop) * (y - yTop)) / (yBot - yTop),
});

/** The tower, drawn in the central area so the maskable variant keeps it inside the safe zone. */
const TOWER: Shape[] = [
  trapezoid(0.8, 0.9, 0.2, 0.25, SHADE), // base
  rect(0.38, 0.3, 0.62, 0.8, STONE), // shaft
  rect(0.55, 0.3, 0.62, 0.8, SHADE), // shaded side
  rect(0.34, 0.22, 0.66, 0.3, STONE), // parapet
  rect(0.34, 0.15, 0.42, 0.22, STONE), // battlements
  rect(0.46, 0.15, 0.54, 0.22, STONE),
  rect(0.58, 0.15, 0.66, 0.22, STONE),
  rect(0.455, 0.74, 0.545, 0.8, DARK), // door
  circle(0.49, 0.4, 0.03, LAMP), // the three lamps
  circle(0.49, 0.52, 0.03, LAMP),
  circle(0.49, 0.64, 0.03, LAMP),
];

const SUPERSAMPLE = 3;
const CORNER = 0.18;
/** The artwork is scaled toward the centre on maskable icons so it stays inside the 80% safe zone. */
const MASKABLE_SCALE = 0.82;

/** Whether a point of the unit square is part of the icon (maskable icons are full-bleed; others have rounded corners). */
function insideIcon(x: number, y: number, maskable: boolean): boolean {
  if (maskable) return true;
  const dx = Math.max(CORNER - x, x - (1 - CORNER), 0);
  const dy = Math.max(CORNER - y, y - (1 - CORNER), 0);
  return dx * dx + dy * dy <= CORNER * CORNER;
}

function colorAt(x: number, y: number, maskable: boolean): RGB {
  const scale = maskable ? MASKABLE_SCALE : 1;
  const tx = (x - 0.5) / scale + 0.5;
  const ty = (y - 0.5) / scale + 0.5;
  let color = BG;
  for (const shape of TOWER) if (shape.hit(tx, ty)) color = shape.color;
  return color;
}

/** Supersampled RGBA of one pixel: the average colour of the covered samples, with coverage as alpha. */
function pixel(i: number, j: number, size: number, maskable: boolean): [number, number, number, number] {
  let r = 0, g = 0, b = 0, covered = 0;
  for (let sj = 0; sj < SUPERSAMPLE; sj++) {
    for (let si = 0; si < SUPERSAMPLE; si++) {
      const x = (i + (si + 0.5) / SUPERSAMPLE) / size;
      const y = (j + (sj + 0.5) / SUPERSAMPLE) / size;
      if (!insideIcon(x, y, maskable)) continue;
      const color = colorAt(x, y, maskable);
      r += color[0];
      g += color[1];
      b += color[2];
      covered++;
    }
  }
  const avg = (sum: number) => (covered ? Math.round(sum / covered) : 0);
  return [avg(r), avg(g), avg(b), Math.round((covered / (SUPERSAMPLE * SUPERSAMPLE)) * 255)];
}

function render(size: number, opts: { maskable: boolean }): Uint8Array {
  const px = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) px.set(pixel(i, j, size, opts.maskable), (j * size + i) * 4);
  }
  return px;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.codePointAt(i)!;
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
export function encodePng(size: number, rgba: Uint8Array): Uint8Array {
  const raw = new Uint8Array(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) raw.set(rgba.subarray(y * size * 4, (y + 1) * size * 4), y * (size * 4 + 1) + 1);
  const header = new Uint8Array(13);
  const hv = new DataView(header.buffer);
  hv.setUint32(0, size);
  hv.setUint32(4, size);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync('public/icons', { recursive: true });
  const files: [string, number, boolean][] = [
    ['icon-192.png', 192, false],
    ['icon-512.png', 512, false],
    ['maskable-512.png', 512, true],
    ['apple-touch-icon.png', 180, true], // iOS rounds the corners itself
  ];
  for (const [name, size, maskable] of files) {
    writeFileSync(`public/icons/${name}`, encodePng(size, render(size, { maskable })));
    console.log(`wrote public/icons/${name}`);
  }
}
