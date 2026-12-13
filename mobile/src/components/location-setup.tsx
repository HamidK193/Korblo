import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { openAppSettings, PrimaryButton, RadiusPicker, SecondaryButton } from '@/components/settings';
import { AppText, AppTextInput, Icon, IconBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import { locateDevice, type Coordinates } from '@/lib/locate';
import { findNearbyStores } from '@/lib/osm';
import { findPlace, isSearchablePlace, parsePlace, placeFromBranches, type Place } from '@/lib/place';
import { useAppState } from '@/state/app-state';

// Funktion statt fester Werte, damit Hell/Dunkel beim Neuaufbau greift.
export const placeInputStyle = () => ({
  borderWidth: 1,
  borderColor: Colors.border,
  borderRadius: Radius.medium,
  paddingHorizontal: Inset.card,
  minHeight: 50,
  fontSize: 16,
  color: Colors.text,
  backgroundColor: Colors.card,
}) as const;

// Kleiner Hinweis unter „Meinen Standort verwenden“: Korblo fragt nur den ungefähren Standort ab. Ohne Zahl, weil die
// Genauigkeit vom Gerät abhängt und auf dem Land gröber sein kann (Koordination 13.12.2026, alle Plattformen).
export const APPROXIMATE_HINT = 'nur ungefähr, nie genau';

// Erster Start: PLZ oder Ort eingeben oder den ungefähren Standort verwenden (Betreiberentscheidung
// 11.12.2026: keine Straße mehr). Die Standortfreigabe wird erst beim Tippen auf den Knopf erfragt.
// `edges`: Seiten mit Abstand zu den Systemleisten (Standard alle); ohne 'top'/'bottom', wenn darüber
// bzw. darunter noch etwas folgt (Onboarding), das den Abstand selbst hält. Abstände aus den Insets
// statt SafeAreaView, damit das erste Bild nicht nachträglich springt.
// `onSaved`: nach dem Speichern von Standort und Märkten (Onboarding geht dann zu „Märkte“).
export function LocationSetup({ edges = ['top', 'right', 'bottom', 'left'], onSaved }: { edges?: Edge[]; onSaved?: () => void }) {
  const { setLocation } = useAppState();
  const insets = useSafeAreaInsets();
  const safeArea = {
    paddingTop: edges.includes('top') ? insets.top : 0,
    paddingRight: edges.includes('right') ? insets.right : 0,
    paddingBottom: edges.includes('bottom') ? insets.bottom : 0,
    paddingLeft: edges.includes('left') ? insets.left : 0,
  };
  const [busy, setBusy] = useState<'locating' | 'searching' | undefined>();
  const [message, setMessage] = useState<string | undefined>();
  // Standort abgelehnt: Weg in die Einstellungen des Handys anbieten.
  const [denied, setDenied] = useState(false);
  const [input, setInput] = useState('');
  const [radiusKm, setRadiusKm] = useState(5);
  const place = parsePlace(input);

  // Märkte im Umkreis suchen und speichern; false, wenn es nicht geklappt hat (Hinweis steht dann da).
  const searchAndSave = async (coords: Coordinates, found: Place) => {
    setBusy('searching');
    try {
      const nearby = await findNearbyStores(coords, radiusKm);
      if (nearby.stores.length === 0) {
        setMessage(`Im Umkreis von ${radiusKm} km wurden keine Märkte gefunden. Vergrößere den Radius.`);
        return;
      }
      const named = found.plz || found.city ? found : placeFromBranches(nearby.branches);
      setLocation({ street: '', plz: named.plz, city: named.city, radiusKm, ...coords }, nearby);
      onSaved?.();
    } catch {
      setMessage('Die Märkte konnten nicht geladen werden. Prüfe deine Internetverbindung.');
    } finally {
      setBusy(undefined);
    }
  };

  const submitPlace = async () => {
    setMessage(undefined);
    setBusy('searching');
    const found = await findPlace(place).catch(() => undefined);
    if (!found) {
      setBusy(undefined);
      setMessage('Diese PLZ bzw. dieser Ort wurde nicht gefunden. Prüfe die Eingabe und deine Internetverbindung.');
      return;
    }
    await searchAndSave(found, found);
  };

  const useApproximateLocation = async () => {
    setMessage(undefined);
    setDenied(false);
    setBusy('locating');
    const result = await locateDevice().catch(() => ({ status: 'error' as const }));
    if (result.status === 'granted') {
      await searchAndSave(result.coords, result.address);
      return;
    }
    setBusy(undefined);
    setDenied(result.status === 'denied');
    setMessage(
      result.status === 'denied'
        ? 'Kein Problem – gib einfach deine PLZ oder deinen Ort ein. Die Freigabe kannst du später in den Einstellungen deines Handys erteilen.'
        : 'Dein Standort ist gerade nicht verfügbar. Gib deine PLZ oder deinen Ort ein.',
    );
  };

  if (busy) {
    return (
      <View style={[{ flex: 1, backgroundColor: Colors.background }, safeArea]}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.five, gap: Spacing.four }}>
          <IconBadge name={{ ios: 'mappin.circle', android: 'location_on', web: 'location_on' }} size={80} />
          <AppText weight="extrabold" size={24} style={{ textAlign: 'center' }}>
            {busy === 'locating' ? 'Standort wird bestimmt …' : 'Suche Märkte in deiner Nähe …'}
          </AppText>
          <AppText size={15} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
            {busy === 'locating'
              ? 'Korblo nutzt nur deinen ungefähren Standort, um die Supermärkte in deiner Nähe zu finden.'
              : 'Einen Moment, wir laden die Filialen aus OpenStreetMap.'}
          </AppText>
          <ActivityIndicator color={Colors.primary} size="large" />
        </View>
      </View>
    );
  }

  return (
    <View style={[{ flex: 1, backgroundColor: Colors.background }, safeArea]}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: Spacing.five, gap: Spacing.four }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', gap: Spacing.three, marginTop: Spacing.four }}>
            <IconBadge name={{ ios: 'mappin.circle', android: 'location_on', web: 'location_on' }} size={72} />
            <AppText weight="extrabold" size={26} style={{ textAlign: 'center' }}>
              Wo kaufst du ein?
            </AppText>
            <AppText size={14} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
              {message ?? 'Gib deine PLZ oder deinen Ort ein. Korblo zeigt dir die Supermärkte im Umkreis.'}
            </AppText>
          </View>

          <AppTextInput
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => (isSearchablePlace(place) ? void submitPlace() : undefined)}
            returnKeyType="search"
            autoComplete="postal-code"
            accessibilityLabel="PLZ oder Ort"
            placeholder="PLZ oder Ort, z. B. 70173"
            placeholderTextColor={Colors.textSecondary}
            style={placeInputStyle()}
          />

          <AppText weight="bold" size={13} color={Colors.textSecondary}>
            UMKREIS
          </AppText>
          <RadiusPicker value={radiusKm} onChange={setRadiusKm} />

          <PrimaryButton label="Märkte suchen" disabled={!isSearchablePlace(place)} onPress={submitPlace} />
          {/* Name wie auf Website und iPhone (Betreiber 13.12.2026); darunter klein, dass nur der ungefähre Standort zählt. */}
          <View style={{ gap: Spacing.one }}>
            <SecondaryButton label="Meinen Standort verwenden" onPress={useApproximateLocation} />
            <AppText size={12} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
              {APPROXIMATE_HINT}
            </AppText>
          </View>
          {denied ? <SecondaryButton label="Einstellungen öffnen" onPress={openAppSettings} /> : null}

          <View style={{ flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' }}>
            <Icon name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} size={13} color={Colors.textSecondary} />
            <AppText size={12} color={Colors.textSecondary} style={{ flex: 1 }}>
              PLZ oder Ort rechnet der Ortungsdienst deines Geräts in Koordinaten um (ersatzweise der Korblo-Server).
              Für die Marktsuche gehen Koordinaten und Suchradius an den Korblo-Server (ersatzweise an OpenStreetMap).
              In deinem Konto wird nichts davon gespeichert.
            </AppText>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
