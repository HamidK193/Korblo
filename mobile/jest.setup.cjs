// AsyncStorage gibt es in Jest nicht nativ: für alle Tests den offiziellen Mock nutzen.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
// Dateisystem im Speicher (Preis-Zwischenspeicher, lib/price-cache.ts).
jest.mock('expo-file-system', () => require('./__tests__/mocks/expo-file-system'));
// Lokale Mitteilungen (Preisalarme, lib/alarm-notifications.ts).
jest.mock('expo-notifications', () => require('./__tests__/mocks/expo-notifications'));
// Systemabfrage zur Bewertung (lib/review-prompt.ts): in Jest immer verfügbar, ohne Dialog.
jest.mock('expo-store-review', () => ({ isAvailableAsync: jest.fn(async () => true), requestReview: jest.fn(async () => undefined) }));
// Karte (components/store-map.tsx): MapLibre ist nativ, in Jest einfache Ansichten.
jest.mock('@maplibre/maplibre-react-native', () => require('./__tests__/mocks/maplibre'));
