import { CLUSTER_DISTANCE, MIN_LATITUDE_DELTA, clusterBranches, nextInGroup, zoomRegionFor, type MapRegion } from '@/lib/map-clusters';

// Dichte Filialen als eine Kachel mit Zähler (wie iPhone, docs/APP_ABGLEICH.md, 13.12.2026).

const region: MapRegion = { latitude: 48.77, longitude: 9.18, latitudeDelta: 0.1, longitudeDelta: 0.15 };
const size = { width: 360, height: 260 };
// 0,1 Breitengrad auf 260 Punkten: 1 Punkt ≈ 0,000385 Grad.
const perPoint = region.latitudeDelta / size.height;
const at = (key: string, distanceKm: number, dy: number, dx = 0) =>
  ({ key, distanceKm, latitude: region.latitude - dy * perPoint, longitude: region.longitude + dx * (region.longitudeDelta / size.width) });

test('tiles closer than 36 points form one group led by the nearest branch', () => {
  const near = at('a', 0.4, 0);
  const close = at('b', 0.2, CLUSTER_DISTANCE - 5);
  const far = at('c', 0.3, CLUSTER_DISTANCE * 3);
  const clusters = clusterBranches([near, close, far], region, size);
  expect(clusters.map((cluster) => [cluster.lead.key, cluster.members.map((member) => member.key)])).toEqual([
    ['b', ['b', 'a']],
    ['c', ['c']],
  ]);
});

test('the chosen branch always stands alone, branches far outside the view are left out', () => {
  const clusters = clusterBranches([at('a', 0.4, 0), at('b', 0.2, 2), at('x', 9, 2000)], region, size, 'a');
  expect(clusters.map((cluster) => cluster.members.map((member) => member.key))).toEqual([['b'], ['a']]);
});

test('a tap on a group zooms in on its branches, down to about 330 m', () => {
  const members = [at('a', 0.4, 0), at('b', 0.2, 20, 20)];
  const target = zoomRegionFor(members, region)!;
  expect(target.latitudeDelta).toBeLessThan(region.latitudeDelta);
  expect(target.latitudeDelta).toBeGreaterThanOrEqual(MIN_LATITUDE_DELTA);
  for (const member of members) expect(Math.abs(member.latitude - target.latitude)).toBeLessThan(target.latitudeDelta / 2);
  // Schon ganz nah: Zoomen trennt sie nicht mehr.
  expect(zoomRegionFor([at('a', 0.4, 0), at('b', 0.2, 0)], { ...region, latitudeDelta: MIN_LATITUDE_DELTA })).toBeUndefined();
});

test('inseparable branches are chosen one after another with each tap', () => {
  const tiny = { ...region, latitudeDelta: MIN_LATITUDE_DELTA, longitudeDelta: MIN_LATITUDE_DELTA * 1.5 };
  const a = { ...at('a', 0.2, 0) };
  const b = { ...at('b', 0.3, 0) };
  const c = { ...at('c', 0.4, 0) };
  expect(nextInGroup([a, b, c], undefined, tiny, size).key).toBe('a');
  // a ist gewählt und steht für sich; die Gruppe besteht aus b und c.
  expect(nextInGroup([b, c], a, tiny, size).key).toBe('b');
  expect(nextInGroup([a, c], b, tiny, size).key).toBe('c');
  expect(nextInGroup([a, b], c, tiny, size).key).toBe('a');
});
