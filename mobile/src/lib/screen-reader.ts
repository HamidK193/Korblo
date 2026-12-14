import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// Läuft gerade TalkBack (bzw. VoiceOver)? Folgt dem Ein- und Ausschalten, ohne die App neu zu starten.
export function useScreenReaderEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isScreenReaderEnabled().then((value) => {
      if (active) setEnabled(value);
    }, () => undefined);
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setEnabled);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return enabled;
}
