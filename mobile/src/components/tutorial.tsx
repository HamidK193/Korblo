import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  AccessibilityInfo, Pressable, ScrollView, useWindowDimensions, View,
  type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { pastel, type PastelName } from '@/components/category-icon';
import { MapPin } from '@/components/map-pin';
import { AppText, CheckCircle, DisplayText, Icon, Kicker, ObservedDate, Segmented, type IconName } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { formatEuro } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';

// Kurze Einführung: nur was nicht selbsterklärend ist. Die Bilder sind kleine Nachbauten aus
// echten Bausteinen der App (keine Screenshots) mit Beispielnamen statt echter Märkte und Preise.

export type TutorialCard = { key: string; tint: PastelName; title: string; text: string; visual: () => ReactNode };

const noop = () => undefined;

// Ein Datum vor `days` Tagen als ISO-Tag, damit das Beispiel „alt“ und „frisch“ immer stimmt.
function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function MiniCard({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[{ alignSelf: 'stretch', borderRadius: Radius.row, backgroundColor: Colors.card, padding: 10, gap: 8 }, style]}>{children}</View>;
}

function MiniRow({ checked, title, meta, right, circle = true }: {
  checked?: boolean; title: string; meta?: string; right?: ReactNode; circle?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      {circle ? <CheckCircle checked={Boolean(checked)} /> : null}
      <View style={{ flex: 1 }}>
        <AppText weight="extrabold" size={14} color={checked ? Colors.textSecondary : Colors.text}
          style={{ textDecorationLine: checked ? 'line-through' : 'none' }}>
          {title}
        </AppText>
        {meta ? <AppText size={11} color={Colors.textSecondary}>{meta}</AppText> : null}
      </View>
      {right}
    </View>
  );
}

function Stepper() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.pill, backgroundColor: Colors.butterSoft }}>
      <Icon name={{ ios: 'minus', android: 'remove', web: 'remove' }} size={12} />
      <AppText weight="extrabold" size={14}>2</AppText>
      <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={12} />
    </View>
  );
}

function Chip({ label, selected }: { label: string; selected?: boolean }) {
  return (
    <View style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: Radius.pill, backgroundColor: selected ? Colors.inverse : Colors.card }}>
      <AppText weight="bold" size={13} color={selected ? Colors.onInverse : Colors.text}>{label}</AppText>
    </View>
  );
}

function RankRow({ place, name, total }: { place: number; name: string; total: number }) {
  const first = place === 1;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: Radius.medium, backgroundColor: first ? Colors.butter : 'transparent' }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: first ? Colors.inverse : Colors.butterSoft }}>
        <AppText weight="extrabold" size={12} color={first ? Colors.butter : Colors.text}>{place}</AppText>
      </View>
      <AppText weight="extrabold" size={14} style={{ flex: 1 }}>{name}</AppText>
      <DisplayText size={first ? 19 : 17}>{formatEuro(total)}</DisplayText>
    </View>
  );
}

function HelperRow({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.butterSoft }}>
        <Icon name={icon} size={16} color={Colors.priceText} />
      </View>
      <AppText weight="extrabold" size={14}>{label}</AppText>
    </View>
  );
}

// Ein „Gerät“ mit derselben Liste: zeigt, dass App und Website den gleichen Stand haben.
function DeviceList({ label, icon }: { label: string; icon: IconName }) {
  return (
    <View style={{ flex: 1, borderRadius: Radius.row, backgroundColor: Colors.card, padding: 10, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Icon name={icon} size={12} color={Colors.textSecondary} />
        <AppText weight="bold" size={11} color={Colors.textSecondary} numberOfLines={1}>{label}</AppText>
      </View>
      <MiniRow title="Milch" />
      <MiniRow checked title="Brot" />
    </View>
  );
}

function MiniPrice({ name, price, observedAt }: { name: string; price: number; observedAt: string }) {
  return (
    <View style={{ flex: 1, borderRadius: Radius.row, backgroundColor: Colors.card, padding: 10, gap: 4 }}>
      <AppText weight="bold" size={12} numberOfLines={1}>{name}</AppText>
      <DisplayText size={19} color={Colors.priceText}>{formatEuro(price)}</DisplayText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <AppText size={11} color={Colors.textSecondary} style={{ flex: 1 }}>Markt A</AppText>
        <ObservedDate observation={{ observedAt, demo: false }} />
      </View>
    </View>
  );
}

export const TUTORIAL_CARDS: TutorialCard[] = [
  {
    key: 'liste',
    tint: 'butter',
    title: 'Deine Liste',
    text: 'Artikel kommen über die Suche, den Scanner oder das „+“ an Produkten auf die Liste. Tippst du einen Artikel an, änderst du die Menge. Der Kreis links hakt ihn ab.',
    visual: () => (
      <MiniCard>
        <MiniRow title="Milch · 1 l" meta="2 × 1,09 €" right={<Stepper />} />
        <MiniRow checked title="Butter · 250 g" meta="1 × 1,79 €" />
      </MiniCard>
    ),
  },
  {
    key: 'listen',
    tint: 'lavender',
    title: 'Mehrere Listen',
    text: 'Tippe oben auf „Meine Liste“, um zwischen Listen zu wechseln oder eine neue anzulegen. „Erledigte entfernen“ räumt Abgehaktes weg. „Liste leeren“ am Ende der Liste entfernt alle Artikel, die Liste selbst bleibt.',
    visual: () => (
      <View style={{ alignSelf: 'stretch', gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <DisplayText size={24}>Meine Liste</DisplayText>
          <Icon name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }} size={13} color={Colors.textSecondary} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="🛒 Wocheneinkauf" selected />
          <Chip label="🎉 Grillabend" />
          <Chip label="+ Neue Liste" />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end' }}>
          <Icon name={{ ios: 'trash', android: 'delete', web: 'delete' }} size={14} color={Colors.textSecondary} />
          <AppText weight="bold" size={13} color={Colors.textSecondary}>Liste leeren</AppText>
        </View>
      </View>
    ),
  },
  {
    key: 'vergleich',
    tint: 'mint',
    title: 'Ein Markt oder zwei',
    text: '„Ein Markt“ zeigt, wo dein Einkauf insgesamt am wenigsten kostet. Vorn steht der Markt, der die meisten Artikel abdeckt und dabei am günstigsten ist. „Zwei Märkte“ sucht das günstigste Paar und sagt dir, was du wo kaufst. Fehlende Preise zählen nicht mit.',
    visual: () => (
      <View style={{ alignSelf: 'stretch', gap: 10 }}>
        <Segmented label="Vergleich" value="ein" onChange={noop}
          options={[{ value: 'ein', label: 'Ein Markt' }, { value: 'zwei', label: 'Zwei Märkte' }]} />
        <MiniCard style={{ padding: 6, gap: 2 }}>
          <RankRow place={1} name="Markt A" total={12.4} />
          <RankRow place={2} name="Markt B" total={13.15} />
        </MiniCard>
      </View>
    ),
  },
  {
    key: 'maerkte',
    tint: 'peach',
    title: 'Deine Märkte, dein Umkreis',
    text: 'Verglichen werden nur deine aktiven Märkte. Welche infrage kommen, hängt von PLZ und Radius ab: Profil → Standort & Radius und Profil → Meine Märkte. Preise, die nur mit einer Händler-App gelten, sind markiert.',
    visual: () => (
      <View style={{ alignSelf: 'stretch', gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 9, borderRadius: Radius.pill, backgroundColor: Colors.butter }}>
          <MapPin size={16} />
          <AppText weight="extrabold" size={14}>Deine PLZ · 5 km</AppText>
        </View>
        <MiniCard>
          <MiniRow circle={false} title="Markt A" meta="1,2 km · aktiv" right={<CheckCircle checked />} />
          <MiniRow circle={false} title="Markt B" meta="3,4 km · aktiv" right={<CheckCircle checked />} />
          <MiniRow circle={false} title="Markt C" meta="4,8 km" right={<CheckCircle checked={false} />} />
        </MiniCard>
      </View>
    ),
  },
  {
    key: 'einkaufsmodus',
    tint: 'butter',
    title: 'Im Laden: Einkaufsmodus',
    text: 'Du startest ihn oben in der Liste mit „Einkaufen bei …“, für deinen günstigsten Markt. Im Laden hakst du ab, was im Wagen liegt. „Einkauf abschließen“ speichert den Einkauf und nimmt die abgehakten Artikel von der Liste.',
    visual: () => (
      <View style={{ alignSelf: 'stretch', gap: 10 }}>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: Colors.card, overflow: 'hidden' }}>
          <View style={{ width: '50%', height: '100%', borderRadius: 4, backgroundColor: Colors.greenFill }} />
        </View>
        <MiniCard>
          <MiniRow checked title="Bananen · 1 kg" />
          <MiniRow title="Nudeln · 500 g" />
        </MiniCard>
        <View style={{ minHeight: 44, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.action }}>
          <AppText weight="extrabold" size={15} color="#FFFFFF">Einkauf abschließen · 1 erledigt</AppText>
        </View>
      </View>
    ),
  },
  {
    key: 'teilen',
    tint: 'lavender',
    title: 'Gemeinsam einkaufen',
    text: 'Das Teilen-Symbol oben in der Liste schickt sie als Link oder als Text. Wer den Link öffnet, bekommt eine eigene Kopie, spätere Änderungen kommen nicht an. Live zusammen geht es mit Konto: Unter Profil → Familie & Gruppen erstellst du eine Gruppe oder trittst mit einem Code bei. Listen, die du dort teilst, sehen und bearbeiten alle Mitglieder sofort.',
    visual: () => (
      <View style={{ alignSelf: 'stretch', gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="Link teilen" />
          <Chip label="Mit Code beitreten" selected />
        </View>
        <MiniCard>
          <MiniRow title="Brot · 500 g" meta="von Mia" />
          <MiniRow checked title="Äpfel · 1 kg" meta="abgehakt von Ben" />
        </MiniCard>
      </View>
    ),
  },
  {
    key: 'konto',
    tint: 'butter',
    title: 'Deine Listen überall',
    text: 'Ein Konto ist freiwillig. Meldest du dich an (Profil → Anmelden), liegen deine Listen in deinem Konto: In der App auf jedem Handy und auf korblo.de im Browser siehst du denselben Stand. Auf korblo.de meldest du dich mit derselben E-Mail-Adresse an. Ohne Konto bleiben deine Listen nur auf diesem Gerät.',
    visual: () => (
      <View style={{ alignSelf: 'stretch', gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <DeviceList label="App" icon={{ ios: 'iphone', android: 'smartphone', web: 'smartphone' }} />
          <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.card }}>
            <Icon name={{ ios: 'arrow.triangle.2.circlepath', android: 'sync', web: 'sync' }} size={15} color={Colors.green} />
          </View>
          <DeviceList label="korblo.de" icon={{ ios: 'globe', android: 'language', web: 'language' }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.pill, backgroundColor: Colors.greenSoft }}>
          <Icon name={{ ios: 'icloud.fill', android: 'cloud_done', web: 'cloud_done' }} size={13} color={Colors.green} />
          <AppText weight="semibold" size={12} color={Colors.green}>In deinem Konto</AppText>
        </View>
      </View>
    ),
  },
  {
    key: 'preise',
    tint: 'mint',
    title: 'Preise richtig lesen',
    text: 'Preise sind Beobachtungen, keine Live-Preise. Das Datum unten rechts zeigt, wann der Preis beobachtet wurde. Ist es älter als 30 Tage, ist es farbig markiert. Basics zeigen je Kette das günstigste vergleichbare Produkt aller Marken, auf die gleiche Menge umgerechnet.',
    visual: () => (
      <View style={{ alignSelf: 'stretch', flexDirection: 'row', gap: 10 }}>
        <MiniPrice name="Milch · 1 l" price={1.09} observedAt={daysAgo(2)} />
        <MiniPrice name="Butter · 250 g" price={1.79} observedAt={daysAgo(45)} />
      </View>
    ),
  },
  {
    key: 'helfer',
    tint: 'peach',
    title: 'Noch ein paar Helfer',
    text: 'Preisalarm: Wunschpreis auf der Produktseite setzen, Korblo meldet sich unter der Glocke auf Start, sobald ein beobachteter Preis darunter liegt. Scanner: Barcode scannen, das Produkt öffnet sich. Preis melden: Preis aus dem Markt schicken, gern mit Foto vom Preisschild (mit Anmeldung).',
    visual: () => (
      <MiniCard style={{ padding: 14, gap: 12 }}>
        <HelperRow icon={{ ios: 'bell', android: 'notifications', web: 'notifications' }} label="Preisalarm" />
        <HelperRow icon={{ ios: 'barcode.viewfinder', android: 'barcode_scanner', web: 'barcode_scanner' }} label="Scanner" />
        <HelperRow icon={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }} label="Preis melden" />
      </MiniCard>
    ),
  },
];

// Wischbare Karten mit Punkten, „Zurück“, „Weiter“ und „Überspringen“.
// `onClose(true)` nach der letzten Karte, `onClose(false)` beim Überspringen.
export function Tutorial({ onClose, cards = TUTORIAL_CARDS }: { onClose: (completed: boolean) => void; cards?: TutorialCard[] }) {
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const last = page === cards.length - 1;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    }).catch(noop);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);

  const goTo = (index: number) => {
    scroller.current?.scrollTo?.({ x: index * width, animated: !reduceMotion });
    setPage(index);
    AccessibilityInfo.announceForAccessibility(`Karte ${index + 1} von ${cards.length}: ${cards[index].title}`);
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1));
    setPage(Math.min(cards.length - 1, Math.max(0, index)));
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: Colors.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: PAGE }}>
        <Kicker>Kurze Einführung</Kicker>
        <Pressable onPress={() => onClose(false)} accessibilityRole="button" accessibilityHint="Schließt die Einführung."
          style={{ minHeight: TOUCH, justifyContent: 'center', paddingLeft: Spacing.three }}>
          <AppText weight="bold" size={15} color={Colors.textSecondary}>Überspringen</AppText>
        </Pressable>
      </View>

      <ScrollView ref={scroller} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll} scrollEventThrottle={16} style={{ flex: 1 }}>
        {cards.map((card, index) => (
          <ScrollView key={card.key} style={{ width }} contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.three, paddingBottom: Spacing.five, gap: Spacing.five }}
            accessibilityElementsHidden={index !== page} importantForAccessibility={index === page ? 'auto' : 'no-hide-descendants'}>
            {/* Beispielbild: nur Deko, der Text erklärt alles. */}
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"
              style={{ minHeight: 220, borderRadius: Radius.hero, backgroundColor: pastel(card.tint), padding: 18, alignItems: 'center', justifyContent: 'center' }}>
              {card.visual()}
            </View>
            <View style={{ gap: Spacing.three }}>
              <DisplayText size={27} accessibilityRole="header" style={{ lineHeight: 31 }}>{card.title}</DisplayText>
              <AppText size={16} style={{ lineHeight: 23 }}>{card.text}</AppText>
            </View>
          </ScrollView>
        ))}
      </ScrollView>

      <View style={{ paddingHorizontal: PAGE, paddingTop: Spacing.two, paddingBottom: Spacing.three, gap: Spacing.four }}>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={`Karte ${page + 1} von ${cards.length}`}
          style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
          {cards.map((card, index) => (
            <View key={card.key} style={{ width: index === page ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: index === page ? Colors.primary : Colors.border }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {page > 0 ? (
            <Pressable onPress={() => goTo(page - 1)} accessibilityRole="button"
              style={({ pressed }) => ({ flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, borderWidth: 2, borderColor: Colors.text, backgroundColor: pressed ? Colors.butterSoft : Colors.card })}>
              <AppText weight="extrabold" size={16}>Zurück</AppText>
            </Pressable>
          ) : null}
          <Pressable onPress={() => (last ? onClose(true) : goTo(page + 1))} accessibilityRole="button"
            style={({ pressed }) => ({ flex: 1.4, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, backgroundColor: pressed ? Colors.actionPressed : Colors.action })}>
            <AppText weight="extrabold" size={16} color="#FFFFFF">{last ? "Los geht's" : 'Weiter'}</AppText>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

// Hinweis auf Start für alle, die Korblo schon eingerichtet hatten: „Neu: Kurze Einführung“,
// oder „Einführung ergänzt“, wenn sie nur eine ältere Fassung kennen.
export function TutorialHint() {
  const { tutorialHint, markTutorialSeen } = useAppState();
  if (!tutorialHint) return null;
  const title = tutorialHint === 'updated' ? 'Einführung ergänzt' : 'Neu: Kurze Einführung';
  const text = tutorialHint === 'updated'
    ? 'Neu: Mit Konto hast du dieselben Listen in der App und auf korblo.de.'
    : `Liste, Märkte, Teilen, Konto und Preise in ${TUTORIAL_CARDS.length} Karten.`;
  return (
    <View style={{ marginHorizontal: PAGE, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 6, paddingLeft: Spacing.four, paddingRight: 4, borderRadius: Radius.large, backgroundColor: pastel('lavender') }}>
      <Pressable
        onPress={() => {
          markTutorialSeen();
          router.push('/einfuehrung');
        }}
        accessibilityRole="button"
        accessibilityLabel={`${title} ansehen`}
        style={{ flex: 1, minHeight: TOUCH, justifyContent: 'center' }}>
        <AppText weight="extrabold" size={14}>{title}</AppText>
        <AppText size={12} color={Colors.textSecondary}>{text}</AppText>
      </Pressable>
      <Pressable onPress={markTutorialSeen} accessibilityRole="button" accessibilityLabel="Hinweis schließen"
        style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={14} color={Colors.textSecondary} />
      </Pressable>
    </View>
  );
}
