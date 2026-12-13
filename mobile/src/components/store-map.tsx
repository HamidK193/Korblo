import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import MapView, { Circle, Marker, PROVIDER_DEFAULT, PROVIDER_GOOGLE, type MapMarker } from 'react-native-maps';

import { StoreMapPlaceholder } from '@/components/store-map-placeholder';
import { AppText, StoreBadge } from '@/components/ui';
import { Colors, FontWeights, Radius, Spacing } from '@/constants/theme';
import { getChain, type Branch, type StoreId } from '@/data/stores';
import { useChainLogo } from '@/lib/chain-logos';
import { clusterBranches, nextInGroup, zoomRegionFor, type BranchCluster, type MapRegion, type MapSize } from '@/lib/map-clusters';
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
// Dichte Filialen stehen als eine Kachel mit Zähler; nach jedem Zoomen oder Schieben wird neu gruppiert.
function MapWithBranches({ center, radiusKm = 2, branches, height = 260, onPressBranch }: Props) {
  const mapRef = useRef<MapView>(null);
  const [region, setRegion] = useState<MapRegion>(() => regionFor(center, radiusKm));
  // Bis die Karte vermessen ist, gilt eine übliche Handybreite.
  const [size, setSize] = useState<MapSize>({ width: 360, height });
  const [selectedKey, setSelectedKey] = useState<string>();

  const { latitude, longitude } = center;
  useEffect(() => {
    mapRef.current?.animateToRegion(regionFor({ latitude, longitude }, radiusKm), 400);
  }, [latitude, longitude, radiusKm]);

  const clusters = clusterBranches(branches, region, size, selectedKey);
  const selected = branches.find((branch) => branch.key === selectedKey);

  // Tipp auf eine Gruppe: hineinzoomen; trennt auch der kleinste Ausschnitt sie nicht, der Reihe nach wählen.
  const openCluster = (cluster: BranchCluster<Branch>) => {
    const target = zoomRegionFor(cluster.members, region);
    if (target) mapRef.current?.animateToRegion(target, 350);
    else setSelectedKey(nextInGroup(cluster.members, selected, region, size).key);
  };

  return (
    <View
      onLayout={(event) => setSize({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
      style={{ height, borderRadius: Radius.large, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border }}>
      <MapView
        ref={mapRef}
        provider={USE_GOOGLE_MAPS ? PROVIDER_GOOGLE : PROVIDER_DEFAULT}
        style={{ flex: 1 }}
        initialRegion={regionFor(center, radiusKm)}
        onRegionChangeComplete={setRegion}
        onPress={(event) => (event.nativeEvent.action === 'marker-press' ? undefined : setSelectedKey(undefined))}
        moveOnMarkerPress={false}
        showsPointsOfInterests={false}
        accessibilityLabel={`Karte mit ${branches.length} ${branches.length === 1 ? 'Filiale' : 'Filialen'} im Umkreis von ${radiusKm} km`}>
        <Circle center={center} radius={radiusKm * 1000} strokeColor={Colors.primary} strokeWidth={2} fillColor={`${Colors.primary}1F`} />
        <Marker coordinate={center} title="Mitte des Umkreises" pinColor={Colors.primary} />
        {clusters.map((cluster) => (
          <BranchMarker
            key={cluster.lead.key}
            branch={cluster.lead}
            more={cluster.members.length - 1}
            selected={cluster.lead.key === selectedKey}
            onPress={cluster.members.length > 1 ? () => openCluster(cluster) : () => setSelectedKey(cluster.lead.key)}
            onPressBranch={onPressBranch}
          />
        ))}
      </MapView>
    </View>
  );
}

// Markt-Zeichen (Logo aus der Datenbank, sonst Kürzel) auf weißem Grund. Eine einzelne Filiale zeigt beim Tipp
// Anschrift und Entfernung; eine Gruppe trägt „+3“ an der Ecke und hat kein Info-Fenster. Die gewählte Filiale ist
// größer und rot umrandet.
function BranchMarker({ branch, more, selected, onPress, onPressBranch }: {
  branch: Branch;
  more: number;
  selected: boolean;
  onPress: () => void;
  onPressBranch?: (chainId: StoreId) => void;
}) {
  const markerRef = useRef<MapMarker>(null);
  const logo = useChainLogo(branch.chainId) ?? 'kürzel';
  const look = `${logo}|${more}|${selected}`;
  const [settledLook, setSettledLook] = useState<string>();
  useEffect(() => {
    const timer = setTimeout(() => setSettledLook(look), MARKER_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [look]);
  // Beim Durchschalten einer dichten Gruppe öffnet sich das Info-Fenster der gewählten Filiale von selbst.
  useEffect(() => {
    if (selected) markerRef.current?.showCallout();
  }, [selected]);

  const single = more === 0;
  return (
    <Marker
      ref={markerRef}
      coordinate={{ latitude: branch.latitude, longitude: branch.longitude }}
      title={single ? getChain(branch.chainId).name : undefined}
      description={single ? [branch.address, formatKm(branch.distanceKm)].filter(Boolean).join(' · ') : undefined}
      tracksViewChanges={settledLook !== look}
      zIndex={selected ? 2 : more ? 1 : 0}
      onPress={onPress}
      onCalloutPress={onPressBranch ? () => onPressBranch(branch.chainId) : undefined}
      accessibilityLabel={single ? getChain(branch.chainId).name : `${getChain(branch.chainId).name} und ${more} weitere Filialen`}>
      {/* Platz oben rechts für die Zähler-Marke, damit sie im Marker-Bild nicht abgeschnitten wird. */}
      <View style={{ paddingTop: 8, paddingRight: 10 }}>
        <View style={{
          padding: selected ? 4 : 3, backgroundColor: '#FFFFFF', borderRadius: Radius.small,
          borderWidth: selected ? 2 : 1, borderColor: selected ? Colors.primary : '#00000026',
        }}>
          <StoreBadge storeId={branch.chainId} size={selected ? 'large' : 'small'} />
        </View>
        {more ? (
          <View style={{ position: 'absolute', top: 0, right: 0, minWidth: 22, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: '#2A1B33', alignItems: 'center', justifyContent: 'center' }}>
            <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontSize: 11, fontWeight: FontWeights.extrabold }}>{`+${more}`}</Text>
          </View>
        ) : null}
      </View>
    </Marker>
  );
}
