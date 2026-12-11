import "./landing.css";

// Erklärungsseite (/). Ohne JavaScript funktioniert alles (Formular geht per GET an /app/?plz=…);
// hier nur: PLZ-Feld auf Ziffern begrenzen.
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
