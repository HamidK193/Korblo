import { router } from 'expo-router';

import { Tutorial } from '@/components/tutorial';
import { useAppState } from '@/state/app-state';

// Kurze Einführung später aufrufen (Profil → Hilfe & Feedback, Hinweis auf Start).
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
