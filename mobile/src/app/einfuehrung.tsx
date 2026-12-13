import { router } from 'expo-router';

import { Tutorial } from '@/components/tutorial';
import { useAppState } from '@/state/app-state';

// Kurze Einführung (5 Karten) später aufrufen: Profil → Hilfe → Einführung ansehen oder die Hinweis-Karte auf Start.
export default function TutorialScreen() {
  const { markTutorialSeen } = useAppState();
  return (
    <Tutorial
      onClose={() => {
        markTutorialSeen();
        if (router.canGoBack()) router.back();
        else router.replace('/');
      }}
    />
  );
}
