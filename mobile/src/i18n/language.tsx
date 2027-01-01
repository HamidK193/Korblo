import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { parseLanguagePreference, systemLanguage, translate, type Language, type LanguagePreference, type Translate } from '@/i18n/catalog';

// Solange die Abnahme der Textkataloge läuft, nur in explizit konfigurierten Testbuilds.
export const LANGUAGE_PREVIEW_ENABLED = process.env.EXPO_PUBLIC_ENABLE_LANGUAGE_PREVIEW === 'true';
export const LANGUAGE_STORAGE_KEY = 'korblo-language-v1';

type LanguageState = {
  ready: boolean;
  language: Language;
  preference: LanguagePreference;
  setPreference: (value: LanguagePreference) => Promise<void>;
  t: Translate;
};

const german: LanguageState = {
  ready: true, language: 'de', preference: 'system', setPreference: async () => {},
  t: (key, values) => translate('de', key, values),
};

const LanguageContext = createContext(german);

function readDeviceLanguage(): Language {
  try {
    return systemLanguage(getLocales().map((locale) => locale.languageTag));
  } catch {
    return 'de';
  }
}

export function LanguageProvider({ children, enabled = LANGUAGE_PREVIEW_ENABLED }: { children: ReactNode; enabled?: boolean }) {
  const [preference, setStoredPreference] = useState<LanguagePreference>();
  const [deviceLanguage, setDeviceLanguage] = useState(readDeviceLanguage);
  const writes = useRef(Promise.resolve());

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)
      .catch(() => null)
      .then((value) => { if (active) setStoredPreference(parseLanguagePreference(value)); });
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setDeviceLanguage(readDeviceLanguage());
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [enabled]);

  const setPreference = useCallback((value: LanguagePreference) => {
    // Schnelle Mehrfachauswahl schreibt in Tipp-Reihenfolge.
    const save = writes.current.then(() => AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, value))
      .then(() => setStoredPreference(value));
    writes.current = save.catch(() => undefined);
    return save;
  }, []);

  const locale = preference === undefined || preference === 'system' ? deviceLanguage : preference;
  const t = useCallback<Translate>((key, values) => translate(locale, key, values), [locale]);
  const value = enabled
    ? { ready: preference !== undefined, language: locale, preference: preference ?? 'system', setPreference, t }
    : german;
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
