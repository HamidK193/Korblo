// Erweitert app.json. Auf Android nutzt react-native-maps immer Google Maps und braucht dafür einen
// API-Schlüssel. Er kommt nur aus der Umgebung (GitHub-Secret GOOGLE_MAPS_ANDROID_API_KEY, siehe
// docs/STORES.md), nie ins Repo. Ohne Schlüssel zeigt die Android-App statt der Karte eine
// schlichte Fläche (src/components/store-map.tsx); Expo Go bringt einen eigenen Schlüssel mit.
module.exports = ({ config }) => {
  const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();
  return {
    ...config,
    plugins: androidGoogleMapsApiKey
      ? [...(config.plugins ?? []), ['react-native-maps', { androidGoogleMapsApiKey }]]
      : config.plugins,
    extra: { ...config.extra, googleMapsConfigured: Boolean(androidGoogleMapsApiKey) },
  };
};
