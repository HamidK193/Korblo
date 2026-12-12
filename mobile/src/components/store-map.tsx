import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import MapView, { Circle, Marker, PROVIDER_DEFAULT, PROVIDER_GOOGLE } from 'react-native-maps';

import { StoreMapPlaceholder } from '@/components/store-map-placeholder';
import { AppText, StoreBadge } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { getChain, type Branch, type StoreId } from '@/data/stores';
import { MAX_MAP_MARKERS } from '@/lib/branch-summary';
import { useChainLogo } from '@/lib/chain-logos';
import { formatKm } from '@/lib/pricing';

type Props = {
  center: { latitude: number; longitude: number };
  radiusKm?: number;
  branches: Branch[];
  height?: number;
  onPressBranch?: (chainId: StoreId) => void;
  // Zeile unter der Karte, z. B. „14 Filialen von 6 Märkten im Umkreis von 5 km“.
  caption?: string;
};

// Google Maps braucht auf dem iPhone einen eigenen App-Build mit API-Schluessel
// (plugins.react-native-maps.iosGoogleMapsApiKey in app.json); in Expo Go laeuft nur Apple Maps.
// Sobald es den Build gibt, hier auf true stellen.
const USE_GOOGLE_MAPS = false;

// Android nutzt immer Google Maps. Ohne API-Schlüssel im Build stürzt die Karte ab; Expo Go bringt
// einen eigenen Schlüssel mit. Den Schlüssel setzt app.config.js aus GOOGLE_MAPS_ANDROID_API_KEY.
const MAP_AVAILABLE = Platform.OS !== 'android'
  || Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  || Constants.expoConfig?.extra?.googleMapsConfigured === true;

// Pflichtnennung der Quellen unter der Karte (wie auf dem iPhone).
const MAP_SOURCE = `Karte: ${Platform.OS === 'android' || USE_GOOGLE_MAPS ? 'Google Maps' : 'Apple Karten'} · Filialen: © OpenStreetMap-Mitwirkende`;

// Android zeichnet eigene Marker als Bild. Bis das Logo da ist, wird nachgezeichnet, danach nicht mehr,
// sonst ruckelt die Karte bei vielen Filialen.
const MARKER_SETTLE_MS = 1500;

// Sichtbarer Kartenausschnitt, sodass der Radius knapp hineinpasst.
function regionFor(center: { latitude: number; longitude: number }, radiusKm: number) {
  const latitudeDelta = (radiusKm * 2.4) / 111.32;
  const longitudeDelta = latitudeDelta / Math.cos((center.latitude * Math.PI) / 180);
  return { ...center, latitudeDelta, longitudeDelta };
}

// Karte mit Standort, Umkreis als Kreis und je einem Markt-Zeichen pro Filiale; darunter die Zeile mit
// der Anzahl und die Quellen. Auf Android ohne Google-Maps-Schlüssel stattdessen eine schlichte Fläche.
export function StoreMap(props: Props) {
  const count = props.branches.length;
  return (
    <View style={{ gap: Spacing.two }}>
      {MAP_AVAILABLE ? (
        <MapWithBranches {...props} />
      ) : (
        <StoreMapPlaceholder height={props.height} label={`Karte in dieser Version nicht verfügbar · ${count} ${count === 1 ? 'Filiale' : 'Filialen'}`} />
      )}
      {props.caption ? (
        <AppText weight="bold" size={14}>
          {props.caption}
        </AppText>
      ) : null}
      {MAP_AVAILABLE ? (
        <AppText size={11} color={Colors.textSecondary}>
          {MAP_SOURCE}
        </AppText>
      ) : null}
    </View>
  );
}

// Apple Maps (iOS) bzw. Google Maps (Android). Der Kreis folgt dem Umkreis sofort, der Ausschnitt gleitet mit.
function MapWithBranches({ center, radiusKm = 2, branches, height = 260, onPressBranch }: Props) {
  const mapRef = useRef<MapView>(null);

  const { latitude, longitude } = center;
  useEffect(() => {
    mapRef.current?.animateToRegion(regionFor({ latitude, longitude }, radiusKm), 400);
  }, [latitude, longitude, radiusKm]);

  const shown = branches.length > MAX_MAP_MARKERS
    ? [...branches].sort((a, b) => a.distanceKm - b.distanceKm).slice(0, MAX_MAP_MARKERS)
    : branches;

  return (
    <View style={{ height, borderRadius: Radius.large, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border }}>
      <MapView
        ref={mapRef}
        provider={USE_GOOGLE_MAPS ? PROVIDER_GOOGLE : PROVIDER_DEFAULT}
        style={{ flex: 1 }}
        initialRegion={regionFor(center, radiusKm)}
        showsPointsOfInterests={false}
        accessibilityLabel={`Karte mit ${shown.length} ${shown.length === 1 ? 'Filiale' : 'Filialen'} im Umkreis von ${radiusKm} km`}>
        <Circle center={center} radius={radiusKm * 1000} strokeColor={Colors.primary} strokeWidth={2} fillColor={`${Colors.primary}1F`} />
        <Marker coordinate={center} title="Mitte des Umkreises" pinColor={Colors.primary} />
        {shown.map((branch) => (
          <BranchMarker key={branch.key} branch={branch} onPressBranch={onPressBranch} />
        ))}
      </MapView>
    </View>
  );
}

// Markt-Zeichen (Logo aus der Datenbank, sonst Kürzel) auf weißem Grund; ein Tipp zeigt Anschrift und Entfernung.
function BranchMarker({ branch, onPressBranch }: { branch: Branch; onPressBranch?: (chainId: StoreId) => void }) {
  const logo = useChainLogo(branch.chainId) ?? 'kürzel';
  const [settledLogo, setSettledLogo] = useState<string>();
  useEffect(() => {
    const timer = setTimeout(() => setSettledLogo(logo), MARKER_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [logo]);

  return (
    <Marker
      coordinate={{ latitude: branch.latitude, longitude: branch.longitude }}
      title={getChain(branch.chainId).name}
      description={[branch.address, formatKm(branch.distanceKm)].filter(Boolean).join(' · ')}
      tracksViewChanges={settledLogo !== logo}
      onCalloutPress={onPressBranch ? () => onPressBranch(branch.chainId) : undefined}>
      <View style={{ padding: 3, backgroundColor: '#FFFFFF', borderRadius: Radius.small, borderWidth: 1, borderColor: '#00000026' }}>
        <StoreBadge storeId={branch.chainId} />
      </View>
    </Marker>
  );
}
