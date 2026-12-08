// Erzeugt von scripts/install_basic_images.py, nicht von Hand ändern.
// Basics mit freigegebenem KI-Bild unter public/ki-basics/<id>.jpg.
export const KI_BASIC_IDS: ReadonlySet<string> = new Set([
]);

export function kiBasicImageUrl(id: string): string | undefined {
  return KI_BASIC_IDS.has(id) ? `${import.meta.env.BASE_URL}ki-basics/${id}.jpg` : undefined;
}
