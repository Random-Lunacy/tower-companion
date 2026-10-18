import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings } from '../src/ui/settings.ts';

describe('settings', () => {
  it('uses defaults for missing, empty or corrupt data', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{not json')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('null')).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.drumEffects).toBe(true);
  });

  it('keeps settings saved before the drum-effects option existed, with effects on', () => {
    expect(parseSettings('{"volume":0.3,"muted":true}')).toEqual({ volume: 0.3, muted: true, drumEffects: true });
  });

  it('round-trips and clamps the volume', () => {
    expect(parseSettings(JSON.stringify({ volume: 0.2, muted: false, drumEffects: false }))).toEqual({ volume: 0.2, muted: false, drumEffects: false });
    expect(parseSettings('{"volume":7}').volume).toBe(1);
    expect(parseSettings('{"volume":-2}').volume).toBe(0);
  });
});
