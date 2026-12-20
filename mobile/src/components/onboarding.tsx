import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Pressable, ScrollView, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LocationSetup } from '@/components/location-setup';
import { PrimaryButton, SecondaryButton } from '@/components/settings';
import { SkipHeader } from '@/components/skip-header';
import { AppText, BrandMark, CheckCircle, IconBadge, StoreBadge, type IconName } from '@/components/ui';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';
import { formatKm } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';

type Step = 'intro' | 'location' | 'stores';

const PROGRESS_STEPS: Step[] = ['location', 'stores'];

const SLIDES: { icon?: IconName; title: string; text: string }[] = [
  {
    title: 'Angebote vergleichen, bevor du losgehst',
    text: 'Suche Lebensmittel, lege sie in deinen Korb und vergleiche die beobachteten Preise. Das geht ohne Konto.',
  },
  {
    icon: { ios: 'cart.fill', android: 'shopping_cart', web: 'shopping_cart' },
    title: 'Einkauf clever aufteilen',
    text: 'Korblo rechnet aus, ob ein Markt reicht oder ob zwei Märkte zusammen günstiger sind.',
  },
  // docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“ Punkt 5.
  {
    icon: { ios: 'person.2.fill', android: 'group', web: 'group' },
    title: 'Gemeinsam einkaufen',
    text: 'Teile deinen Korb mit Partner, Familie oder WG. Neue Artikel und Haken seht ihr sofort.',
  },
  {
    icon: { ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' },
    title: 'Ehrliche Preise mit Datum',
    text: 'Jeder Preis zeigt, wann er beobachtet wurde. Preise sind Beobachtungen, im Markt kann der Preis abweichen.',
  },
];

const LAST_SLIDE = SLIDES.length - 1;

// Kurzer Start: vier Folien, dann Standort und Märkte (beides optional), danach direkt Start.
// Die kurze Einführung kommt einmal als Hinweis-Karte auf Start. Ohne Darstellungswahl: Der Wechsel
// Hell/Dunkel baut die App neu auf und flackerte hier (Profil → Darstellung).
// Fortsetzbar: Mit gesuchtem Standort beginnt die Einrichtung bei „Märkte“. Die Zurücktaste geht
// einen Schritt zurück; nur auf der ersten Folie greift das System.
export function Onboarding({ onSearch }: { onSearch?: () => void }) {
  const { storesFromOsm, completeOnboarding } = useAppState();
  const [step, setStep] = useState<Step>(storesFromOsm ? 'stores' : 'intro');
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 'stores') {
        setStep('location');
        return true;
      }
      if (step === 'location') {
        setSlide(LAST_SLIDE);
        setStep('intro');
        return true;
      }
      if (slide > 0) {
        setSlide(slide - 1);
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [step, slide]);

  if (step === 'intro') {
    // „Überspringen“ beendet alles; die Einführung kommt dann als Hinweis auf Start.
    return <Intro page={slide} onPage={setSlide} onDone={() => setStep('location')} onSkip={completeOnboarding} onSearch={onSearch} />;
  }
  if (step === 'location') {
    return <LocationStep onFound={() => setStep('stores')} onLater={completeOnboarding} />;
  }
  return <StoresStep onDone={completeOnboarding} />;
}

// Fortschritt über Standort (1 von 2) und Märkte (2 von 2).
function Progress({ step }: { step: Step }) {
  const index = PROGRESS_STEPS.indexOf(step);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Schritt ${index + 1} von ${PROGRESS_STEPS.length}`}
      style={{ flexDirection: 'row', gap: Spacing.one, paddingHorizontal: Spacing.five, paddingTop: Spacing.three }}>
      {PROGRESS_STEPS.map((item, position) => (
        <View key={item} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: position <= index ? Colors.primary : Colors.border }} />
      ))}
    </View>
  );
}

// Standort-Schritt: Die Leiste „später“ liegt unter dem Formular und hält Abstand zur
// Navigationsleiste (Android randlos, 3-Tasten- oder Gestennavigation). Abstände aus den Insets statt
// SafeAreaView, damit das erste Bild nicht nachträglich springt.
function LocationStep({ onFound, onLater }: { onFound: () => void; onLater: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: Colors.background, paddingTop: insets.top }}>
      <Progress step="location" />
      <LocationSetup edges={['left', 'right']} onSaved={onFound} />
      <View
        style={{
          paddingHorizontal: Spacing.four + Math.max(insets.left, insets.right),
          paddingTop: Spacing.two,
          paddingBottom: Spacing.four + insets.bottom,
          backgroundColor: Colors.background,
        }}>
        <SecondaryButton label="Standort später einrichten" onPress={onLater} />
      </View>
    </View>
  );
}

function Intro({ page, onPage, onDone, onSkip, onSearch }: {
  page: number; onPage: (page: number) => void; onDone: () => void; onSkip: () => void; onSearch?: () => void;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const last = page === LAST_SLIDE;

  // Folie wechseln (Weiter, Zurücktaste); gewischt wird sie über onMomentumScrollEnd gemeldet.
  useEffect(() => {
    scroller.current?.scrollTo?.({ x: page * width, animated: true });
  }, [page, width]);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    onPage(Math.min(LAST_SLIDE, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1)))));
  };

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <SkipHeader onSkip={onSkip} />

      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: page * width, y: 0 }}
        onMomentumScrollEnd={onScroll}
        style={{ flex: 1 }}>
        {SLIDES.map((item, index) => (
          <View
            key={item.title}
            accessibilityElementsHidden={index !== page}
            importantForAccessibility={index === page ? 'auto' : 'no-hide-descendants'}
            style={{ width, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.six, gap: Spacing.five }}>
            {item.icon ? <IconBadge name={item.icon} size={128} /> : <BrandMark size={128} />}
            <AppText weight="extrabold" size={28} accessibilityRole="header" style={{ textAlign: 'center', lineHeight: 34 }}>
              {item.title}
            </AppText>
            <AppText size={16} color={Colors.textSecondary} style={{ textAlign: 'center', lineHeight: 22 }}>
              {item.text}
            </AppText>
          </View>
        ))}
      </ScrollView>

      <View style={{ padding: Spacing.five, gap: Spacing.five }}>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Seite ${page + 1} von ${SLIDES.length}`}
          style={{ flexDirection: 'row', justifyContent: 'center', gap: Spacing.two }}>
          {SLIDES.map((item, index) => (
            <View key={item.title} style={{ width: index === page ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: index === page ? Colors.primary : Colors.border }} />
          ))}
        </View>
        <PrimaryButton label={last ? "Los geht's" : 'Weiter'} onPress={() => (last ? onDone() : onPage(page + 1))} />
        {onSearch ? <SecondaryButton label="Produkte suchen" onPress={onSearch} /> : null}
      </View>
    </View>
  );
}

// Märkte als kompakte Liste (Zeile 56 dp), damit 8 Märkte auf einen Bildschirm passen; „Weiter“ steht
// fest unten.
function StoresStep({ onDone }: { onDone: () => void }) {
  const { stores, activeStoreIds, toggleStore, location } = useAppState();
  const insets = useSafeAreaInsets();
  const selected = stores.filter((store) => activeStoreIds.includes(store.id)).length;

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background, paddingTop: insets.top }}>
      <Progress step="stores" />
      <View style={{ paddingHorizontal: Spacing.five, paddingTop: Spacing.four, paddingBottom: Spacing.two, gap: Spacing.one }}>
        <AppText weight="extrabold" size={24} accessibilityRole="header">
          Deine Märkte
        </AppText>
        <AppText size={14} color={Colors.textSecondary}>
          Im Umkreis von {location.radiusKm} km. Wähle, wo du einkaufst – nur diese vergleichen wir.
        </AppText>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.four, paddingBottom: Spacing.three }}>
        <View style={{ borderRadius: Radius.large, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card, overflow: 'hidden' }}>
          {stores.map((store, index) => {
            const active = activeStoreIds.includes(store.id);
            return (
              <Pressable
                key={store.id}
                onPress={() => toggleStore(store.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                accessibilityLabel={`${store.name}, ${formatKm(store.distanceKm)}`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: Spacing.three,
                  minHeight: 56,
                  paddingHorizontal: Spacing.four,
                  borderTopWidth: index === 0 ? 0 : 1,
                  borderTopColor: Colors.border,
                  backgroundColor: pressed ? Colors.tile : Colors.card,
                })}>
                <StoreBadge storeId={store.id} size="small" />
                <AppText weight="bold" size={15} numberOfLines={1} style={{ flex: 1 }}>
                  {store.name}
                </AppText>
                <AppText size={13} color={Colors.textSecondary} numberOfLines={1}>
                  {formatKm(store.distanceKm)}
                </AppText>
                <CheckCircle checked={active} />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: Spacing.four, paddingTop: Spacing.two, paddingBottom: Spacing.three + insets.bottom, gap: Spacing.one, borderTopWidth: 1, borderTopColor: Colors.border }}>
        <PrimaryButton label={`Weiter (${selected} ausgewählt)`} onPress={onDone} />
        <Pressable onPress={onDone} accessibilityRole="button" style={{ minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
          <AppText weight="bold" size={15} color={Colors.textSecondary}>
            Später
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}
