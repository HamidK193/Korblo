import type { MapRegion } from '@/lib/map-clusters';

type Coordinates = { latitude: number; longitude: number };
// Wie MapLibre: [West, Süd, Ost, Nord] in Grad.
export type Bounds = [west: number, south: number, east: number, north: number];

const KM_PER_DEGREE = 111.32;

// Sichtbarer Kartenausschnitt, sodass der Umkreis knapp hineinpasst.
export function regionFor(center: Coordinates, radiusKm: number): MapRegion {
  const latitudeDelta = (radiusKm * 2.4) / KM_PER_DEGREE;
  const longitudeDelta = latitudeDelta / Math.cos((center.latitude * Math.PI) / 180);
  return { ...center, latitudeDelta, longitudeDelta };
}

export function boundsOf(region: MapRegion): Bounds {
  return [
    region.longitude - region.longitudeDelta / 2,
    region.latitude - region.latitudeDelta / 2,
    region.longitude + region.longitudeDelta / 2,
    region.latitude + region.latitudeDelta / 2,
  ];
}

export function regionOf([west, south, east, north]: Bounds): MapRegion {
  return { latitude: (south + north) / 2, longitude: (west + east) / 2, latitudeDelta: north - south, longitudeDelta: east - west };
}

// Umkreis als Vieleck für die Karte (MapLibre kennt keinen Kreis in Metern). radiusM steht in den
// Eigenschaften, damit Tests und Vorlesen den Radius kennen.
export function circleFeature(center: Coordinates, radiusKm: number, steps = 64): GeoJSON.Feature<GeoJSON.Polygon, { radiusM: number }> {
  const latitudeRadius = radiusKm / KM_PER_DEGREE;
  const longitudeRadius = latitudeRadius / Math.cos((center.latitude * Math.PI) / 180);
  const ring = Array.from({ length: steps + 1 }, (_, index) => {
    const angle = ((index % steps) / steps) * 2 * Math.PI;
    return [center.longitude + longitudeRadius * Math.cos(angle), center.latitude + latitudeRadius * Math.sin(angle)];
  });
  return { type: 'Feature', properties: { radiusM: radiusKm * 1000 }, geometry: { type: 'Polygon', coordinates: [ring] } };
}
