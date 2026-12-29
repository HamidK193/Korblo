import { useEffect, useState } from 'react';

import { catalogProducts, getProduct, products, type Product } from '@/data/products';
import { useBasicOffers, usesRealPrices, withBasicPrices, withoutDemoPrices, type BasicOffersLookup } from '@/lib/basket-prices';
import { isBasicTypeId } from '@/lib/basics';
import { hydrateCatalogProducts } from '@/lib/catalog';
import { planForList, type ListPlan } from '@/lib/list-plan';
import { productLookup, scopedToNearby } from '@/lib/pricing';
import { useAppState, type PriceDataStatus } from '@/state/app-state';
import { usePlus } from '@/state/plus-state';

// Demo- und Katalogprodukte ohne Doppelte; Katalogeinträge gewinnen.
export function knownProducts(): Product[] {
  return [...new Map([...products, ...catalogProducts].map((product) => [product.id, product])).values()];
}

type PricedProducts = { products: Product[]; find: (id: string) => Product | undefined; loading: boolean };

// Produkte mit denselben Preisen wie in der Liste, für die Artikel `ids` (Liste, Favoriten):
// Standardprodukte (Produkttypen) mit echten Basics-Preisen je Kette, sobald geladen; sonst
// unverändert (echte Preise oder Demo). Sobald echte Preise im Spiel sind, fallen Demo-Preise weg
// (keine erfundenen Preise in Summe, Empfehlung und Ersparnis); nur ganz ohne echte Daten bleibt Demo.
// Preise zählen nur mit einer Filiale des Händlers im Umkreis (scopedToNearby, Netto je Händler).
// Bewertet werden nur die Artikel `ids`, nicht alle bekannten Produkte.
// `loading`: true, solange die echten Preise der Standardprodukte zum ersten Mal laden.
export function usePricedProducts(ids: readonly string[]): PricedProducts {
  const { priceData, nearby } = useAppState();
  const offersFor = useBasicOffers(ids, priceData.loadedAt);
  const missingTypes = [...new Set(ids.filter((id) => isBasicTypeId(id) && !getProduct(id)))].sort().join(',');
  const [typeLookup, setTypeLookup] = useState<{ ids: string; products: ReadonlyMap<string, Product> }>();
  useEffect(() => {
    if (!missingTypes) return;
    const controller = new AbortController();
    const requested = missingTypes.split(',');
    void hydrateCatalogProducts(requested, controller.signal).then(() => {
      if (controller.signal.aborted) return;
      const found = requested.flatMap((id): [string, Product][] => {
        const product = getProduct(id);
        return product ? [[id, product]] : [];
      });
      setTypeLookup({ ids: missingTypes, products: new Map(found) });
    });
    return () => controller.abort();
  }, [missingTypes, priceData.loadedAt]);
  const priced = pricedProducts(ids, offersFor, nearby, priceData, typeLookup?.products);
  const find = productLookup(priced);
  return { products: priced, find, loading: offersFor.loading || Boolean(missingTypes && typeLookup?.ids !== missingTypes) };
}

// `priceData` als Argument: ändern sich die Preise (neues Objekt), rechnet der React Compiler neu.
function pricedProducts(
  ids: readonly string[], offersFor: BasicOffersLookup, nearby: ReadonlySet<string> | null, priceData: PriceDataStatus,
  hydrated?: ReadonlyMap<string, Product>,
): Product[] {
  const withBasics = [...new Set(ids)].flatMap((id) => {
    const product = getProduct(id) ?? hydrated?.get(id);
    return product ? [scopedToNearby(withBasicPrices(product, offersFor(product.id)), nearby)] : [];
  });
  const waitingForPrices = priceData.kind === 'demo' && priceData.reloading && !priceData.loadedAt;
  return waitingForPrices || usesRealPrices(priceData.kind, withBasics)
    ? withBasics.map(withoutDemoPrices)
    : withBasics;
}

// Produkte für Liste, Korb und Einkaufsmodus (Artikel der aktiven Liste).
export function useBasketProducts(): PricedProducts {
  const { cart } = useAppState();
  return usePricedProducts(cart.map((line) => line.productId));
}

// Einkaufsplan der aktiven Liste über die aktiven Märkte, mit der gespeicherten Marktwahl.
// Liste, Marktvergleich, Einkaufsmodus und Start-Karte nutzen nur diesen Plan.
// Die gespeicherte feste Drei-Märkte-Wahl braucht Korblo Plus (docs/LISTE_PLAN.md, Regel 6a).
export function useListPlan(): { plan?: ListPlan; products: Product[]; loading: boolean } {
  const { cart, activeStoreIds, planChoice } = useAppState();
  const { active: plus } = usePlus();
  const { products: priced, loading } = useBasketProducts();
  return { plan: planForList(cart, priced, activeStoreIds, planChoice, { threeMarkets: plus }), products: priced, loading };
}
