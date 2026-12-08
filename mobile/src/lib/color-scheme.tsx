import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { applyColorScheme, type ColorScheme } from '@/constants/theme';

// Darstellung: „system“ folgt dem Gerät, „light“/„dark“ sind feste Wahl (auf dem Gerät gespeichert).
export type ThemePreference = 'system' | 'light' | 'dark';
export const THEME_PREFERENCE_KEY = 'korblo-theme-v1';
export const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Automatisch' },
  { value: 'light', label: 'Hell' },
  { value: 'dark', label: 'Dunkel' },
];

type ColorSchemeContextValue = { preference: ThemePreference; scheme: ColorScheme; setPreference: (value: ThemePreference) => void };

const ColorSchemeContext = createContext<ColorSchemeContextValue>({ preference: 'system', scheme: 'light', setPreference: () => undefined });

// Native Leisten, Tastatur und Sheets folgen der Wahl. React Native Web kennt setColorScheme nicht.
function setNativeScheme(preference: ThemePreference) {
  if (typeof Appearance.setColorScheme === 'function') {
    Appearance.setColorScheme(preference === 'system' ? 'auto' : preference);
  }
}

// Setzt die Farben (Colors) passend zur Darstellung. `children` bekommt das Schema, damit
// die App beim Wechsel neu aufgebaut werden kann (alle Screens lesen Colors beim Zeichnen).
export function ColorSchemeProvider({ children }: { children: (scheme: ColorScheme) => ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference | null>(null);
  const system = useColorScheme();

  useEffect(() => {
    AsyncStorage.getItem(THEME_PREFERENCE_KEY)
      .catch(() => null)
      .then((value) => {
        const stored: ThemePreference = value === 'light' || value === 'dark' ? value : 'system';
        setNativeScheme(stored);
        setPreferenceState(stored);
      });
  }, []);

  const setPreference = useCallback((value: ThemePreference) => {
    setNativeScheme(value);
    setPreferenceState(value);
    (value === 'system' ? AsyncStorage.removeItem(THEME_PREFERENCE_KEY) : AsyncStorage.setItem(THEME_PREFERENCE_KEY, value)).catch(() => undefined);
  }, []);

  if (!preference) {
    return null;
  }
  const scheme: ColorScheme = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  // Vor dem Zeichnen der Kinder umstellen, damit sie gleich die richtigen Werte lesen.
  applyColorScheme(scheme);
  return <ColorSchemeContext.Provider value={{ preference, scheme, setPreference }}>{children(scheme)}</ColorSchemeContext.Provider>;
}

export function useThemePreference() {
  return useContext(ColorSchemeContext);
}
