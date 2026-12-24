import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import type { TopicId } from '@/api/types';
import { dark, light, topicColors, type Palette } from '@/theme/colors';

export type ThemeMode = 'system' | 'light' | 'dark';

interface Settings {
  themeMode: ThemeMode;
  haptics: boolean;
  onboarded: boolean;
}

const DEFAULTS: Settings = { themeMode: 'system', haptics: true, onboarded: false };
const KEY = 'quizzy.settings';

interface SettingsValue extends Settings {
  loaded: boolean;
  update: (changes: Partial<Settings>) => void;
  colors: Palette;
  isDark: boolean;
  topicColor: (topic: TopicId | 'daily') => string;
}

const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const system = useColorScheme();

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setSettings({ ...DEFAULTS, ...JSON.parse(raw) }))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const update = useCallback((changes: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...changes };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo<SettingsValue>(() => {
    const isDark = settings.themeMode === 'system' ? system === 'dark' : settings.themeMode === 'dark';
    return {
      ...settings,
      loaded,
      update,
      isDark,
      colors: isDark ? dark : light,
      topicColor: (t) => (isDark ? topicColors[t].dark : topicColors[t].light),
    };
  }, [settings, loaded, update, system]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}

/** Shortcut for screens that only need colors. */
export function useTheme() {
  const { colors, isDark, topicColor } = useSettings();
  return { colors, isDark, topicColor };
}
