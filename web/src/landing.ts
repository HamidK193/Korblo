import "./landing.css";
import { landingMessages } from "./locales/landing";
import { LANGUAGES, isLanguage, readLanguageChoice, resolveLanguage, browserLanguages, saveLanguageChoice } from "./locales/preferences";

const languageMenu = document.querySelector<HTMLSelectElement>("#landing-language");
let languageChoice = readLanguageChoice();

function updateLanguage() {
  const language = resolveLanguage(languageChoice, browserLanguages());
  document.documentElement.lang = language;
  document.title = landingMessages.title[LANGUAGES.indexOf(language)];
  const attributes = ["aria-label", "alt", "placeholder"] as const;
  const text = (key: string | null) => key && Object.hasOwn(landingMessages, key)
    ? landingMessages[key as keyof typeof landingMessages][LANGUAGES.indexOf(language)]
    : undefined;
  for (const element of document.querySelectorAll("[data-i18n]")) {
    const translated = text(element.getAttribute("data-i18n"));
    if (translated) element.textContent = translated;
  }
  for (const attribute of attributes) {
    const marker = `data-i18n-${attribute}`;
    for (const element of document.querySelectorAll(`[${marker}]`)) {
      const translated = text(element.getAttribute(marker));
      if (translated) element.setAttribute(attribute, translated);
    }
  }
}

if (languageMenu) {
  languageMenu.value = languageChoice;
  languageMenu.closest("label")?.removeAttribute("hidden");
  languageMenu.addEventListener("change", () => {
    languageChoice = isLanguage(languageMenu.value) ? languageMenu.value : "system";
    saveLanguageChoice(languageChoice);
    updateLanguage();
  });
}
window.addEventListener("languagechange", updateLanguage);
updateLanguage();

// Das Formular funktioniert auch ohne JavaScript per GET an /app/?plz=….
const plz = document.querySelector<HTMLInputElement>("#plz");
plz?.addEventListener("input", () => {
  const digits = plz.value.replace(/\D/g, "").slice(0, 5);
  if (digits !== plz.value) plz.value = digits;
});

// Basics-Bilder nur aus der Datenbank (Tabelle basic_images, Betreiberentscheidung 11.12.2026): Die Seite
// bringt keine eigenen Bilder mit; ohne Netz bleiben die Felder leer.
const pictures = [...document.querySelectorAll<HTMLImageElement>("img[data-basic]")];
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const basicIds = [...new Set(pictures.map((image) => image.dataset.basic ?? ""))].filter((id) => /^[a-z0-9_]{1,64}$/.test(id));
if (basicIds.length && supabaseUrl && anonKey) {
  fetch(`${supabaseUrl}/rest/v1/basic_images?select=basic_type,thumb_url&basic_type=in.(${basicIds.join(",")})`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` }
  })
    .then((response) => (response.ok ? response.json() : []))
    .then((rows: { basic_type: string; thumb_url: string }[]) => {
      const urls = new Map(rows.filter((row) => row.thumb_url?.startsWith("https://")).map((row) => [row.basic_type, row.thumb_url]));
      for (const image of pictures) {
        const url = urls.get(image.dataset.basic ?? "");
        if (url) image.src = url;
      }
    })
    .catch(() => undefined);
}
