import { Redirect } from 'expo-router';

// Datenschutz und Datenlöschung stehen jetzt unter „Rechtliches“. Die Einwilligungs-Schalter sind
// entfallen, solange Korblo keine Werbe- oder Analyse-Werkzeuge nutzt (consent bleibt im Zustand).
export default function PrivacyRedirect() {
  return <Redirect href="/einstellungen/rechtliches" />;
}
