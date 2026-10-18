// Per-browser preferences. Kept in localStorage (a convenience: the game itself is saved elsewhere).

export interface Settings {
  volume: number;
  muted: boolean;
  /** The drum's spinning animation and motor sound. Off: the picture simply changes. */
  drumEffects: boolean;
}

// The storage names below predate the project's rename to "Tower Companion"; they are kept so that
// existing browsers keep their settings, ROM and saved games.
export const SETTINGS_KEY = 'dark-tower-companion.sound';
export const DEFAULT_SETTINGS: Settings = { volume: 0.6, muted: false, drumEffects: true };

export function parseSettings(raw: string | null): Settings {
  try {
    const s = JSON.parse(raw ?? '{}') ?? {};
    return {
      volume: typeof s.volume === 'number' ? Math.min(1, Math.max(0, s.volume)) : DEFAULT_SETTINGS.volume,
      muted: s.muted === true,
      drumEffects: s.drumEffects !== false,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(SETTINGS_KEY));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable: settings last for this session only */
  }
}
