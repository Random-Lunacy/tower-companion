// Wires the machine to the tower view: ROM loading, the frame loop, input, pause and saved games.

import { DarkTower, type MachineState } from '../machine/darktower.ts';
import type { KeyName } from '../machine/keypad.ts';
import { showArtDialog } from './art-dialog.ts';
import { loadArt } from './art-store.ts';
import { AudioOut } from './audio-out.ts';
import { Pacer } from './loop.ts';
import { loadSettings, saveSettings } from './settings.ts';
import { checkRom, DARKTOWER_SHA256, kvDelete, kvGet, kvSet } from './rom-store.ts';
import { KEY_LAYOUT, TowerView } from './tower-view.ts';

const SAVE_INTERVAL_MS = 5000;
/** With drum effects off, emulated time runs this many times faster while the drum motor turns. */
const DRUM_SKIP_BOOST = 30;
const SHORTCUTS = new Map<string, KeyName>(KEY_LAYOUT.map((k) => [k.shortcut.toLowerCase(), k.key]));

interface SavedGame {
  sha: string;
  state: MachineState;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

export async function startApp(root: HTMLElement): Promise<void> {
  root.replaceChildren();
  const rom = await kvGet<Uint8Array>('rom');
  if (rom && (await checkRom(rom)).ok) runTower(root, rom);
  else showRomLoader(root);
}

function showRomLoader(root: HTMLElement, message = ''): void {
  root.replaceChildren();
  const card = h('main', 'card');
  card.append(
    h('h1', undefined, 'Tower Companion'),
    h('p', 'tagline', 'An unofficial companion for the 1981 Dark Tower board game, for when the electronic tower has failed.'),
    h('p', undefined, 'This app emulates the tower of the 1981 Dark Tower board game. It needs a copy of the tower’s ROM (darktower.bin, 4096 bytes), which is not included. The file stays in this browser and is never uploaded.'),
  );
  const label = h('label', 'file-pick');
  const input = h('input');
  input.type = 'file';
  input.accept = '.bin,application/octet-stream';
  label.append(h('span', undefined, 'Choose darktower.bin'), input);
  const error = h('p', 'error', message);
  error.setAttribute('role', 'alert');
  card.append(label, error);

  const load = async (file: File | undefined) => {
    if (!file) return;
    const data = new Uint8Array(await file.arrayBuffer());
    const check = await checkRom(data);
    if (!check.ok) {
      error.textContent = check.reason;
      return;
    }
    await kvSet('rom', data);
    await startApp(root);
  };
  input.addEventListener('change', () => void load(input.files?.[0]));
  card.addEventListener('dragover', (e) => e.preventDefault());
  card.addEventListener('drop', (e) => {
    e.preventDefault();
    void load(e.dataTransfer?.files[0]);
  });
  root.appendChild(card);
}

function runTower(root: HTMLElement, rom: Uint8Array): void {
  // Zero power-on RAM: random contents leave the ROM's uninitialised flash countdown holding a
  // stray "0" for seconds before the "--" prompt. The game's randomness comes from key timing.
  const machine = new DarkTower(rom);
  const pacer = new Pacer();
  const audio = new AudioOut(machine.cyclesPerMs * 1000);
  let paused = false;
  let dirty = false;
  let soundUntil = 0;

  const bar = h('header', 'bar');
  const soundCue = h('span', 'sound-cue', '♪');
  soundCue.title = 'Sound is playing';
  soundCue.setAttribute('aria-hidden', 'true');
  const muteBtn = h('button', 'btn icon');
  const volume = h('input', 'volume');
  volume.type = 'range';
  volume.min = '0';
  volume.max = '1';
  volume.step = '0.05';
  volume.setAttribute('aria-label', 'Volume');
  const fxBtn = h('button', 'btn');
  fxBtn.title = 'The drum’s spinning animation, motor sound and wait. Off: the picture changes straight away.';
  const pauseBtn = h('button', 'btn', 'Pause');
  const powerBtn = h('button', 'btn', 'Power cycle');
  const artBtn = h('button', 'btn', 'Artwork');
  const romBtn = h('button', 'btn', 'Change ROM');
  bar.append(h('span', 'title', 'Tower Companion'), soundCue, muteBtn, volume, fxBtn, pauseBtn, powerBtn, artBtn, romBtn);
  const stage = h('div', 'stage');
  const toast = h('div', 'toast');
  toast.setAttribute('role', 'status');
  const overlay = h('div', 'overlay');
  overlay.hidden = true;
  const resume = h('button', 'btn big', 'Resume');
  overlay.append(h('p', undefined, 'Paused'), resume);
  root.append(bar, stage, toast, overlay);

  let toastTimer = 0;
  const say = (text: string) => {
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2500);
  };

  const pressKey = (key: KeyName) => {
    if (paused) return;
    machine.keypad.press(key);
    view.setPressed(key, true);
  };

  const view: TowerView = new TowerView(stage, {
    press(key) {
      pressKey(key);
      if (!paused) navigator.vibrate?.(8);
    },
    release(key) {
      machine.keypad.release(key);
      view.setPressed(key, false);
    },
  });

  const save = async () => {
    if (!dirty) return;
    dirty = false;
    await kvSet('save', { sha: DARKTOWER_SHA256, state: machine.saveState() } satisfies SavedGame);
  };

  const setPaused = (p: boolean) => {
    if (p === paused) return;
    paused = p;
    overlay.hidden = !p;
    pauseBtn.textContent = p ? 'Resume' : 'Pause';
    if (p) {
      machine.keypad.releaseAll();
      for (const { key } of KEY_LAYOUT) view.setPressed(key, false);
      void save();
      void audio.suspend();
    } else {
      pacer.reset();
      void audio.resume();
    }
  };

  let artUrls = new Map<string, string>();
  void loadArt().then((urls) => {
    artUrls = urls;
    view.setArt(urls);
  });
  artBtn.addEventListener('click', () => {
    setPaused(true);
    showArtDialog(root, artUrls, (urls) => {
      artUrls = urls;
      view.setArt(urls);
    });
  });

  pauseBtn.addEventListener('click', () => setPaused(!paused));
  resume.addEventListener('click', () => setPaused(false));
  powerBtn.addEventListener('click', () => {
    if (!confirm('Power-cycle the tower? The current game will be lost.')) return;
    machine.powerOn();
    audio.setMotor(false);
    void kvDelete('save');
    dirty = false;
    say('Tower powered on');
  });
  romBtn.addEventListener('click', async () => {
    if (!confirm('Remove the stored ROM and saved game?')) return;
    await Promise.all([kvDelete('rom'), kvDelete('save')]);
    await startApp(root);
  });

  // sound: browsers only allow audio after a user gesture, so start on the first one
  const sound = loadSettings();
  const showSound = () => {
    muteBtn.textContent = sound.muted ? '🔇' : '🔊';
    muteBtn.setAttribute('aria-label', sound.muted ? 'Unmute' : 'Mute');
    muteBtn.setAttribute('aria-pressed', String(sound.muted));
    volume.value = String(sound.volume);
    audio.setMuted(sound.muted);
    audio.setVolume(sound.volume);
    fxBtn.textContent = `Drum effects: ${sound.drumEffects ? 'on' : 'off'}`;
    fxBtn.setAttribute('aria-pressed', String(sound.drumEffects));
    view.setDrumEffects(sound.drumEffects);
    if (!sound.drumEffects) audio.setMotor(false);
  };
  showSound();
  muteBtn.addEventListener('click', () => {
    sound.muted = !sound.muted;
    showSound();
    saveSettings(sound);
  });
  volume.addEventListener('input', () => {
    sound.volume = Number(volume.value);
    if (sound.volume > 0) sound.muted = false;
    showSound();
    saveSettings(sound);
  });
  fxBtn.addEventListener('click', () => {
    sound.drumEffects = !sound.drumEffects;
    showSound();
    saveSettings(sound);
  });
  const startAudio = () => void audio.start();
  window.addEventListener('pointerdown', startAudio, { once: true, capture: true });
  window.addEventListener('keydown', startAudio, { once: true, capture: true });

  // physical keyboard
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !root.isConnected) return;
    if (e.key === 'Escape') return setPaused(!paused);
    const key = SHORTCUTS.get(e.key.toLowerCase());
    if (key) {
      e.preventDefault();
      pressKey(key);
    }
  });
  window.addEventListener('keyup', (e) => {
    const key = SHORTCUTS.get(e.key.toLowerCase());
    if (key) {
      machine.keypad.release(key);
      view.setPressed(key, false);
    }
  });
  // saved games and visibility
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) setPaused(true);
  });
  window.addEventListener('pagehide', () => void save());
  const saveTimer = window.setInterval(() => void save(), SAVE_INTERVAL_MS);

  void kvGet<SavedGame>('save').then((saved) => {
    if (saved?.sha === DARKTOWER_SHA256) {
      try {
        machine.restoreState(saved.state);
        say('Resumed your saved game');
      } catch {
        void kvDelete('save');
      }
    }
  });

  const frame = (now: number) => {
    if (!root.isConnected) return void clearInterval(saveTimer); // app was replaced (e.g. ROM changed)
    if (!paused) {
      const startCycle = machine.wallCycles;
      const ms = pacer.advance(now);
      if (sound.drumEffects) machine.runMs(ms);
      else machine.runMsSkippingDrum(ms, DRUM_SKIP_BOOST);
      dirty = true;
      const edges = machine.speaker.drain();
      audio.push(edges, startCycle);
      audio.setMotor(sound.drumEffects && machine.drum.motor);
      if (edges.length > 0) soundUntil = now + 150;
    }
    soundCue.classList.toggle('on', now < soundUntil);
    view.update(machine, now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
