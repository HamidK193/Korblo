import { boundsOf, circleFeature, regionFor, regionOf } from '@/lib/map-geometry';

// Karte mit MapLibre (seit 0.0.10): Ausschnitt als [West, Süd, Ost, Nord], Umkreis als Vieleck.

test('region and bounds convert both ways', () => {
  const region = regionFor({ latitude: 48.77, longitude: 9.18 }, 5);
  const [west, south, east, north] = boundsOf(region);
  expect(west).toBeLessThan(9.18);
  expect(east).toBeGreaterThan(9.18);
  expect(north - south).toBeCloseTo((5 * 2.4) / 111.32, 6);
  const back = regionOf([west, south, east, north]);
  expect(back.latitude).toBeCloseTo(48.77, 6);
  expect(back.longitude).toBeCloseTo(9.18, 6);
  expect(back.latitudeDelta).toBeCloseTo(region.latitudeDelta, 6);
  expect(back.longitudeDelta).toBeCloseTo(region.longitudeDelta, 6);
});

test('the radius ring is closed and every point lies about radiusKm from the center', () => {
  const center = { latitude: 48.77, longitude: 9.18 };
  const feature = circleFeature(center, 2, 32);
  const ring = feature.geometry.coordinates[0];
  expect(feature.properties.radiusM).toBe(2000);
  expect(ring).toHaveLength(33);
  expect(ring[0]).toEqual(ring[32]);
  for (const [lng, lat] of ring) {
    const dy = (lat - center.latitude) * 111.32;
    const dx = (lng - center.longitude) * 111.32 * Math.cos((center.latitude * Math.PI) / 180);
    expect(Math.hypot(dx, dy)).toBeCloseTo(2, 1);
  }
});
