// MapLibre (Karte, components/store-map.tsx) in Jest: einfache Ansichten statt nativer Karte.
// Der Umkreis erscheint als Text „Kreis 5000 m“, jede Filiale als drückbare Ansicht mit testID.
import { createElement, useImperativeHandle, type ReactNode, type Ref } from 'react';
import { Pressable, Text, View } from 'react-native';

export const mockFitBounds = jest.fn();

export function Map({ children, accessibilityLabel }: { children?: ReactNode; accessibilityLabel?: string }) {
  return createElement(View, { testID: 'maplibre-map', accessibilityLabel }, children);
}

export function Camera({ ref }: { ref?: Ref<{ fitBounds: typeof mockFitBounds }> }) {
  useImperativeHandle(ref, () => ({ fitBounds: mockFitBounds }));
  return null;
}

export function GeoJSONSource({ data, children }: { data: { properties?: { radiusM?: number } }; children?: ReactNode }) {
  return createElement(View, null, createElement(Text, null, `Kreis ${data.properties?.radiusM ?? 0} m`), children);
}

export function Layer() {
  return null;
}

export function Marker({ id, onPress, children }: { id?: string; onPress?: () => void; children: ReactNode }) {
  return createElement(Pressable, { testID: `marker-${id ?? ''}`, onPress }, children);
}
