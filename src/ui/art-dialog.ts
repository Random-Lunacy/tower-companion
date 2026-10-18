// "Drum artwork" dialog: add images for the drum symbols, or remove them.

import { clearArt, loadArt, storeArt } from './art-store.ts';
import { ALL_FRAMES, FRAME_INFO } from './drum-frames.ts';

function h<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function showArtDialog(root: HTMLElement, loaded: Map<string, string>, apply: (urls: Map<string, string>) => void): void {
  const overlay = h('div', 'overlay sheet');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Drum artwork');
  const card = h('div', 'card');

  const status = h('p');
  const result = h('p', 'note');
  result.setAttribute('role', 'status');
  const refresh = (urls: Map<string, string>) => {
    status.textContent = `${urls.size} of ${ALL_FRAMES.length} symbols have artwork; the rest show generated placeholders.`;
  };
  refresh(loaded);

  const input = h('input');
  input.type = 'file';
  input.multiple = true;
  input.accept = 'image/*';
  const pick = h('label', 'file-pick');
  pick.append(h('span', undefined, 'Choose image files'), input);

  input.addEventListener('change', async () => {
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;
    const r = await storeArt(files);
    const urls = await loadArt();
    apply(urls);
    refresh(urls);
    result.textContent =
      `Added ${r.stored.length}.` +
      (r.skipped.length ? ` Skipped: ${r.skipped.map((s) => `${s.file} (${s.reason})`).join('; ')}.` : '');
    input.value = '';
  });

  const names = h('details');
  names.append(
    h('summary', undefined, 'File names to use'),
    h('p', 'note', 'Name each image after its symbol (any of .png, .jpg or .webp; capitals and spaces are ignored). Aspect ratio 10:7 works best, for example 300 × 210.'),
  );
  const list = h('ul', 'names');
  for (const f of FRAME_INFO) list.append(h('li', undefined, `${f.name} — ${f.title} (position ${f.position}, ${f.ring} lamp)`));
  names.append(list);

  const remove = h('button', 'btn', 'Remove artwork');
  remove.addEventListener('click', async () => {
    if (!confirm('Remove all stored drum artwork?')) return;
    await clearArt();
    const urls = new Map<string, string>();
    apply(urls);
    refresh(urls);
    result.textContent = 'Artwork removed.';
  });
  const done = h('button', 'btn big', 'Done');
  done.addEventListener('click', () => overlay.remove());
  const actions = h('div', 'actions');
  actions.append(remove, done);

  card.append(
    h('h2', undefined, 'Drum artwork'),
    h('p', undefined, 'This app does not include the game’s artwork. You can add images of the drum symbols from your own copy of the game (for example your own scans or photos). They are stored only in this browser and never uploaded.'),
    status,
    pick,
    result,
    names,
    actions,
  );
  overlay.append(card);
  overlay.addEventListener('keydown', (e) => e.key === 'Escape' && overlay.remove());
  root.append(overlay);
  done.focus();
}
