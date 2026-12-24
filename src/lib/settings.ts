import { DEFAULT_SETTINGS, type SubtitleSettings } from './types';

const SETTINGS_KEY = 'voicecaption.settings.v1';

export function loadSettings(): SubtitleSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_SETTINGS;
    const saved = parsed as Partial<SubtitleSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      // Migrate the previous defaults so existing installs receive the new caption timing.
      disappearanceDelayMs: saved.disappearanceDelayMs === 1200 ? 2000 : saved.disappearanceDelayMs ?? DEFAULT_SETTINGS.disappearanceDelayMs,
      animationDurationMs: saved.animationDurationMs === 420 ? 500 : saved.animationDurationMs ?? DEFAULT_SETTINGS.animationDurationMs,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: SubtitleSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Private browsing or storage restrictions should not block the session.
  }
}

export function clearSettings(): void {
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    // No-op when browser storage is unavailable.
  }
}
