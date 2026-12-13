import { Alert, Linking } from 'react-native';

// Externe Seite öffnen; ohne Browser passiert sonst einfach nichts. Dann die Adresse nennen.
export function openLink(url: string): void {
  Linking.openURL(url).catch(() => Alert.alert('Link lässt sich nicht öffnen', `Die Adresse ist ${url}`));
}
