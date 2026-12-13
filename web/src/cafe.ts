import "./cafe.css";
import { CAFE_PAGE, platformOf, storeButtons } from "./cafeConfig";

// Seite /cafe: funktioniert ohne JavaScript. Hier nur Store-Knöpfe (ab dem Store-Start) und der Zähler.

const buttons = storeButtons(CAFE_PAGE, platformOf(navigator.userAgent, navigator.maxTouchPoints));
const stores = document.getElementById("stores");
if (stores && buttons.length) {
  for (const button of buttons) {
    const link = document.createElement("a");
    link.className = button.primary ? "button primary big" : "button soft big";
    link.href = button.url;
    link.rel = "noopener";
    link.textContent = button.label;
    stores.append(link);
  }
  stores.hidden = false;
  document.getElementById("apps-soon")?.setAttribute("hidden", "");
  // Mit passendem Store wird „im Browser öffnen“ zum Nebenweg.
  if (buttons.some((button) => button.primary)) document.querySelector(".button.primary.big[href='/app/']")?.classList.replace("primary", "soft");
}

// Aufruf zählen, ohne Tracking: nur +1 in der Tagessumme (public.count_page_view), keine Kennung,
// kein Cookie, nichts auf dem Gerät gespeichert. Automatisierte Browser zählen nicht.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
if (supabaseUrl && anonKey && !navigator.webdriver) {
  void fetch(`${supabaseUrl}/rest/v1/rpc/count_page_view`, {
    method: "POST",
    keepalive: true,
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_page: CAFE_PAGE.page })
  }).catch(() => undefined);
}
