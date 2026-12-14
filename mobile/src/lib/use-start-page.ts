import { useEffect, useState } from 'react';

import type { StoreId } from '@/data/stores';
import { openStartGate, START_GATE_AFTER_ANSWER_MS } from '@/lib/start-gate';
import { loadStartPage, placeCenter, startKey, startParams, type StartPage } from '@/lib/start-page';
import { supabase } from '@/lib/supabase';
import { useAppState } from '@/state/app-state';

type StartState = { key: string; status: 'loading' | 'ok' | 'failed'; page?: StartPage };

// Startreihen aus start_page für den gewählten Ort, Umkreis und „Meine Märkte“. `page` ist die neueste Antwort und
// bleibt stehen, bis die nächste da ist (z. B. nach einem anderen Umkreis). Ohne Standort, ohne Supabase und nach
// einem Fehler ist `page` undefined: Dann baut Start die Reihen wie bisher aus allen Preisen. `loading`: Die erste
// Antwort steht noch aus. Mit jedem neuen Preisstand fragt Start erneut; innerhalb von 10 Minuten kommt die Antwort
// aus dem Zwischenspeicher. Die erste Antwort (oder ein Fehler) gibt die große Preisabfrage frei (lib/start-gate.ts).
export function useStartPage(): { page?: StartPage; loading: boolean } {
  const { location, storesFromOsm, activeStoreIds, priceData } = useAppState();
  const wanted = Boolean(supabase) && storesFromOsm;
  const { plz, city, radiusKm } = location;
  const chainsKey = [...activeStoreIds].sort().join(',');
  const [state, setState] = useState<StartState>({ key: '', status: 'loading' });

  useEffect(() => {
    if (!wanted) {
      openStartGate();
      return;
    }
    let current = true;
    const chains = chainsKey ? (chainsKey.split(',') as StoreId[]) : [];
    void placeCenter({ plz, city })
      .then((center) => {
        if (!center) throw new Error('Ort unbekannt');
        const params = startParams(center, radiusKm, chains);
        const key = startKey(params);
        if (current) setState((previous) => (previous.key === key ? previous : { key, status: 'loading', page: previous.page }));
        return loadStartPage(params).then((page) => {
          if (current) setState({ key, status: 'ok', page });
          openStartGate(START_GATE_AFTER_ANSWER_MS);
        });
      })
      .catch(() => {
        if (current) setState((previous) => ({ key: previous.key, status: 'failed' }));
        openStartGate();
      });
    return () => {
      current = false;
    };
  }, [wanted, plz, city, radiusKm, chainsKey, priceData.loadedAt]);

  if (!wanted || state.status === 'failed') return { loading: false };
  return { page: state.page, loading: !state.page };
}
