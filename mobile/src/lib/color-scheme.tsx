import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { applyColorScheme, DarkColors, LightColors, type ColorScheme } from '@/constants/theme';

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

// Fensterhintergrund in der Seitenfarbe: beim Neuaufbau nach dem Wechsel blitzt nichts Helles durch.
function setWindowBackground(scheme: ColorScheme) {
  try {
    SystemUI.setBackgroundColorAsync(scheme === 'dark' ? DarkColors.background : LightColors.background).catch(() => undefined);
  } catch {
    // Ohne natives Modul (Web, Tests) bleibt der Hintergrund, wie er ist.
  }
}

// Setzt die Farben (Colors) passend zur Darstellung. `children` bekommt das Schema, damit
// die App beim Wechsel neu aufgebaut werden kann (alle Screens lesen Colors beim Zeichnen).
// Reihenfolge beim Wechsel: zuerst zeichnet React im neuen Schema (der Vorhang in
// components/scheme-curtain.tsx deckt den Neuaufbau ab), erst nach dem Commit folgen
// Appearance und der Fensterhintergrund. So wechseln native Leisten und Inhalt nicht gegeneinander.
export function ColorSchemeProvider({ children }: { children: (scheme: ColorScheme) => ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference | null>(null);
  const system = useColorScheme();

  useEffect(() => {
    AsyncStorage.getItem(THEME_PREFERENCE_KEY)
      .catch(() => null)
      .then((value) => {
        setPreferenceState(value === 'light' || value === 'dark' ? value : 'system');
      });
  }, []);

  const setPreference = useCallback((value: ThemePreference) => {
    setPreferenceState(value);
    (value === 'system' ? AsyncStorage.removeItem(THEME_PREFERENCE_KEY) : AsyncStorage.setItem(THEME_PREFERENCE_KEY, value)).catch(() => undefined);
  }, []);

  const scheme: ColorScheme | null = preference === null
    ? null
    : preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;

  // Nach dem Commit (auch beim ersten Lesen der Einstellung): native Seite nachziehen.
  useEffect(() => {
    if (!preference || !scheme) return;
    setNativeScheme(preference);
    setWindowBackground(scheme);
  }, [preference, scheme]);

  if (!preference || !scheme) {
    return null;
  }
  // Vor dem Zeichnen der Kinder umstellen, damit sie gleich die richtigen Werte lesen. Bleibt, solange
  // die App beim Wechsel über key={scheme} neu aufgebaut wird.
  applyColorScheme(scheme);
  return <ColorSchemeContext.Provider value={{ preference, scheme, setPreference }}>{children(scheme)}</ColorSchemeContext.Provider>;
}

export function useThemePreference() {
  return useContext(ColorSchemeContext);
}
