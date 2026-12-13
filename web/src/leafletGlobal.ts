import L from "leaflet";

// leaflet.markercluster 1.5 hängt sich an das globale `L`. Dieses Modul wird vor dem Plugin
// importiert und setzt es, damit Leaflet im Bundle und im Plugin dasselbe Objekt ist.
(window as Window & { L?: typeof L }).L = L;

export default L;
