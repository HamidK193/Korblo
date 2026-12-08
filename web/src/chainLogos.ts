// Händlerlogos wie in der App (mobile/assets/images/stores/): PNG-Renderings gemeinfreier
// Wikimedia-Commons-Dateien, Marken der jeweiligen Händler (siehe THIRD_PARTY_NOTICES.md).
import type { ChainId } from "./chains";
import aldi from "./assets/stores/aldi.png";
import aldiNord from "./assets/stores/aldi_nord.png";
import edeka from "./assets/stores/edeka.png";
import kaufland from "./assets/stores/kaufland.png";
import lidl from "./assets/stores/lidl.png";
import netto from "./assets/stores/netto.png";
import norma from "./assets/stores/norma.png";
import penny from "./assets/stores/penny.png";
import rewe from "./assets/stores/rewe.png";

export const chainLogos: Record<ChainId, string> = {
  lidl,
  aldi_nord: aldiNord,
  aldi,
  rewe,
  edeka,
  kaufland,
  penny,
  netto,
  norma
};
