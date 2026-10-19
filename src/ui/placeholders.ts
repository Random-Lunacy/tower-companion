// Generated stand-ins for the drum symbols, used for any frame the user has not supplied artwork for.

import { FRAME_INFO, type FrameInfo, type Ring } from './drum-frames.ts';

const RING_COLORS: Record<Ring, { bg: string; fg: string }> = {
  upper: { bg: '#3b2a12', fg: '#f0c870' },
  middle: { bg: '#103a3a', fg: '#7fe0d8' },
  lower: { bg: '#2e1a45', fg: '#c9a4f5' },
};

const escapeXml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.codePointAt(0)};`);

export function placeholderSvg(info: FrameInfo): string {
  const { bg, fg } = RING_COLORS[info.ring];
  const title = info.title.toUpperCase();
  const size = Math.min(24, Math.floor(136 / (title.length * 0.62)));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 105" width="150" height="105">` +
    `<rect width="150" height="105" fill="${bg}"/>` +
    `<rect x="4" y="4" width="142" height="97" rx="6" fill="none" stroke="${fg}" stroke-opacity="0.6" stroke-width="1.5"/>` +
    `<text x="75" y="56" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${size}" fill="${fg}">${escapeXml(title)}</text>` +
    `<text x="75" y="88" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9" fill="${fg}" fill-opacity="0.75">drum position ${info.position} · ${info.ring} lamp</text>` +
    `</svg>`
  );
}

const cache = new Map<string, string>();

/** A data: URL for the placeholder of the named frame. */
export function placeholderUrl(name: string): string {
  let url = cache.get(name);
  if (!url) {
    const info = FRAME_INFO.find((f) => f.name === name);
    if (!info) throw new Error(`unknown drum frame "${name}"`);
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(placeholderSvg(info))}`;
    cache.set(name, url);
  }
  return url;
}
