import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { MapPin } from '@/components/map-pin';
import { StoreMapPlaceholder } from '@/components/store-map-placeholder';
import { AppText, Icon, StoreBadge } from '@/components/ui';
import { Colors, FontWeights, Radius, Spacing, TOUCH } from '@/constants/theme';
import { getChain, type Branch, type StoreId } from '@/data/stores';
import { clusterBranches, nextInGroup, zoomRegionFor, type BranchCluster, type MapRegion, type MapSize } from '@/lib/map-clusters';
import { boundsOf, circleFeature, regionFor, regionOf, type Bounds } from '@/lib/map-geometry';
import { formatKm } from '@/lib/pricing';
import { useScreenReaderEnabled } from '@/lib/screen-reader';

type Props = {
  center: { latitude: number; longitude: number };
  radiusKm?: number;
  branches: Branch[];
  height?: number;
  onPressBranch?: (chainId: StoreId) => void;
  // Zeile unter der Karte, z. B. „14 Filialen von 6 Märkten im Umkreis von 5 km“.
  caption?: string;
};

type MapLibreModule = typeof import('@maplibre/maplibre-react-native');
type CameraRef = import('@maplibre/maplibre-react-native').CameraRef;

// OpenStreetMap-Karte über MapLibre mit den freien Kacheln von OpenFreeMap, wie die Website OSM nutzt:
// kein Schlüssel, kein Rechnungskonto, gewerbliche Nutzung erlaubt, Nennung Pflicht (openfreemap.org).
// Bis 0.0.9 Google Maps; im Play-Build blieb die Karte grau (Test Betreiber 13.12.2026).
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

// Pflichtnennung unter der Karte; dazu das Info-Zeichen der Karte selbst.
export const MAP_SOURCE = 'Karte: OpenFreeMap © OpenMapTiles · Daten und Filialen: © OpenStreetMap-Mitwirkende';

// Expo Go bringt MapLibre nicht mit; dort (oder falls das Modul fehlt) steht eine schlichte Fläche.
function loadMapLibre(): MapLibreModule | undefined {
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@maplibre/maplibre-react-native') as MapLibreModule;
  } catch {
    return undefined;
  }
}
const MapLibre = loadMapLibre();

// Karte mit Standort, Umkreis als Fläche und je einem Markt-Zeichen pro Filiale; darunter die Zeile mit
// der Anzahl und die Quellen. MapLibre gibt seine Marker nicht an TalkBack weiter (Rundgang 0.0.11: im
// Bedienungshilfen-Baum stand nur „Showing a Map created with MapLibre …“). Darum ist die Karte für TalkBack
// ausgeblendet; mit Screenreader stehen darunter die nächsten Filialen als Liste.
export function StoreMap(props: Props) {
  const count = props.branches.length;
  const screenReader = useScreenReaderEnabled();
  return (
    <View style={{ gap: Spacing.two }}>
      {MapLibre ? (
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <MapWithBranches {...props} maplibre={MapLibre} />
        </View>
      ) : (
        <StoreMapPlaceholder height={props.height} label={`Karte in dieser Version nicht verfügbar · ${count} ${count === 1 ? 'Filiale' : 'Filialen'}`} />
      )}
      {props.caption ? (
        <AppText weight="bold" size={14}>
          {props.caption}
        </AppText>
      ) : null}
      {MapLibre && screenReader ? <BranchList branches={props.branches} onPressBranch={props.onPressBranch} /> : null}
      {MapLibre ? (
        <AppText size={11} color={Colors.textSecondary}>
          {MAP_SOURCE}
        </AppText>
      ) : null}
    </View>
  );
}

// Höchstens so viele Filialen in der Liste für TalkBack, die nächsten zuerst.
export const BRANCH_LIST_MAX = 10;

// Die nächsten Filialen als Liste mit Name, Anschrift und Entfernung (nur mit Screenreader, statt der Karte).
function BranchList({ branches, onPressBranch }: { branches: Branch[]; onPressBranch?: (chainId: StoreId) => void }) {
  if (!branches.length) return null;
  const nearest = [...branches].sort((a, b) => a.distanceKm - b.distanceKm).slice(0, BRANCH_LIST_MAX);
  const rest = branches.length - nearest.length;
  return (
    <View style={{ gap: Spacing.one }}>
      <AppText weight="bold" size={14} accessibilityRole="header">Nächste Filialen</AppText>
      {nearest.map((branch) => {
        const label = `${getChain(branch.chainId).name}, ${[branch.address, formatKm(branch.distanceKm)].filter(Boolean).join(', ')}`;
        return onPressBranch ? (
          <Pressable key={branch.key} onPress={() => onPressBranch(branch.chainId)} accessibilityRole="button" accessibilityLabel={label}
            style={{ minHeight: TOUCH, justifyContent: 'center' }}>
            <AppText size={14}>{label}</AppText>
          </Pressable>
        ) : (
          <AppText key={branch.key} size={14} style={{ paddingVertical: Spacing.one }}>{label}</AppText>
        );
      })}
      {rest > 0 ? <AppText size={13} color={Colors.textSecondary}>{`und ${rest} weitere im Umkreis`}</AppText> : null}
    </View>
  );
}

const describe = (branch: Branch) => [branch.address, formatKm(branch.distanceKm)].filter(Boolean).join(' · ');

// Der Umkreis folgt sofort, der Ausschnitt gleitet mit. Dichte Filialen stehen als eine Kachel mit Zähler;
// nach jedem Zoomen oder Schieben wird neu gruppiert. Tipp auf eine Filiale zeigt unten ihre Anschrift.
function MapWithBranches({ center, radiusKm = 2, branches, height = 260, onPressBranch, maplibre }: Props & { maplibre: MapLibreModule }) {
  const { Map, Camera, GeoJSONSource, Layer, Marker } = maplibre;
  const cameraRef = useRef<CameraRef>(null);
  const [region, setRegion] = useState<MapRegion>(() => regionFor(center, radiusKm));
  // Bis die Karte vermessen ist, gilt eine übliche Handybreite.
  const [size, setSize] = useState<MapSize>({ width: 360, height });
  const [selectedKey, setSelectedKey] = useState<string>();

  const { latitude, longitude } = center;
  useEffect(() => {
    cameraRef.current?.fitBounds(boundsOf(regionFor({ latitude, longitude }, radiusKm)), { duration: 400 });
  }, [latitude, longitude, radiusKm]);

  const clusters = clusterBranches(branches, region, size, selectedKey);
  const selected = branches.find((branch) => branch.key === selectedKey);

  // Tipp auf eine Gruppe: hineinzoomen; trennt auch der kleinste Ausschnitt sie nicht, der Reihe nach wählen.
  const openCluster = (cluster: BranchCluster<Branch>) => {
    const target = zoomRegionFor(cluster.members, region);
    if (target) cameraRef.current?.fitBounds(boundsOf(target), { duration: 350 });
    else setSelectedKey(nextInGroup(cluster.members, selected, region, size).key);
  };

  return (
    <View
      onLayout={(event) => setSize({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
      style={{ height, borderRadius: Radius.large, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border }}>
      <Map
        style={{ flex: 1 }}
        mapStyle={MAP_STYLE}
        logo={false}
        compass={false}
        touchRotate={false}
        touchPitch={false}
        attributionPosition={{ top: 6, right: 6 }}
        onRegionDidChange={(event) => setRegion(regionOf(event.nativeEvent.bounds as Bounds))}
        onPress={() => setSelectedKey(undefined)}>
        <Camera ref={cameraRef} initialViewState={{ bounds: boundsOf(regionFor(center, radiusKm)) }} />
        <GeoJSONSource id="umkreis" data={circleFeature(center, radiusKm)}>
          <Layer type="fill" id="umkreis-flaeche" paint={{ 'fill-color': Colors.primary, 'fill-opacity': 0.12 }} />
          <Layer type="line" id="umkreis-rand" paint={{ 'line-color': Colors.primary, 'line-width': 2 }} />
        </GeoJSONSource>
        <Marker id="mitte" lngLat={[longitude, latitude]} anchor="bottom">
          <View accessible accessibilityLabel="Mitte des Umkreises">
            <MapPin size={30} color={Colors.primary} />
          </View>
        </Marker>
        {clusters.map((cluster) => (
          <Marker
            key={cluster.lead.key}
            id={`filiale-${cluster.lead.key}`}
            lngLat={[cluster.lead.longitude, cluster.lead.latitude]}
            onPress={cluster.members.length > 1 ? () => openCluster(cluster) : () => setSelectedKey(cluster.lead.key)}>
            <BranchTile branch={cluster.lead} more={cluster.members.length - 1} selected={cluster.lead.key === selectedKey} />
          </Marker>
        ))}
      </Map>
      {selected ? <SelectedBranch branch={selected} onClose={() => setSelectedKey(undefined)} onPressBranch={onPressBranch} /> : null}
    </View>
  );
}

// Markt-Zeichen (Logo aus der Datenbank, sonst Kürzel) auf weißem Grund. Eine Gruppe trägt „+3“ an der Ecke;
// die gewählte Filiale ist größer und rot umrandet.
function BranchTile({ branch, more, selected }: { branch: Branch; more: number; selected: boolean }) {
  const name = getChain(branch.chainId).name;
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={more ? `${name} und ${more} weitere Filialen` : `${name}, ${[branch.address, formatKm(branch.distanceKm)].filter(Boolean).join(', ')}`}
      // Platz oben rechts für die Zähler-Marke.
      style={{ paddingTop: 8, paddingRight: 10 }}>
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
  );
}

// Anschrift und Entfernung der gewählten Filiale unten auf der Karte (statt eines Info-Fensters am Zeichen).
function SelectedBranch({ branch, onClose, onPressBranch }: { branch: Branch; onClose: () => void; onPressBranch?: (chainId: StoreId) => void }) {
  const name = getChain(branch.chainId).name;
  const body = (
    <>
      <StoreBadge storeId={branch.chainId} size="small" />
      <View style={{ flex: 1, gap: 1 }}>
        <AppText weight="bold" size={14} numberOfLines={1}>
          {name}
        </AppText>
        <AppText size={12} color={Colors.textSecondary} numberOfLines={2}>
          {describe(branch)}
        </AppText>
      </View>
    </>
  );
  return (
    <View
      testID="map-selected-branch"
      style={{
        position: 'absolute', left: Spacing.two, right: Spacing.two, bottom: Spacing.two, flexDirection: 'row', alignItems: 'center',
        gap: Spacing.two, padding: Spacing.two, borderRadius: Radius.medium, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border,
      }}>
      {onPressBranch ? (
        <Pressable
          onPress={() => onPressBranch(branch.chainId)}
          accessibilityRole="button"
          accessibilityLabel={`${name} öffnen, ${describe(branch)}`}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          {body}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={`${name}, ${describe(branch)}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          {body}
        </View>
      )}
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Filiale schließen"
        hitSlop={8}
        style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={16} color={Colors.textSecondary} />
      </Pressable>
    </View>
  );
}
