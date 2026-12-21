import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { browserLanguages, readLanguageChoice, resolveLanguage, saveLanguageChoice, type Language, type LanguageChoice } from "./preferences";
import { translator, type Translate } from "./messages";

type LanguageContext = { language: Language; choice: LanguageChoice; setChoice: (choice: LanguageChoice) => void; t: Translate };

const LanguageContext = createContext<LanguageContext>({ language: "de", choice: "system", setChoice: () => undefined, t: translator("de") });

export function useLanguage() {
  return useContext(LanguageContext);
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [choice, setSelected] = useState(readLanguageChoice);
  const [preferences, setPreferences] = useState(browserLanguages);
  const language = resolveLanguage(choice, preferences);
  const t = useMemo(() => translator(language), [language]);

  useEffect(() => {
    const update = () => setPreferences(browserLanguages());
    window.addEventListener("languagechange", update);
    return () => window.removeEventListener("languagechange", update);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t("entry.app.title");
  }, [language, t]);

  const setChoice = (next: LanguageChoice) => {
    saveLanguageChoice(next);
    setSelected(next);
  };
  return <LanguageContext.Provider value={{ language, choice, setChoice, t }}>{children}</LanguageContext.Provider>;
}
