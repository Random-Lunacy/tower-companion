// User-supplied drum artwork. The project does not ship any: players can add images of their own
// game's symbols (see docs/ART.md). Files are matched to frames by name, kept in IndexedDB, and never
// leave the browser.

import { ALL_FRAMES } from './drum-frames.ts';
import { kvDelete, kvGet, kvSet } from './rom-store.ts';

export const MAX_ART_BYTES = 8 * 1024 * 1024;

/** "Gold Key.PNG", "gold_key.jpg" -> "goldkey"; null if it isn't a known frame. */
export function matchFrame(filename: string): string | null {
  const stem = filename.replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '');
  const key = stem.toLowerCase().replace(/[^a-z0-9]/g, '');
  return ALL_FRAMES.includes(key) ? key : null;
}

export interface ArtResult {
  stored: string[];
  /** files skipped, with the reason */
  skipped: { file: string; reason: string }[];
}

export async function storeArt(files: File[]): Promise<ArtResult> {
  const result: ArtResult = { stored: [], skipped: [] };
  for (const file of files) {
    const frame = matchFrame(file.name);
    if (!frame) result.skipped.push({ file: file.name, reason: 'name does not match a drum symbol' });
    else if (!file.type.startsWith('image/')) result.skipped.push({ file: file.name, reason: 'not an image' });
    else if (file.size > MAX_ART_BYTES) result.skipped.push({ file: file.name, reason: 'larger than 8 MB' });
    else if (await kvSet(`art:${frame}`, new Blob([await file.arrayBuffer()], { type: file.type }))) result.stored.push(frame);
    else result.skipped.push({ file: file.name, reason: 'could not be saved in this browser' });
  }
  return result;
}

/** Object URLs for the frames that have artwork. */
export async function loadArt(): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  for (const name of ALL_FRAMES) {
    const blob = await kvGet<Blob>(`art:${name}`);
    if (blob instanceof Blob) urls.set(name, URL.createObjectURL(blob));
  }
  return urls;
}

export async function clearArt(): Promise<void> {
  await Promise.all(ALL_FRAMES.map((name) => kvDelete(`art:${name}`)));
}
