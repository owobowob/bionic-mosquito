import { describe, expect, it } from 'vitest';
import { nextScreen } from '../src/ui/ScreenState';
import { readSettings, saveSettings } from '../src/ui/GameSettings';

describe('menu flow', () => {
  it('goes from lobby to level selection, pauses, resumes and handles terminal states', () => {
    const selection = nextScreen('LOBBY', 'SELECT');
    expect(selection).toBe('LEVEL_SELECT');
    const playing = nextScreen(selection, 'START');
    expect(playing).toBe('PLAYING');
    const paused = nextScreen(playing, 'PAUSE');
    expect(paused).toBe('PAUSED');
    expect(nextScreen(paused, 'WIN')).toBe('PAUSED');
    expect(nextScreen(paused, 'RESUME')).toBe('PLAYING');
    expect(nextScreen(paused, 'SELECT')).toBe('LEVEL_SELECT');
    expect(nextScreen(playing, 'WIN')).toBe('VICTORY');
    expect(nextScreen(playing, 'LOSE')).toBe('GAME_OVER');
    expect(nextScreen('GAME_OVER', 'START')).toBe('PLAYING');
    expect(nextScreen(selection, 'LOBBY')).toBe('LOBBY');
  });

  it('restores the saved volume and probability display preference', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    };
    expect(readSettings(storage)).toEqual({ masterVolume: 1, showSlapProbabilities: true });
    saveSettings({ masterVolume: 0, showSlapProbabilities: false }, storage);
    expect(readSettings(storage)).toEqual({ masterVolume: 0, showSlapProbabilities: false });
  });
});
