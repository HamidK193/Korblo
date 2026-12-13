// Dichte Filialen auf der Karte als eine Kachel mit Zähler, wie auf dem iPhone (docs/APP_ABGLEICH.md, „Karte:
// dichte Filialen als eine Kachel mit Zähler“). Würden sich zwei Kacheln beim aktuellen Maßstab überdecken, steht
// nur die nächste Filiale da, mit „+3“ für die weiteren. Nach jedem Zoomen oder Schieben wird neu gruppiert.

export type MapRegion = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
export type MapSize = { width: number; height: number };
type Point = { key: string; latitude: number; longitude: number; distanceKm: number };
export type BranchCluster<T extends Point> = { lead: T; members: T[] };

// Kacheln, die näher als 36 Punkte beieinander lägen, werden zusammengefasst (gleicher Wert wie auf dem iPhone).
export const CLUSTER_DISTANCE = 36;
// Kleinster Ausschnitt beim Hineinzoomen, etwa 330 m hoch; trennt auch er die Filialen nicht, wählt jeder Tipp
// der Reihe nach eine von ihnen.
export const MIN_LATITUDE_DELTA = 0.33 / 111.32;

// Lage auf dem Bildschirm in Punkten; für Ausschnitte im Stadtmaßstab reicht die lineare Näherung.
function project(point: Point, region: MapRegion, size: MapSize) {
  return {
    x: ((point.longitude - (region.longitude - region.longitudeDelta / 2)) / region.longitudeDelta) * size.width,
    y: ((region.latitude + region.latitudeDelta / 2 - point.latitude) / region.latitudeDelta) * size.height,
  };
}

function overlap(a: Point, b: Point, region: MapRegion, size: MapSize) {
  const pa = project(a, region, size);
  const pb = project(b, region, size);
  return Math.hypot(pa.x - pb.x, pa.y - pb.y) < CLUSTER_DISTANCE;
}

// Filialen im Ausschnitt (mit etwas Rand), gruppiert; die nächste Filiale führt die Gruppe an. Die gewählte
// Filiale steht immer für sich.
export function clusterBranches<T extends Point>(branches: readonly T[], region: MapRegion, size: MapSize, selectedKey?: string): BranchCluster<T>[] {
  const marginLat = region.latitudeDelta * 0.6;
  const marginLon = region.longitudeDelta * 0.6;
  const visible = branches
    .filter((branch) => Math.abs(branch.latitude - region.latitude) <= marginLat && Math.abs(branch.longitude - region.longitude) <= marginLon)
    .sort((a, b) => a.distanceKm - b.distanceKm || a.key.localeCompare(b.key));
  const clusters: BranchCluster<T>[] = [];
  for (const branch of visible) {
    if (branch.key === selectedKey) {
      clusters.push({ lead: branch, members: [branch] });
      continue;
    }
    const near = clusters.find((cluster) => cluster.lead.key !== selectedKey && overlap(cluster.lead, branch, region, size));
    if (near) near.members.push(branch);
    else clusters.push({ lead: branch, members: [branch] });
  }
  return clusters;
}

// Ausschnitt, der die Filialen einer Gruppe zeigt; undefined, wenn Hineinzoomen sie nicht mehr trennt.
export function zoomRegionFor(members: readonly Point[], current: MapRegion): MapRegion | undefined {
  const lats = members.map((member) => member.latitude);
  const lons = members.map((member) => member.longitude);
  const latitude = (Math.min(...lats) + Math.max(...lats)) / 2;
  const longitude = (Math.min(...lons) + Math.max(...lons)) / 2;
  const cos = Math.cos((latitude * Math.PI) / 180);
  const span = Math.max(Math.max(...lats) - Math.min(...lats), (Math.max(...lons) - Math.min(...lons)) * cos);
  const latitudeDelta = Math.max(MIN_LATITUDE_DELTA, span * 2.5);
  if (latitudeDelta >= current.latitudeDelta * 0.9) return undefined;
  return { latitude, longitude, latitudeDelta, longitudeDelta: latitudeDelta / cos };
}

// Nächste Filiale beim Durchschalten einer Gruppe, die sich nicht trennen lässt (die gewählte zählt mit).
export function nextInGroup<T extends Point>(members: readonly T[], selected: T | undefined, region: MapRegion, size: MapSize): T {
  const group = [...members];
  if (selected && !group.some((member) => member.key === selected.key) && overlap(selected, members[0], region, size)) group.push(selected);
  group.sort((a, b) => a.distanceKm - b.distanceKm || a.key.localeCompare(b.key));
  const index = group.findIndex((member) => member.key === selected?.key);
  return group[(index + 1) % group.length];
}
