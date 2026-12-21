export interface GameSettings {
  readonly masterVolume: number;
  readonly showSlapProbabilities: boolean;
}

const key = 'bionic-mosquito.settings.v1';
const defaults: GameSettings = { masterVolume: 1, showSlapProbabilities: true };

export function readSettings(storage?: Pick<Storage, 'getItem'>): GameSettings {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return defaults;
    const data = JSON.parse(raw) as Partial<GameSettings> | null;
    const volume = data?.masterVolume;
    return {
      masterVolume: typeof volume === 'number' && Number.isFinite(volume)
        ? Math.min(1, Math.max(0, volume)) : defaults.masterVolume,
      showSlapProbabilities: typeof data?.showSlapProbabilities === 'boolean'
        ? data.showSlapProbabilities : defaults.showSlapProbabilities,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: GameSettings, storage?: Pick<Storage, 'setItem'>): void {
  try {
    storage?.setItem(key, JSON.stringify(settings));
  } catch {
    // The settings still apply to the current page session.
  }
}
