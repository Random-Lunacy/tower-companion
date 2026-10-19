import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Image {
  src: string;
  sizes: string;
  type: string;
  form_factor?: string;
}
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));

function pngSize(path: string): string {
  const header = readFileSync(path);
  return `${header.readUInt32BE(16)}x${header.readUInt32BE(20)}`;
}

describe('web app manifest', () => {
  it('is installable: name, standalone display, start URL and icons of 192 and 512', () => {
    expect(manifest.name).toBe('Tower Companion');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('./');
    const sizes = (manifest.icons as Image[]).map((i) => i.sizes);
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect((manifest.icons as { purpose?: string }[]).some((i) => i.purpose === 'maskable')).toBe(true);
  });

  it('only lists images that exist, with the sizes it declares', () => {
    for (const image of [...manifest.icons, ...manifest.screenshots] as Image[]) {
      const path = `public/${image.src}`;
      expect(existsSync(path), path).toBe(true);
      expect(pngSize(path), path).toBe(image.sizes);
    }
  });

  it('has a wide and a narrow screenshot within the sizes browsers accept', () => {
    const shots = manifest.screenshots as Image[];
    expect(shots.map((s) => s.form_factor).sort((a, b) => String(a).localeCompare(String(b), 'en'))).toEqual(['narrow', 'wide']);
    for (const shot of shots) {
      const [w, h] = shot.sizes.split('x').map(Number);
      expect(Math.min(w, h)).toBeGreaterThanOrEqual(320);
      expect(Math.max(w, h)).toBeLessThanOrEqual(3840);
      expect(Math.max(w, h) / Math.min(w, h)).toBeLessThanOrEqual(2.3);
      expect(shot.form_factor === 'wide' ? w > h : h >= w).toBe(true);
    }
  });
});
