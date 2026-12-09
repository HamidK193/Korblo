// AsyncStorage gibt es in Jest nicht nativ: für alle Tests den offiziellen Mock nutzen.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
// Dateisystem im Speicher (Preis-Zwischenspeicher, lib/price-cache.ts).
jest.mock('expo-file-system', () => require('./__tests__/mocks/expo-file-system'));
// Lokale Mitteilungen (Preisalarme, lib/alarm-notifications.ts).
jest.mock('expo-notifications', () => require('./__tests__/mocks/expo-notifications'));
