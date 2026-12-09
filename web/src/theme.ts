import { useEffect, useState } from "react";

// Darstellung: „system“ folgt dem Gerät, „light“/„dark“ sind feste Wahl (lokal gespeichert).
// public/theme-init.js setzt die Wahl schon vor dem ersten Zeichnen.
export type ThemeChoice = "system" | "light" | "dark";
export const THEME_KEY = "korblo-theme-v1";
export const THEME_OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "Automatisch" },
  { value: "light", label: "Hell" },
  { value: "dark", label: "Dunkel" }
];
const META_COLORS = { light: "#FFF1DE", dark: "#241A30" } as const;

export function readThemeChoice(): ThemeChoice {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

function systemDark() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches === true;
}

export function resolveTheme(choice: ThemeChoice, prefersDark: boolean): "light" | "dark" {
  return choice === "system" ? (prefersDark ? "dark" : "light") : choice;
}

function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
  // Je ein Meta für Hell und Dunkel (media): bei „Automatisch“ behält jedes seine Farbe, sonst gilt die Wahl.
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    const own = meta.media ? (meta.media.includes("dark") ? "dark" : "light") : resolveTheme(choice, systemDark());
    meta.setAttribute("content", META_COLORS[choice === "system" ? own : choice]);
  });
}

const listeners = new Set<(choice: ThemeChoice) => void>();

export function setThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Speicher gesperrt: Wahl gilt nur bis zum Neuladen.
  }
  applyTheme(choice);
  listeners.forEach((listener) => listener(choice));
}

export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>(readThemeChoice);
  const [prefersDark, setPrefersDark] = useState(systemDark);
  useEffect(() => {
    listeners.add(setChoice);
    const query = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onChange = () => {
      setPrefersDark(query.matches);
      applyTheme(readThemeChoice());
    };
    query?.addEventListener("change", onChange);
    applyTheme(readThemeChoice());
    return () => {
      listeners.delete(setChoice);
      query?.removeEventListener("change", onChange);
    };
  }, []);
  return { choice, resolved: resolveTheme(choice, prefersDark), setChoice: setThemeChoice };
}
