// AsyncStorage gibt es in Jest nicht nativ: für alle Tests den offiziellen Mock nutzen.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
