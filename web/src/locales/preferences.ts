export const LANGUAGES = ["de", "en", "tr"] as const;
export type Language = (typeof LANGUAGES)[number];
export type LanguageChoice = "system" | Language;
export const LANGUAGE_KEY = "korblo-language-v1";

export const LANGUAGE_NAMES: Record<Language, string> = { de: "Deutsch", en: "English", tr: "Türkçe" };

export function isLanguage(value: string | null): value is Language {
  return LANGUAGES.some((language) => language === value);
}

export function readLanguageChoice(): LanguageChoice {
  try {
    const stored = localStorage.getItem(LANGUAGE_KEY);
    return isLanguage(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

export function resolveLanguage(choice: LanguageChoice, preferences: readonly string[]): Language {
  if (choice !== "system") return choice;
  for (const preference of preferences) {
    const language = preference.toLowerCase().split(/[-_]/)[0];
    if (isLanguage(language)) return language;
  }
  return "de";
}

export function browserLanguages(): readonly string[] {
  return typeof navigator === "undefined" ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
}

export function readLanguage() {
  return resolveLanguage(readLanguageChoice(), browserLanguages());
}

export function saveLanguageChoice(choice: LanguageChoice) {
  try {
    if (choice === "system") localStorage.removeItem(LANGUAGE_KEY);
    else localStorage.setItem(LANGUAGE_KEY, choice);
  } catch {
    // Die Auswahl bleibt in der laufenden Ansicht verfügbar.
  }
}
