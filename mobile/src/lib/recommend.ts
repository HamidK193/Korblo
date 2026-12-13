import { Share } from 'react-native';

// „Korblo weiterempfehlen“ (Profil → Hilfe): teilt über das System-Teilen. Gleicher Text auf dem
// iPhone (Wording.recommendText) und in docs/BRANDING.md; ohne „Preise in deiner Nähe“ (docs/MARKETING.md).
export const RECOMMEND_TEXT = 'Korblo: Supermarkt-Angebote vergleichen, Korb planen, gemeinsam Preise sammeln. https://korblo.de';

export function recommendKorblo(): void {
  Share.share({ message: RECOMMEND_TEXT }).catch(() => undefined);
}
