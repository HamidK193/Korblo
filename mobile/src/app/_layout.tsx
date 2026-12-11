import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, type NativeStackNavigationOptions } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';

import { BrandIntro } from '@/components/brand-intro';
import { ErrorState } from '@/components/system-states';
import { Onboarding } from '@/components/onboarding';
import { Colors, type ColorScheme } from '@/constants/theme';
import { useAlarmNotificationTaps } from '@/lib/alarm-notifications';
import { ColorSchemeProvider } from '@/lib/color-scheme';
import { AppStateProvider, useAppState } from '@/state/app-state';
import { FamilyProvider } from '@/state/family-state';
import { PlusProvider } from '@/state/plus-state';
import { PriceAlertsProvider } from '@/state/price-alerts-state';

SplashScreen.preventAutoHideAsync();

// Unerwarteter Fehler in einem Screen: freundliche Meldung statt rotem Bildschirm. In der Testphase
// steht der Fehlertext klein darunter (für Screenshots der Tester) und landet im Geräte-Log.
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => {
    console.error('Korblo ErrorBoundary:', error?.message, error?.stack);
  }, [error]);
  return <ErrorState onRetry={retry} detail={error?.message} />;
}

function navigationTheme(scheme: ColorScheme) {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: { ...base.colors, background: Colors.background, card: Colors.card, text: Colors.text, border: Colors.border, primary: Colors.primary },
  };
}

// Unterseiten: grosser iOS-Titel, Kopf in Creme (wie die Leiste der Website) ohne Trennlinie.
// Als Funktion, damit nach dem Wechsel Hell/Dunkel die aktuellen Farben gelten.
function pageOptions(): NativeStackNavigationOptions {
  return {
    contentStyle: { backgroundColor: Colors.background },
    headerLargeTitle: true,
    headerShadowVisible: false,
    headerLargeTitleShadowVisible: false,
    headerStyle: { backgroundColor: Colors.chrome },
    headerTintColor: Colors.primary,
    headerTitleStyle: { color: Colors.text },
    headerLargeTitleStyle: { color: Colors.text },
  };
}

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

function openProduct(id: string) {
  router.push({ pathname: '/produkt/[id]', params: { id } });
}

function openAlerts() {
  router.push('/alarme');
}

// Die Tabs erst zeigen, wenn der gespeicherte Zustand geladen ist. Sonst aendert sich
// der Warenkorb-Badge direkt nach dem Start, und iOS 26 kuerzt die Tab-Beschriftungen
// (react-native-screens #4749).
function AppNavigator() {
  const { loaded, onboarded } = useAppState();
  // Tippen auf eine Preisalarm-Mitteilung öffnet den Artikel (lokal) bzw. „Preisalarme“ (Push vom
  // Server mit { screen: 'alarme' }), sobald die Navigation steht.
  useAlarmNotificationTaps(loaded && onboarded, openProduct, openAlerts);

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
    <Stack screenOptions={pageOptions()}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Zurück' }} />
      <Stack.Screen name="produkt/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="preisalarm/[id]" options={sheetOptions([0.9])} />
      <Stack.Screen name="preis-melden/[id]" options={sheetOptions([0.9])} />
      <Stack.Screen name="korrektur/[id]" options={sheetOptions([0.9])} />
      <Stack.Screen name="kassenbon" options={{ presentation: 'modal', headerShown: false }} />
      <Stack.Screen name="konto" options={sheetOptions([0.7])} />
      <Stack.Screen name="plus" options={{ presentation: 'modal', headerShown: false }} />
      <Stack.Screen name="scanner" options={{ presentation: 'fullScreenModal', headerShown: false }} />
      <Stack.Screen name="listen" options={sheetOptions([0.7, 1])} />
      <Stack.Screen name="liste-bearbeiten" options={sheetOptions([0.6])} />
      <Stack.Screen name="liste-teilen/[id]" options={sheetOptions([0.8])} />
      <Stack.Screen name="liste" options={{ title: 'Liste übernehmen', headerLargeTitle: false }} />
      <Stack.Screen name="einkauf-fertig" options={{ presentation: 'fullScreenModal', headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="einfuehrung" options={{ presentation: 'fullScreenModal', headerShown: false }} />
      <Stack.Screen name="benachrichtigungen" options={{ title: 'Mitteilungen' }} />
      <Stack.Screen name="alarme" options={{ title: 'Preisalarme' }} />
      <Stack.Screen name="auth/callback" options={{ headerShown: false, animation: 'none' }} />
      <Stack.Screen name="familie/index" options={{ title: 'Familie & Gruppen' }} />
      <Stack.Screen name="familie/neu" options={{ title: 'Gruppe erstellen', headerLargeTitle: false }} />
      <Stack.Screen name="familie/beitreten" options={{ title: 'Gruppe beitreten', headerLargeTitle: false }} />
      <Stack.Screen name="familie/[id]" options={{ title: 'Gruppe' }} />
      <Stack.Screen name="kategorie/[id]" options={{ title: 'Kategorie' }} />
      <Stack.Screen name="marktvergleich" options={sheetOptions([0.75, 1])} />
      <Stack.Screen name="listen-artikel/[id]" options={sheetOptions([0.5])} />
      <Stack.Screen name="einkaufsmodus" options={{ title: 'Einkaufsmodus' }} />
      <Stack.Screen name="markt/[id]" options={{ title: 'Markt' }} />
      <Stack.Screen name="einstellungen/standort" options={{ title: 'Standort & Radius' }} />
      <Stack.Screen name="einstellungen/maerkte" options={{ title: 'Meine Märkte' }} />
      <Stack.Screen name="einstellungen/mitteilungen" options={{ title: 'Mitteilungen einstellen' }} />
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

// Beim Wechsel Hell/Dunkel baut sich die Navigation neu auf (key), damit jeder Screen
// die neuen Farben liest. Listen, Korb und Anmeldung bleiben erhalten (Provider darüber).
export default function RootLayout() {
  return (
    <ColorSchemeProvider>
      {(scheme) => (
        <ThemeProvider value={navigationTheme(scheme)}>
          <AppStateProvider>
            <FamilyProvider>
              <PlusProvider>
                <PriceAlertsProvider>
                  <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
                  <AppNavigator key={scheme} />
                  <IntroOverlay />
                </PriceAlertsProvider>
              </PlusProvider>
            </FamilyProvider>
          </AppStateProvider>
        </ThemeProvider>
      )}
    </ColorSchemeProvider>
  );
}
