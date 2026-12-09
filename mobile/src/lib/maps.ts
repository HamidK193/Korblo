import { Linking, Platform } from 'react-native';

export type RouteTarget = { name: string; address?: string; latitude?: number; longitude?: number };

// Route zur Filiale: Apple Karten auf dem iPhone, sonst Google Maps (auf Android öffnet der Link
// die Karten-App, ohne sie den Browser). Ohne Koordinaten wird nach Name und Adresse gesucht.
export function routeUrl(target: RouteTarget, os: string = Platform.OS): string {
  const { latitude, longitude } = target;
  const located = Number.isFinite(latitude) && Number.isFinite(longitude) && !(latitude === 0 && longitude === 0);
  const destination = located ? `${latitude},${longitude}` : [target.name, target.address].filter(Boolean).join(', ');
  return os === 'ios'
    ? `https://maps.apple.com/?daddr=${encodeURIComponent(destination)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

export function openRoute(target: RouteTarget) {
  void Linking.openURL(routeUrl(target)).catch(() => undefined);
}
