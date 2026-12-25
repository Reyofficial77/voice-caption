import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, type SubtitleSettings } from '../lib/types';
import { usePersistentState } from './usePersistentState';

type SettingsContextValue = {
  settings: SubtitleSettings;
  updateSettings: (patch: Partial<SubtitleSettings>) => void;
  resetSettings: () => void;
};
const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [storedSettings, setSettings] = usePersistentState<SubtitleSettings>('voicecaption.settings.v1', DEFAULT_SETTINGS);
  const settings = { ...DEFAULT_SETTINGS, ...storedSettings };
  useEffect(() => {
    const upgrades: Partial<SubtitleSettings> = {};
    if (storedSettings.fontSize === 48) upgrades.fontSize = 64;
    if (storedSettings.disappearanceDelayMs === 2000) upgrades.disappearanceDelayMs = 3500;
    if (Object.keys(upgrades).length) setSettings((current) => ({ ...DEFAULT_SETTINGS, ...current, ...upgrades }));
  }, [storedSettings.fontSize, storedSettings.disappearanceDelayMs, setSettings]);
  const value = useMemo<SettingsContextValue>(() => ({
    settings,
    updateSettings: (patch) => setSettings((current) => ({ ...DEFAULT_SETTINGS, ...current, ...patch })),
    resetSettings: () => setSettings(DEFAULT_SETTINGS),
  }), [settings, setSettings]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useSettings must be used inside SettingsProvider');
  return value;
}
