// Packungsfoto aus dem Artikelkatalog, nur mit https-Adressen, Urheber und Lizenz.
export type PackshotFields = {
  image_url: string | null;
  image_thumb_url: string | null;
  image_source_url: string | null;
  image_license: string | null;
  image_attribution: string | null;
  // true: freigegebenes KI-Bild (mit KI aus dem Foto erzeugt); Hinweis nur auf „Datenquellen“ und im Alt-Text.
  image_ai?: boolean | null;
};

function httpsUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function catalogPackshot(article: PackshotFields) {
  const full = httpsUrl(article.image_url);
  const source = httpsUrl(article.image_source_url);
  const license = article.image_license?.trim();
  const attribution = article.image_attribution?.trim();
  if (!full || !source || !license || !attribution) return null;

  const licenseUrl = license === "CC BY-SA 3.0"
    ? "https://creativecommons.org/licenses/by-sa/3.0/"
    : httpsUrl(license);
  return { full, thumb: httpsUrl(article.image_thumb_url) ?? full, source, license, licenseUrl, attribution, ai: article.image_ai === true };
}

// Bildfelder eines Produkts aus einer Katalogzeile (kleines Bild, Urheber, Lizenz) oder null ohne gültiges Foto.
export function packshotImageFields(article: PackshotFields) {
  const packshot = catalogPackshot(article);
  if (!packshot) return null;
  return {
    imageUrl: packshot.thumb,
    imageKind: packshot.ai ? "ai_packshot" as const : "packshot" as const,
    imageCredit: {
      attribution: packshot.attribution,
      source_page: packshot.source,
      license: packshot.license,
      license_url: packshot.licenseUrl ?? packshot.source
    }
  };
}
