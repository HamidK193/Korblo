import { Redirect } from 'expo-router';

// Preisalarme stehen jetzt in „Mitteilungen“. Die Route bleibt, damit ein Tipp auf eine Push-Mitteilung
// (screen „alarme“) und alte Links weiter ankommen.
export default function AlertsRedirect() {
  return <Redirect href="/benachrichtigungen" />;
}
