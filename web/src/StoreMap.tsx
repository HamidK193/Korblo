import { useEffect, useRef } from "react";
import L from "./leafletGlobal";
import "leaflet.markercluster";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import { CHAIN_BADGES, useChainLogos, type ChainLogos } from "./chainLogos";
import { formatDistance, type MapStore } from "./storeMap";
import type { GeoPoint } from "./stores";

// Karte mit OpenStreetMap-Kacheln (Leaflet): kein Schlüssel, keine Kosten. Nutzungsregeln des
// Kachelservers (operations.osmfoundation.org/policies/tiles): Namensnennung sichtbar, kein Vorabladen,
// Kacheln nur aus dem Zwischenspeicher des Browsers. Ein anderer Anbieter → docs/APP_ABGLEICH.md.
// Kein eigener Standort-Punkt: Mitte ist die Postleitzahl.
// Dichte Filialen wie auf dem iPhone (docs/APP_ABGLEICH.md, „Karte: dichte Filialen …“): Würden sich Kacheln
// überdecken, steht nur die nächste Filiale als Kachel mit dunkler Marke „+3“; ein Klick vergrößert auf diese
// Filialen, im kleinsten Ausschnitt fächern sie sich auf. Nach jedem Zoomen wird neu gruppiert.
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-Mitwirkende</a>';

function readColor(name: string, fallback: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function badgeElement(store: MapStore) {
  const badge = CHAIN_BADGES[store.chainId];
  const element = document.createElement("span");
  element.className = "store-pin-badge";
  element.style.background = badge.bg;
  element.style.color = badge.fg;
  element.textContent = badge.short;
  return element;
}

function pinElement(store: MapStore, logos: ChainLogos | undefined) {
  const pin = document.createElement("span");
  pin.className = "store-pin";
  const url = logos?.get(store.chainId);
  if (url) {
    const image = document.createElement("img");
    image.src = url;
    image.alt = "";
    image.decoding = "async";
    // Ohne Netz oder kaputtes Bild: Kürzel in Kettenfarbe.
    image.addEventListener("error", () => image.replaceWith(badgeElement(store)), { once: true });
    pin.append(image);
  } else {
    pin.append(badgeElement(store));
  }
  return pin;
}

function pinIcon(store: MapStore, logos: ChainLogos | undefined) {
  return L.divIcon({ html: pinElement(store, logos), className: "store-pin-wrap", iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -12] });
}

const storeOf = new WeakMap<L.Marker, MapStore>();

// Gruppe: Kachel der nächsten Filiale (zur Mitte der PLZ) mit dunkler Marke „+N“ für die weiteren.
function clusterIcon(cluster: L.MarkerCluster, logos: ChainLogos | undefined) {
  const stores = cluster.getAllChildMarkers().flatMap((marker) => {
    const store = storeOf.get(marker);
    return store ? [store] : [];
  });
  const nearest = stores.reduce<MapStore | undefined>((best, store) => (!best || store.distanceKm < best.distanceKm ? store : best), undefined);
  const count = cluster.getChildCount();
  const wrap = document.createElement("span");
  wrap.className = "store-cluster";
  wrap.title = `${count} Filialen – zum Vergrößern klicken`;
  if (nearest) wrap.append(pinElement(nearest, logos));
  const more = document.createElement("span");
  more.className = "store-cluster-count";
  more.textContent = `+${count - 1}`;
  wrap.append(more);
  return L.divIcon({ html: wrap, className: "store-pin-wrap", iconSize: [26, 26], iconAnchor: [13, 13] });
}

function popupContent(store: MapStore) {
  const box = document.createElement("div");
  box.className = "store-pop";
  const title = document.createElement("strong");
  title.textContent = store.chain;
  const address = document.createElement("span");
  address.textContent = store.address;
  const distance = document.createElement("span");
  distance.className = "store-pop-distance";
  distance.textContent = `${formatDistance(store.distanceKm)} entfernt`;
  box.append(title, address, distance);
  return box;
}

export default function StoreMap({ center, radiusKm, stores }: { center: GeoPoint; radiusKm: number; stores: MapStore[] }) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const circle = useRef<L.Circle | null>(null);
  const markers = useRef<L.MarkerClusterGroup | null>(null);
  const logosRef = useRef<ChainLogos | undefined>(undefined);
  const logos = useChainLogos();

  useEffect(() => {
    if (!host.current) return;
    const instance = L.map(host.current, {
      center: [center.lat, center.lon],
      zoom: 12,
      // Im Panel scrollt das Mausrad die Seite, nicht die Karte; Zoomen über + / − oder zwei Finger.
      scrollWheelZoom: false,
      // Für Tastatur und Screenreader ausgeblendet; die Liste „Nächste Filialen“ darunter ersetzt sie.
      keyboard: false,
      attributionControl: false,
      zoomSnap: 0.25
    });
    L.control.attribution({ prefix: '<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>' }).addTo(instance);
    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION, keepBuffer: 1 }).addTo(instance);
    const accent = readColor("--primary", "#c2341d");
    circle.current = L.circle([center.lat, center.lon], {
      radius: radiusKm * 1000,
      color: accent,
      weight: 2,
      fillColor: accent,
      fillOpacity: 0.08,
      interactive: false
    }).addTo(instance);
    markers.current = L.markerClusterGroup({
      // Kacheln sind 26 px groß: näher als etwa 30 px überdecken sie sich.
      maxClusterRadius: 30,
      showCoverageOnHover: false,
      spiderfyOnMaxZoom: true,
      zoomToBoundsOnClick: true,
      iconCreateFunction: (cluster) => clusterIcon(cluster, logosRef.current)
    }).addTo(instance);
    instance.fitBounds(circle.current.getBounds(), { padding: [8, 8] });
    map.current = instance;
    // Das Panel öffnet animiert bzw. ändert die Breite: Größe nachziehen, sonst fehlen Kacheln.
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(host.current);
    // Nichts in der ausgeblendeten Karte per Tab erreichbar (Gruppen, Zoom, Links); Leaflet setzt tabindex neu.
    const container = host.current;
    // Nur setzen, wo nötig: Jedes setAttribute meldet sich sonst wieder beim Beobachter (Endlosschleife).
    const unfocus = () => container.querySelectorAll<HTMLElement>("a[href], button, [tabindex]")
      .forEach((element) => {
        if (element.getAttribute("tabindex") !== "-1") element.setAttribute("tabindex", "-1");
      });
    unfocus();
    const focusGuard = new MutationObserver(unfocus);
    focusGuard.observe(container, { subtree: true, childList: true, attributes: true, attributeFilter: ["tabindex"] });
    return () => {
      focusGuard.disconnect();
      observer.disconnect();
      instance.remove();
      map.current = null;
      circle.current = null;
      markers.current = null;
    };
    // Die Karte entsteht einmal; Mitte und Umkreis zieht der nächste Effekt nach.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Umkreis und Mitte gehen sofort mit, ohne Speichern und ohne Neuladen.
  useEffect(() => {
    const instance = map.current;
    const ring = circle.current;
    if (!instance || !ring) return;
    ring.setLatLng([center.lat, center.lon]);
    ring.setRadius(radiusKm * 1000);
    instance.fitBounds(ring.getBounds(), { padding: [8, 8], animate: true });
  }, [center.lat, center.lon, radiusKm]);

  useEffect(() => {
    const layer = markers.current;
    if (!layer) return;
    logosRef.current = logos;
    layer.clearLayers();
    layer.addLayers(stores.map((store) => {
      const marker = L.marker([store.lat, store.lon], {
        icon: pinIcon(store, logos),
        title: `${store.chain}, ${store.address}`,
        alt: store.chain,
        riseOnHover: true,
        keyboard: false
      }).bindPopup(popupContent(store), { closeButton: false, autoPanPadding: [12, 12] });
      storeOf.set(marker, store);
      return marker;
    }));
  }, [stores, logos]);

  // Screenreader lesen Gruppen nur als „+4“ und nicht alle Filialen (wie auf Android): Karte ausblenden, nichts darin
  // per Tab erreichbar; „Nächste Filialen“ unter der Karte nennt die Filialen.
  return <div ref={host} className="store-map-canvas" aria-hidden="true" />;
}
