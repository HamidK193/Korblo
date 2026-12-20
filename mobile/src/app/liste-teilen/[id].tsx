import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Share, View } from 'react-native';

import { PlusRequiredNote } from '@/components/plus-required';
import { Group, PrimaryButton, Row, SecondaryButton } from '@/components/settings';
import { SheetScroll } from '@/components/sheet';
import { SheetHeader } from '@/components/sheet-header';
import { AppText, SupportingText } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { getProduct, type Product } from '@/data/products';
import { hydrateCatalogProducts } from '@/lib/catalog';
import { displayNameFor, listRoute } from '@/lib/cloud-lists';
import {
  createInvite,
  DEFAULT_GROUP,
  familyErrorText,
  GROUP_FULL_TEXT,
  inviteMessage,
  isGroupFull,
  isPlusRequiredError,
  PLUS_REQUIRED_TEXT,
} from '@/lib/family';
import { dismissShareHint } from '@/lib/share-hint';
import { MAX_SHARED_ITEMS, shareLink, shareText } from '@/lib/share-list';
import { useBasketProducts } from '@/lib/use-basket';
import { useAppState, type ShoppingList } from '@/state/app-state';
import { useFamily } from '@/state/family-state';

// Texte aus docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“ Punkt 2.
export const TOGETHER_TEXT = 'Lade Partner, Familie oder WG ein. Neue Artikel und Haken seht ihr sofort. Zu zweit kostenlos.';
export const COPY_TEXT = 'Spätere Änderungen kommen nicht an.';

// Nach dem Anmelden wartet „Gemeinsam bearbeiten“ kurz, bis der Korb im Konto liegt: Dann wird er in die
// Gruppe verschoben, statt dass der Abgleich nebenher eine zweite Konto-Liste anlegt. Danach geht es auch so weiter.
const ACCOUNT_WAIT_MS = 3000;

type Failure = { text: string; plus: boolean };

// „Gemeinsam bearbeiten“: ohne Konto zur Anmeldung und danach weiter; mit Konto den Korb in eine Gruppe legen
// (keine Gruppe: „Mein Haushalt“ ohne Abfrage; mehrere: wählen) und sofort den Einladungslink teilen.
// Nutzt dieselben Wege wie „Familie & Gruppen“ (state/family-state.tsx, lib/family.ts).
function useShareTogether(list: ShoppingList | undefined, autoStart: boolean) {
  const { session, households, members, limits, loading, personalHouseholdId, createGroup, shareListWithGroup } = useFamily();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure>();
  const [picking, setPicking] = useState(false);
  // Gewünscht, aber Konto oder Gruppen sind noch nicht bereit: geht von selbst weiter, sobald sie es sind.
  const [pending, setPending] = useState(autoStart);
  const [waited, setWaited] = useState(false);
  const loginAsked = useRef(false);
  const away = useRef(false);
  const signedIn = Boolean(session);
  const inAccount = Boolean(list?.shared);

  const run = async (chosen?: string) => {
    if (!list || !session) return;
    setPicking(false);
    const route = listRoute(list, personalHouseholdId);
    const existing = route === 'group' ? list.shared?.householdId : chosen ?? (households.length === 1 ? households[0].id : undefined);
    if (!existing && households.length > 1) {
      setPicking(true);
      return;
    }
    setBusy(true);
    setError(undefined);
    // Als Kette statt try/finally, damit der React Compiler die Datei nicht überspringt.
    const steps = async () => {
      const groupId = existing ?? await createGroup(DEFAULT_GROUP.name, DEFAULT_GROUP.kind, DEFAULT_GROUP.emoji, displayNameFor(session.user.email));
      if (route !== 'group') await shareListWithGroup(list, groupId);
      const limit = existing ? limits[groupId] : undefined;
      const count = existing ? members.filter((member) => member.householdId === groupId).length : 1;
      if (isGroupFull(limit, count)) {
        // Der Korb ist jetzt gemeinsam; für eine weitere Person ist in der Gruppe kein Platz.
        dismissShareHint();
        setError(limit && !limit.plus ? { text: PLUS_REQUIRED_TEXT, plus: true } : { text: GROUP_FULL_TEXT, plus: false });
        return;
      }
      const code = await createInvite(groupId);
      const name = households.find((household) => household.id === groupId)?.name ?? DEFAULT_GROUP.name;
      const result = await Share.share({ message: inviteMessage(name, code) });
      // Eingeladen: Hinweis-Karte dauerhaft aus, zurück zum Korb (dort steht jetzt „Gemeinsam mit …“).
      if (result.action !== Share.dismissedAction) {
        dismissShareHint();
        router.back();
      }
    };
    await steps()
      .catch((failure: unknown) => setError({ text: familyErrorText(failure), plus: isPlusRequiredError(failure) }))
      .then(() => setBusy(false));
  };

  // Stets der neueste Ablauf (mit dem aktuellen Korb und den geladenen Gruppen) für den Effekt unten.
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });

  // Weitermachen, sobald es geht: ohne Konto einmal zur Anmeldung, dann auf die Gruppen warten.
  // Der Ablauf selbst startet im nächsten Takt, nicht mitten im Effekt.
  useEffect(() => {
    if (!pending || busy) return undefined;
    if (!signedIn) {
      if (!loginAsked.current) {
        loginAsked.current = true;
        router.push('/konto');
      }
      return undefined;
    }
    if (loading || (!inAccount && !waited)) return undefined;
    const timer = setTimeout(() => {
      setPending(false);
      void runRef.current();
    }, 0);
    return () => clearTimeout(timer);
  }, [pending, busy, signedIn, loading, inAccount, waited]);

  useEffect(() => {
    if (!pending || !signedIn || loading || inAccount) return undefined;
    const timer = setTimeout(() => setWaited(true), ACCOUNT_WAIT_MS);
    return () => clearTimeout(timer);
  }, [pending, signedIn, loading, inAccount]);

  // Von der Anmeldung ohne Konto zurück: nicht weiter warten.
  useFocusEffect(useCallback(() => {
    if (away.current && loginAsked.current && !signedIn) {
      loginAsked.current = false;
      setPending(false);
    }
    away.current = false;
    return () => {
      away.current = true;
    };
  }, [signedIn]));

  return {
    busy: busy || pending,
    error,
    picking,
    households,
    start: () => {
      setError(undefined);
      setPending(true);
    },
    choose: (householdId: string) => void run(householdId),
    cancel: () => setPicking(false),
  };
}

// Korb teilen: zuerst gemeinsam bearbeiten (Gruppe, live), darunter eine Kopie als Link
// (korblo.de/app/?cart=…), die den Korb im Browser öffnet.
export default function ShareListScreen() {
  const { id, start } = useLocalSearchParams<{ id: string; start?: string }>();
  const { lists, activeListId } = useAppState();
  const basket = useBasketProducts();
  const list = lists.find((item) => item.id === id);
  const together = useShareTogether(list, start === 'gemeinsam');
  // Artikel, die noch nicht geladen sind (z. B. Katalogartikel einer anderen Liste), nachschlagen;
  // im Zustand, damit der Text sie sicher neu liest.
  const [hydrated, setHydrated] = useState<ReadonlyMap<string, Product>>(new Map());
  const ids = list?.lines.map((line) => line.productId).join(',') ?? '';
  useEffect(() => {
    if (!ids) return;
    const controller = new AbortController();
    void hydrateCatalogProducts(ids.split(','), controller.signal).then(() => {
      if (controller.signal.aborted) return;
      setHydrated(new Map(ids.split(',').flatMap((productId): [string, Product][] => {
        const product = getProduct(productId);
        return product ? [[productId, product]] : [];
      })));
    });
    return () => controller.abort();
  }, [ids]);

  if (!list) {
    return (
      <SheetScroll contentContainerStyle={{ padding: Spacing.four }}>
        <AppText>Diesen Korb gibt es nicht mehr.</AppText>
      </SheetScroll>
    );
  }

  // Dieselben Titel wie in der Liste (bei der aktiven Liste mit den Basics-Namen).
  const text = shareText(list, (productId) =>
    (list.id === activeListId ? basket.find(productId) : undefined) ?? hydrated.get(productId) ?? getProduct(productId));
  const empty = list.lines.length === 0;
  const copy = () => Share.share({ message: `${text}\n\nIn Korblo öffnen: ${shareLink(list)}` });

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, gap: Spacing.five, paddingBottom: Spacing.six }}>
      <View style={{ gap: Spacing.one }}>
        <SheetHeader title="Korb teilen" />
        {lists.length > 1 ? <SupportingText>{list.emoji} {list.name}</SupportingText> : null}
      </View>

      <View style={{ gap: Spacing.two }}>
        <PrimaryButton label={together.busy ? 'Wird vorbereitet …' : 'Gemeinsam bearbeiten'} disabled={together.busy} onPress={together.start} />
        <SupportingText>{TOGETHER_TEXT}</SupportingText>
      </View>

      {together.picking ? (
        <Group title="Gruppe wählen">
          {together.households.map((household) => (
            <Row key={household.id} label={`${household.emoji} ${household.name}`} onPress={() => together.choose(household.id)} />
          ))}
          <Row label="Abbrechen" last onPress={together.cancel} />
        </Group>
      ) : null}

      {together.error?.plus ? (
        <PlusRequiredNote text={together.error.text} />
      ) : together.error ? (
        <AppText size={13} color={Colors.danger} accessibilityLiveRegion="polite">{together.error.text}</AppText>
      ) : null}

      <View style={{ gap: Spacing.two }}>
        {empty ? null : <SecondaryButton label="Als Kopie senden" onPress={copy} />}
        <SupportingText>
          {empty
            ? 'Der Korb ist noch leer.'
            : `${COPY_TEXT}${list.lines.length > MAX_SHARED_ITEMS ? ` Der Link enthält die ersten ${MAX_SHARED_ITEMS} Artikel.` : ''}`}
        </SupportingText>
      </View>
    </SheetScroll>
  );
}
