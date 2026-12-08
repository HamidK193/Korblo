// Fotos nur dort, wo sie genau das Produkt zeigen:
// 1. Packungsfoto des Artikels (geprüft oder aus dem Katalog, mit Urheber und Lizenz),
// 2. Fotos loser Ware (Bananen, Äpfel, Tomaten, Eier …), bei der jedes Foto der Sorte passt.
// Alles andere bekommt das Linien-Symbol der Kategorie auf Pastell (wie in der App).

const unsplash = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=480&q=80`;

type LooseProduce = {
  key: string;
  category: "Obst & Gemüse" | "Milch, Molkerei & Eier";
  // Muss auf ein ganzes Wort des normalisierten Namens passen.
  word: RegExp;
  // Wörter, bei denen das Foto nicht passt (z. B. grüne Äpfel auf einem Foto roter Äpfel).
  unless?: RegExp;
  photo: string;
};

export const LOOSE_PRODUCE: LooseProduce[] = [
  { key: "bananen", category: "Obst & Gemüse", word: /^(bio)?bananen?$/, photo: unsplash("1571771894821-ce9b6c11b08e") },
  {
    key: "aepfel", category: "Obst & Gemüse",
    word: /^((tafel|bio)?apfel|gala|elstar|braeburn|jonagold|boskoop|kanzi|pinova|jazz|envy|fuji)$/,
    unless: /^(granny|grun|gruen|smith)$/, photo: unsplash("1560806887-1e4cd0b6cbd6")
  },
  { key: "birnen", category: "Obst & Gemüse", word: /^(tafel|bio)?birnen?$/, photo: unsplash("1514756331096-242fdeb70d4a") },
  { key: "orangen", category: "Obst & Gemüse", word: /^(saft|tafel|bio)?orangen?$/, photo: unsplash("1547514701-42782101795e") },
  { key: "zitronen", category: "Obst & Gemüse", word: /^(bio)?zitronen?$/, photo: unsplash("1587496679742-bad502958fbf") },
  { key: "erdbeeren", category: "Obst & Gemüse", word: /^(bio)?erdbeeren?$/, photo: unsplash("1464965911861-746a04b4bca6") },
  // Das Foto zeigt dunkle Trauben.
  {
    key: "trauben", category: "Obst & Gemüse", word: /^(tafel|wein|bio)?trauben?$/,
    unless: /^(hell|helle|weiss|weisse|grun|grune|gruen|gruene)$/, photo: unsplash("1537640538966-79f369143f8f")
  },
  {
    key: "tomaten", category: "Obst & Gemüse",
    word: /^(rispen|cherry|cocktail|strauch|roma|fleisch|snack|dattel|cherryrispen|bio|mini)?tomaten?$/,
    photo: unsplash("1592924357228-91a4daadcfea")
  },
  { key: "gurken", category: "Obst & Gemüse", word: /^(salat|schlangen|mini|snack|bio)?gurken?$/, photo: unsplash("1604977042946-1eecc30f269e") },
  { key: "moehren", category: "Obst & Gemüse", word: /^(bund|bio)?(karotten?|mohren?|moehren?)$/, photo: unsplash("1445282768818-728615cc910a") },
  { key: "kartoffeln", category: "Obst & Gemüse", word: /^(speise|bio|fruh|drillings?)?kartoffeln?$/, photo: unsplash("1518977676601-b53f82aba655") },
  { key: "zwiebeln", category: "Obst & Gemüse", word: /^(speise|gemuse|haushalts|bio|rote)?zwiebeln?$/, photo: unsplash("1508747703725-719777637510") },
  { key: "paprika", category: "Obst & Gemüse", word: /^(spitz|bio|gemuse)?paprikas?$/, photo: unsplash("1563565375-f3fdfdbefa83") },
  { key: "salat", category: "Obst & Gemüse", word: /^(kopf|eisberg|feld|romana|lollo|endivien|bio)?salat$/, photo: unsplash("1622206151226-18ca2c9ab4a1") },
  { key: "brokkoli", category: "Obst & Gemüse", word: /^(bio)?(brokkoli|broccoli)$/, photo: unsplash("1459411621453-7b03977f4bfc") },
  { key: "eier", category: "Milch, Molkerei & Eier", word: /^[a-z]*eier$/, photo: unsplash("1582722872445-44dc5f7e3c8f") }
];

// Verarbeitete Ware zeigt nie das Foto der rohen Frucht (Saft, Chips, Konfitüre …).
const PROCESSED = /(saft|nektar|schorle|smoothie|chips|konfit|marmelad|sirup|puree|pueree|riegel|kuchen|getrocknet|ketchup|sauce|sosse|likor|likoer|mark$|mus$)/;
// Getränke und Flüssigkeiten werden in Litern verkauft, lose Ware nie.
const LIQUID = /\d\s*(ml|cl|l|liter)\b/i;

function normalizedWords(value: string) {
  return value
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export function looseProducePhoto(product: { name: string; category: string; packageSize?: string }): string | undefined {
  if (LIQUID.test(product.packageSize ?? "")) return undefined;
  const words = normalizedWords(product.name);
  if (words.some((word) => PROCESSED.test(word))) return undefined;
  const match = LOOSE_PRODUCE.find((item) =>
    item.category === product.category
    && words.some((word) => item.word.test(word))
    && !words.some((word) => item.unless?.test(word))
  );
  return match?.photo;
}

export type ImageCredit = { attribution: string; source_page: string; license: string; license_url: string };

// Open-Food-Facts-Fotos (CC BY-SA 3.0): Urheber und Produktseite aus der Bild-URL ableiten.
export function openFoodFactsCredit(url: string): ImageCredit | undefined {
  const match = /^https:\/\/images\.openfoodfacts\.org\/images\/products\/([\d/]+)\/[^/]+$/.exec(url);
  if (!match) return undefined;
  const gtin = match[1].replace(/\//g, "");
  return {
    attribution: "Open Food Facts contributors",
    source_page: `https://world.openfoodfacts.org/product/${gtin}`,
    license: "CC BY-SA 3.0",
    license_url: "https://creativecommons.org/licenses/by-sa/3.0/"
  };
}
