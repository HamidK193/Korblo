import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState } from 'react-native';

import { usesDemoPrices } from '@/lib/price-status';
import { hasPendingReview, maybeRequestReview, REVIEW_DELAY_MS, takePendingReview } from '@/lib/review-prompt';
import { useAppState } from '@/state/app-state';

// Im Korb: Kommt man von „Einkauf erledigt!“ zurück, fragt die App nach etwa einer Sekunde vielleicht
// nach einer Bewertung (Regeln in review-prompt.ts). Nicht, wenn der Korb vorher verlassen wurde oder die
// App im Hintergrund ist, und nie mit Beispieldaten.
export function useReviewAfterShopping(): void {
  const { trips, priceData } = useAppState();
  const completedTrips = trips.length;
  const demo = usesDemoPrices(priceData);
  useFocusEffect(useCallback(() => {
    if (!hasPendingReview()) return undefined;
    const timer = setTimeout(() => {
      if (!takePendingReview() || demo || AppState.currentState !== 'active') return;
      maybeRequestReview(completedTrips).catch(() => undefined);
    }, REVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [completedTrips, demo]));
}
