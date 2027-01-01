import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { APPROXIMATE_HINT, placeInputStyle } from '@/components/location-setup';
import { Group, Page, PrimaryButton, RadiusPicker, SecondaryButton } from '@/components/settings';
import { StoreMap } from '@/components/store-map';
import { AppText, AppTextInput, Icon, StoreBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { chains } from '@/data/stores';
import { branchesWithin, branchSummary } from '@/lib/branch-summary';
import { addressAt, currentCoordinates } from '@/lib/locate';
import { findNearbyStores, type NearbyResult } from '@/lib/osm';
import { findPlace, isSearchablePlace, parsePlace, placeFromBranches, placeLabel, type Place } from '@/lib/place';
import { useAppState } from '@/state/app-state';

type Coordinates = { latitude: number; longitude: number };

// Standort nur über PLZ oder Ort plus Umkreis, oder den ungefähren Standort (Betreiberentscheidung
// 11.12.2026). Jede erfolgreiche Suche wird sofort gespeichert: Wer nach „14 Filialen gefunden“ die
// Seite verlässt, behält den neuen Standort (vorher ging er ohne „Speichern“ verloren).
export default function LocationScreen() {
  const router = useRouter();
  const { location, setLocation, stores, branches, storesFromOsm } = useAppState();
  const [input, setInput] = useState(placeLabel(location));
  const [radiusKm, setRadiusKm] = useState(location.radiusKm);
  // Koordinaten des gespeicherten Standorts; undefined, sobald die Eingabe geändert wurde.
  const [coords, setCoords] = useState<Coordinates | undefined>(
    storesFromOsm ? { latitude: location.latitude, longitude: location.longitude } : undefined,
  );
  const [result, setResult] = useState<NearbyResult | undefined>();
  const [busy, setBusy] = useState<'gps' | 'search' | undefined>();
  const [message, setMessage] = useState<string | undefined>();
  const [saved, setSaved] = useState(false);

  const place = parsePlace(input);
  const preview = result ?? { stores, branches };
  const missingChains = chains.filter((chain) => !preview.stores.some((store) => store.id === chain.id));

  const editInput = (value: string) => {
    setInput(value);
    setCoords(undefined);
    setResult(undefined);
    setSaved(false);
  };

  // Zählt die Suchen mit: Wer den Umkreis schnell nacheinander umstellt, bekommt nur das Ergebnis der
  // letzten Suche (ältere Antworten werden verworfen).
  const lastSearch = useRef(0);

  // Märkte suchen und bei Erfolg gleich speichern.
  const searchAndSave = async (center: Coordinates, named: Place, radius: number) => {
    const search = ++lastSearch.current;
    setBusy('search');
    setMessage(undefined);
    const found = await findNearbyStores(center, radius).catch(() => undefined);
    if (search !== lastSearch.current) return;
    setBusy(undefined);
    if (!found) {
      setMessage('Die Märkte konnten gerade nicht geladen werden. Prüfe deine Internetverbindung und versuche es erneut.');
      return;
    }
    setResult(found);
    if (found.stores.length === 0) {
      setMessage('In diesem Umkreis wurden keine Märkte der unterstützten Ketten gefunden. Vergrößere den Radius.');
      return;
    }
    const label = named.plz || named.city ? named : placeFromBranches(found.branches);
    setInput(placeLabel(label));
    setLocation({ street: '', plz: label.plz, city: label.city, radiusKm: radius, ...center }, found);
    setSaved(true);
  };

  const searchPlace = async () => {
    setMessage(undefined);
    setBusy('search');
    const found = await findPlace(place).catch(() => undefined);
    if (!found) {
      setBusy(undefined);
      setMessage('Diese PLZ bzw. dieser Ort wurde nicht gefunden. Prüfe die Eingabe und deine Internetverbindung.');
      return;
    }
    setCoords(found);
    await searchAndSave(found, found, radiusKm);
  };

  const useApproximateLocation = async () => {
    setMessage(undefined);
    setBusy('gps');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setMessage('Ohne Freigabe gib einfach deine PLZ oder deinen Ort ein.');
        setBusy(undefined);
        return;
      }
      // Ungefähre Position mit Zeitlimit, sonst die letzte bekannte.
      const center = await currentCoordinates();
      const address = await addressAt(center);
      setCoords(center);
      await searchAndSave(center, address, radiusKm);
    } catch {
      setMessage('Der Standort ist gerade nicht verfügbar. Bitte gib deine PLZ oder deinen Ort ein.');
      setBusy(undefined);
    }
  };

  // Der Kreis auf der Karte folgt sofort, ohne Speichern und ohne Neuladen; die Märkte im neuen Umkreis
  // kommen im Hintergrund nach und werden gespeichert.
  const changeRadius = (value: number) => {
    setRadiusKm(value);
    if (coords) void searchAndSave(coords, place.plz || place.city ? place : { plz: location.plz, city: location.city }, value);
  };

  const nearby = branchesWithin(preview.branches, radiusKm);
  const summary = busy === 'search' && coords ? `${branchSummary(nearby, radiusKm)} · wird aktualisiert …` : branchSummary(nearby, radiusKm);

  return (
    <Page>
      <AppText size={14} color={Colors.textSecondary}>
        Korblo zeigt dir die Supermärkte rund um deinen Ort oder deine Postleitzahl und die Preise, die es dort schon gibt.
      </AppText>

      <Group title="PLZ oder Ort">
        <View style={{ padding: Inset.card, gap: Spacing.three }}>
          <AppTextInput
            value={input}
            onChangeText={editInput}
            onSubmitEditing={() => (isSearchablePlace(place) ? void searchPlace() : undefined)}
            returnKeyType="search"
            autoComplete="postal-code"
            accessibilityLabel="PLZ oder Ort"
            placeholder="PLZ oder Ort, z. B. 70173"
            placeholderTextColor={Colors.textSecondary}
            style={placeInputStyle()}
          />
          <Pressable onPress={useApproximateLocation} disabled={busy !== undefined} accessibilityRole="button" accessibilityState={{ disabled: busy !== undefined }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: TOUCH }}>
            {busy === 'gps' ? (
              <ActivityIndicator color={Colors.primary} />
            ) : (
              <Icon name={{ ios: 'location.fill', android: 'my_location', web: 'my_location' }} size={16} color={Colors.primary} />
            )}
            <View style={{ flexShrink: 1 }}>
              <AppText weight="bold" size={14} color={Colors.primary}>
                Meinen Standort verwenden
              </AppText>
              <AppText size={12} color={Colors.textSecondary}>
                {APPROXIMATE_HINT}
              </AppText>
            </View>
          </Pressable>
        </View>
      </Group>

      <Group title="Suchradius" footer="Für die Marktsuche gehen Koordinaten und Suchradius an den Korblo-Server (ersatzweise an OpenStreetMap). In deinem Konto wird dein Standort nicht gespeichert.">
        <View style={{ padding: Inset.card, gap: Spacing.four }}>
          {/* Während einer Umkreis-Suche bleibt der Umkreis umstellbar; nur bei GPS oder neuer PLZ nicht. */}
          <RadiusPicker value={radiusKm} onChange={changeRadius} disabled={busy === 'gps' || (busy === 'search' && !coords)} />

          {coords ? (
            <StoreMap center={coords} radiusKm={radiusKm} branches={nearby} caption={summary} />
          ) : (
            <View style={{ height: 120, borderRadius: Radius.large, backgroundColor: Colors.tile, alignItems: 'center', justifyContent: 'center', padding: Inset.card }}>
              <AppText size={13} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
                {input.trim() ? 'Tippe auf „Märkte suchen“, um die Märkte im Umkreis zu finden.' : 'Gib deine PLZ oder deinen Ort ein.'}
              </AppText>
            </View>
          )}

          <SecondaryButton label={busy === 'search' ? 'Suche läuft …' : 'Märkte suchen'} onPress={() => (isSearchablePlace(place) && busy === undefined ? void searchPlace() : undefined)} />

          {message ? (
            <AppText size={13} color={Colors.warningText}>
              {message}
            </AppText>
          ) : null}

          {preview.stores.length > 0 ? (
            <View style={{ backgroundColor: Colors.greenSoft, borderRadius: Radius.medium, padding: Inset.compact, gap: Spacing.two }}>
              <AppText weight="bold" size={14} color={Colors.green}>
                {saved ? 'Märkte im Umkreis · gespeichert' : 'Märkte im Umkreis'}
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
                {preview.stores.map((store) => (
                  <StoreBadge key={store.id} storeId={store.id} />
                ))}
              </View>
              {missingChains.length > 0 ? (
                <AppText size={12} color={Colors.green}>
                  Nicht im Umkreis: {missingChains.map((chain) => chain.name).join(', ')}
                </AppText>
              ) : null}
            </View>
          ) : null}
        </View>
      </Group>

      <PrimaryButton label={busy ? 'Bitte warten …' : 'Fertig'} disabled={busy !== undefined} onPress={() => router.back()} />
      {!isSearchablePlace(place) ? (
        <AppText size={12} color={Colors.textSecondary} style={{ textAlign: 'center', marginTop: -Spacing.three }}>
          Bitte gib eine fünfstellige PLZ oder einen Ort ein.
        </AppText>
      ) : null}
    </Page>
  );
}
