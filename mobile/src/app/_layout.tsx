import { DefaultTheme, Stack, ThemeProvider, type NativeStackNavigationOptions } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';

import { BrandIntro } from '@/components/brand-intro';
import { ErrorState } from '@/components/system-states';
import { Onboarding } from '@/components/onboarding';
import { Colors } from '@/constants/theme';
import { AppStateProvider, useAppState } from '@/state/app-state';
import { FamilyProvider } from '@/state/family-state';

SplashScreen.preventAutoHideAsync();

// Unerwarteter Fehler in einem Screen: freundliche Meldung statt rotem Bildschirm.
export function ErrorBoundary({ retry }: { error: Error; retry: () => Promise<void> }) {
  return <ErrorState onRetry={retry} />;
}

const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: Colors.background, primary: Colors.primary },
};

// Unterseiten: grosser iOS-Titel, weisser Kopf ohne Trennlinie.
const pageOptions: NativeStackNavigationOptions = {
  contentStyle: { backgroundColor: Colors.background },
  headerLargeTitle: true,
  headerShadowVisible: false,
  headerLargeTitleShadowVisible: false,
  headerStyle: { backgroundColor: Colors.background },
  headerTintColor: Colors.primary,
  headerTitleStyle: { color: Colors.text },
  headerLargeTitleStyle: { color: Colors.text },
};

// Bottom-Sheets. Ohne feste Hoehe bleibt der Sheet-Inhalt leer (Layout-Hoehe 0).
function sheetOptions(detents: number[]): NativeStackNavigationOptions {
  return {
    presentation: 'formSheet',
    headerShown: false,
    contentStyle: { backgroundColor: Colors.background, height: '100%' },
    sheetAllowedDetents: detents,
    sheetGrabberVisible: true,
    sheetCornerRadius: 28,
  };
}

// Die Tabs erst zeigen, wenn der gespeicherte Zustand geladen ist. Sonst aendert sich
// der Warenkorb-Badge direkt nach dem Start, und iOS 26 kuerzt die Tab-Beschriftungen
// (react-native-screens #4749).
function AppNavigator() {
  const { loaded, onboarded } = useAppState();

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  if (!onboarded) {
    return <Onboarding />;
  }

  return (
    <Stack screenOptions={pageOptions}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Zurück' }} />
      <Stack.Screen name="produkt/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="basic/[id]" options={sheetOptions([0.6, 1])} />
      <Stack.Screen name="preisalarm/[id]" options={sheetOptions([0.9])} />
      <Stack.Screen name="preis-melden/[id]" options={sheetOptions([0.9])} />
      <Stack.Screen name="konto" options={sheetOptions([0.7])} />
      <Stack.Screen name="plus" options={{ presentation: 'modal', headerShown: false }} />
      <Stack.Screen name="scanner" options={{ presentation: 'fullScreenModal', headerShown: false }} />
      <Stack.Screen name="listen" options={sheetOptions([0.7, 1])} />
      <Stack.Screen name="liste-bearbeiten" options={sheetOptions([0.6])} />
      <Stack.Screen name="liste-teilen/[id]" options={sheetOptions([0.8])} />
      <Stack.Screen name="liste" options={{ title: 'Liste übernehmen', headerLargeTitle: false }} />
      <Stack.Screen name="einkauf-fertig" options={{ presentation: 'fullScreenModal', headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="einfuehrung" options={{ presentation: 'fullScreenModal', headerShown: false }} />
      <Stack.Screen name="benachrichtigungen" options={{ title: 'Benachrichtigungen' }} />
      <Stack.Screen name="auth/callback" options={{ headerShown: false, animation: 'none' }} />
      <Stack.Screen name="familie/index" options={{ title: 'Familie & Gruppen' }} />
      <Stack.Screen name="familie/neu" options={{ title: 'Gruppe erstellen', headerLargeTitle: false }} />
      <Stack.Screen name="familie/beitreten" options={{ title: 'Gruppe beitreten', headerLargeTitle: false }} />
      <Stack.Screen name="familie/[id]" options={{ title: 'Gruppe' }} />
      <Stack.Screen name="kategorie/[id]" options={{ title: 'Kategorie' }} />
      <Stack.Screen name="marktvergleich" options={{ title: 'Marktvergleich' }} />
      <Stack.Screen name="einkaufsmodus" options={{ title: 'Einkaufsmodus' }} />
      <Stack.Screen name="markt/[id]" options={{ title: 'Markt' }} />
      <Stack.Screen name="einstellungen/standort" options={{ title: 'Standort & Radius' }} />
      <Stack.Screen name="einstellungen/maerkte" options={{ title: 'Meine Märkte' }} />
      <Stack.Screen name="einstellungen/mitteilungen" options={{ title: 'Mitteilungen' }} />
      <Stack.Screen name="einstellungen/datenschutz" options={{ title: 'Datenschutz & Werbung' }} />
      <Stack.Screen name="einstellungen/datenquellen" options={{ title: 'Datenquellen' }} />
      <Stack.Screen name="einstellungen/hilfe" options={{ title: 'Hilfe & Feedback' }} />
      <Stack.Screen name="einstellungen/rechtliches" options={{ title: 'Rechtliches' }} />
      <Stack.Screen name="einstellungen/dokument/[doc]" options={{ headerLargeTitle: false }} />
    </Stack>
  );
}

// Startanimation über allem, bis sie fertig und der gespeicherte Zustand geladen ist.
function IntroOverlay() {
  const { loaded } = useAppState();
  const [done, setDone] = useState(false);
  const finish = useCallback(() => setDone(true), []);
  if (done) {
    return null;
  }
  return <BrandIntro ready={loaded} onDone={finish} />;
}

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <AppStateProvider>
        <FamilyProvider>
          <StatusBar style="dark" />
          <AppNavigator />
          <IntroOverlay />
        </FamilyProvider>
      </AppStateProvider>
    </ThemeProvider>
  );
}
