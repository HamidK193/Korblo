import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { pastel } from '@/components/category-icon';
import { LocationSetup } from '@/components/location-setup';
import { PrimaryButton, SecondaryButton } from '@/components/settings';
import { Tutorial, TUTORIAL_CARDS } from '@/components/tutorial';
import { AppText, BrandMark, DisplayText, Icon, IconBadge, Segmented, StoreBadge, type IconName } from '@/components/ui';
import { Colors, Inset, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { THEME_OPTIONS, useThemePreference } from '@/lib/color-scheme';
import { useAppState } from '@/state/app-state';

type Step = 'intro' | 'location' | 'stores' | 'offer' | 'tutorial';

const PROGRESS_STEPS: Step[] = ['location', 'stores'];

const SLIDES: { icon?: IconName; title: string; text: string }[] = [
  {
    title: 'Preise vergleichen, bevor du losgehst',
    text: 'Sieh auf einen Blick, wo Butter, Milch und Co. in deiner Nähe gerade am günstigsten sind.',
  },
  {
    icon: { ios: 'cart.fill', android: 'shopping_cart', web: 'shopping_cart' },
    title: 'Einkauf clever aufteilen',
    text: 'Korblo rechnet aus, ob sich ein Markt reicht oder ob zwei Märkte zusammen günstiger sind.',
  },
  {
    icon: { ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' },
    title: 'Ehrliche Preise mit Datum',
    text: 'Jeder Preis zeigt, wann er beobachtet wurde. Preise sind Beobachtungen, im Markt kann er abweichen.',
  },
];

// Kurzer Start: Nutzen zeigen, dann PLZ und Märkte optional einrichten.
// Zum Schluss einmalig die kurze Einführung anbieten (nie erzwungen).
export function Onboarding() {
  const { storesFromOsm, completeOnboarding, tutorialSeen, markTutorialSeen } = useAppState();
  const [selectedStep, setStep] = useState<Step>('intro');
  const step: Step = selectedStep === 'location' && storesFromOsm ? 'stores' : selectedStep;
  const finish = () => (tutorialSeen ? completeOnboarding() : setStep('offer'));
  const start = () => {
    markTutorialSeen();
    completeOnboarding();
  };

  if (step === 'intro') {
    // „Überspringen“ beendet alles mit einem Tipp; die Einführung kommt dann als Hinweis auf Start.
    return <Intro onDone={() => setStep('location')} onSkip={completeOnboarding} />;
  }
  if (step === 'offer') {
    return <TutorialOffer onWatch={() => setStep('tutorial')} onSkip={start} />;
  }
  if (step === 'tutorial') {
    return <Tutorial onClose={start} />;
  }
  if (step === 'location') {
    return (
      <LocationStep onLater={finish} />
    );
  }

  const progress = PROGRESS_STEPS.indexOf(step);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }}>
      <View style={{ flexDirection: 'row', gap: Spacing.one, paddingHorizontal: Spacing.five, paddingTop: Spacing.three }}>
        {PROGRESS_STEPS.map((item, index) => (
          <View key={item} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: index <= progress ? Colors.primary : Colors.border }} />
        ))}
      </View>
      {step === 'stores' ? <StoresStep onDone={finish} onSkip={finish} /> : null}
    </SafeAreaView>
  );
}

// Standort-Schritt: Die Leiste „später“ liegt unter dem Formular statt darüber und hält Abstand
// zur Navigationsleiste (Android randlos, 3-Tasten- oder Gestennavigation).
// SafeAreaView addiert den unteren Systemabstand zum eigenen Innenabstand.
function LocationStep({ onLater }: { onLater: () => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <LocationSetup edges={['top', 'left', 'right']} />
      <SafeAreaView edges={['bottom', 'left', 'right']}
        style={{ paddingHorizontal: Spacing.four, paddingTop: Spacing.two, paddingBottom: Spacing.four, backgroundColor: Colors.background }}>
        <SecondaryButton label="Standort später einrichten" onPress={onLater} />
      </SafeAreaView>
    </View>
  );
}

function Intro({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const last = page === SLIDES.length - 1;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  const next = () => {
    if (last) {
      onDone();
      return;
    }
    scroller.current?.scrollTo({ x: (page + 1) * width, animated: true });
    setPage(page + 1);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }}>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: Spacing.five, paddingTop: Spacing.two }}>
        <Pressable onPress={onSkip} accessibilityRole="button" style={{ minHeight: TOUCH, paddingHorizontal: Spacing.two, justifyContent: 'center' }}>
          <AppText weight="semibold" size={15} color={Colors.textSecondary}>
            Überspringen
          </AppText>
        </Pressable>
      </View>

      <ScrollView ref={scroller} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} style={{ flex: 1 }}>
        {SLIDES.map((slide, index) => (
          <View key={slide.title} style={{ width, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.six, gap: Spacing.five }}>
            {slide.icon ? <IconBadge name={slide.icon} size={128} /> : <BrandMark size={128} />}
            <AppText weight="extrabold" size={28} style={{ textAlign: 'center', lineHeight: 34 }}>
              {slide.title}
            </AppText>
            <AppText size={16} color={Colors.textSecondary} style={{ textAlign: 'center', lineHeight: 22 }}>
              {slide.text}
            </AppText>
            {index === 0 ? <ThemeChoice /> : null}
          </View>
        ))}
      </ScrollView>

      <View style={{ padding: Spacing.five, gap: Spacing.five }}>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: Spacing.two }}>
          {SLIDES.map((slide, index) => (
            <View
              key={slide.title}
              style={{ width: index === page ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: index === page ? Colors.primary : Colors.border }}
            />
          ))}
        </View>
        <PrimaryButton label={last ? "Los geht's" : 'Weiter'} onPress={next} />
      </View>
    </SafeAreaView>
  );
}

// Gleich auf der ersten Seite: Hell, Dunkel oder wie das Gerät. Später unter Profil → Darstellung.
// Steht auf der ersten Seite, weil sich die App beim Wechsel neu aufbaut und dort wieder beginnt.
function ThemeChoice() {
  const { preference, setPreference } = useThemePreference();
  return (
    <View style={{ alignSelf: 'stretch', gap: Spacing.two }}>
      <AppText weight="bold" size={13} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
        Darstellung
      </AppText>
      <Segmented label="Darstellung" options={THEME_OPTIONS} value={preference} onChange={setPreference} />
      <AppText size={12} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
        Später änderbar unter Profil → Darstellung.
      </AppText>
    </View>
  );
}

// Letzter Schritt: Einführung ansehen oder direkt loslegen.
function TutorialOffer({ onWatch, onSkip }: { onWatch: () => void; onSkip: () => void }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }}>
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: PAGE, gap: Spacing.five }}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={{ height: 180, borderRadius: Radius.hero, backgroundColor: pastel('lavender'), alignItems: 'center', justifyContent: 'center' }}>
          <BrandMark size={96} />
        </View>
        <View style={{ gap: Spacing.three }}>
          <DisplayText size={28} accessibilityRole="header" style={{ lineHeight: 32 }}>Kurze Einführung?</DisplayText>
          <AppText size={16} style={{ lineHeight: 23 }}>
            In {TUTORIAL_CARDS.length} Karten zeigen wir dir, was nicht von selbst klar ist: Liste, Märkte, Einkaufsmodus, Teilen, Konto und Preise.
          </AppText>
          <AppText size={13} color={Colors.textSecondary}>Du findest sie später unter Profil → Hilfe & Feedback.</AppText>
        </View>
      </View>
      <View style={{ paddingHorizontal: PAGE, paddingBottom: Spacing.four, gap: 10 }}>
        <Pressable onPress={onWatch} accessibilityRole="button"
          style={({ pressed }) => ({ minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, backgroundColor: pressed ? Colors.actionPressed : Colors.action })}>
          <AppText weight="extrabold" size={16} color="#FFFFFF">Kurze Einführung ansehen</AppText>
        </Pressable>
        <Pressable onPress={onSkip} accessibilityRole="button"
          style={({ pressed }) => ({ minHeight: TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, backgroundColor: pressed ? Colors.butterSoft : 'transparent' })}>
          <AppText weight="extrabold" size={16}>Direkt loslegen</AppText>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function StepHeader({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <View style={{ alignItems: 'center', gap: Spacing.three }}>
      <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: Colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={44} color={Colors.primary} />
      </View>
      <AppText weight="extrabold" size={26} style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      <AppText size={15} color={Colors.textSecondary} style={{ textAlign: 'center', lineHeight: 21 }}>
        {text}
      </AppText>
    </View>
  );
}

function StoresStep({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const { stores, activeStoreIds, toggleStore, location } = useAppState();

  return (
    <ScrollView contentContainerStyle={{ padding: Spacing.five, gap: Spacing.five }}>
      <StepHeader
        icon={{ ios: 'storefront.fill', android: 'storefront', web: 'storefront' }}
        title="Deine Märkte (optional)"
        text={`Diese Märkte haben wir im Umkreis von ${location.radiusKm} km gefunden. Wähle, wo du einkaufst – nur diese vergleichen wir.`}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three }}>
        {stores.map((store) => {
          const active = activeStoreIds.includes(store.id);
          return (
            <Pressable
              key={store.id}
              onPress={() => toggleStore(store.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active }}
              style={{
                width: '47%',
                flexGrow: 1,
                alignItems: 'center',
                gap: Spacing.two,
                padding: Inset.card,
                borderRadius: Radius.large,
                borderWidth: active ? 2 : 1,
                borderColor: active ? Colors.primary : Colors.border,
                backgroundColor: Colors.card,
              }}>
              <View style={{ position: 'absolute', top: Spacing.two, right: Spacing.two }}>
                <Icon
                  name={active ? { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' } : { ios: 'circle', android: 'radio_button_unchecked', web: 'radio_button_unchecked' }}
                  size={22}
                  color={active ? Colors.primary : Colors.border}
                />
              </View>
              {/* Logo in voller Größe statt hochskaliert (sonst unscharf). */}
              <View style={{ marginVertical: Spacing.two }}>
                <StoreBadge storeId={store.id} size="large" />
              </View>
              <AppText weight="bold" size={15} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {store.name}
              </AppText>
              <AppText size={12} color={Colors.textSecondary} numberOfLines={1}>
                {store.distanceKm.toLocaleString('de-DE')} km entfernt
              </AppText>
            </Pressable>
          );
        })}
      </View>
      <PrimaryButton label={`Weiter (${activeStoreIds.length} ausgewählt)`} onPress={onDone} />
      <SecondaryButton label="Märkte später auswählen" onPress={onSkip} />
    </ScrollView>
  );
}
