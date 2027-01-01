import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, type NativeStackNavigationOptions } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { BrandIntro } from '@/components/brand-intro';
import { SchemeCurtain } from '@/components/scheme-curtain';
import { UndoToast } from '@/components/undo-toast';
import { ErrorState } from '@/components/system-states';
import { Onboarding } from '@/components/onboarding';
import { Colors, type ColorScheme } from '@/constants/theme';
import { LanguageProvider, useLanguage } from '@/i18n/language';
import { useAlarmNotificationTaps } from '@/lib/alarm-notifications';
import { ColorSchemeProvider } from '@/lib/color-scheme';
import { whenDisplayFontReady } from '@/lib/fonts';
import { useInvitation } from '@/lib/group-invitation';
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

// Preisalarme, Eingang und Einstellungen liegen auf der einen Seite „Mitteilungen“.
function openAlerts() {
  router.push('/benachrichtigungen');
}

// Die Tabs erst zeigen, wenn der gespeicherte Zustand geladen ist. Sonst aendert sich
// der Warenkorb-Badge direkt nach dem Start, und iOS 26 kuerzt die Tab-Beschriftungen
// (react-native-screens #4749).
function AppNavigator() {
  const { ready: languageReady, t } = useLanguage();
  const { loaded, onboarded, completeOnboarding } = useAppState();
  const searchAfterOnboarding = useRef(false);
  const invitation = useInvitation();
  const [openedFromInvitation, setOpenedFromInvitation] = useState(Boolean(invitation));
  if (invitation && !openedFromInvitation) setOpenedFromInvitation(true);

  useEffect(() => {
    if (!loaded || !onboarded || !searchAfterOnboarding.current) return;
    searchAfterOnboarding.current = false;
    router.navigate('/suche');
  }, [loaded, onboarded]);
  // Tippen auf eine Preisalarm-Mitteilung öffnet den Artikel (lokal) bzw. „Mitteilungen“ (Push vom
  // Server mit { screen: 'alarme' }), sobald die Navigation steht.
  useAlarmNotificationTaps(loaded && onboarded, openProduct, openAlerts);

  useEffect(() => {
    if (loaded && languageReady) {
      SplashScreen.hideAsync();
    }
  }, [languageReady, loaded]);

  if (!loaded || !languageReady) {
    return null;
  }

  if (!onboarded && !invitation && !openedFromInvitation) {
    return <Onboarding onSearch={() => {
      searchAfterOnboarding.current = true;
      completeOnboarding();
    }} />;
  }

  // „Rückgängig“ nach dem Löschen (lib/undo.ts) liegt über allen Seiten.
  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={pageOptions()}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t('common.back') }} />
        <Stack.Screen name="produkt/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="preisalarm/[id]" options={sheetOptions([0.9])} />
        <Stack.Screen name="preis-melden/[id]" options={sheetOptions([0.9])} />
        <Stack.Screen name="korrektur/[id]" options={sheetOptions([0.9])} />
        <Stack.Screen name="kassenbon" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="konto" options={{ title: t('account.signIn'), headerLargeTitle: false }} />
        <Stack.Screen name="plus" options={{ title: 'Korblo Plus', headerLargeTitle: false }} />
        <Stack.Screen name="plus-kaufpruefung" options={{ title: 'Play-Kaufprüfung', headerLargeTitle: false }} />
        <Stack.Screen name="scanner" options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="listen" options={sheetOptions([0.7, 1])} />
        <Stack.Screen name="gruppenkorb/[id]" options={sheetOptions([0.6, 1])} />
        <Stack.Screen name="liste-bearbeiten" options={sheetOptions([0.6])} />
        <Stack.Screen name="liste-teilen/[id]" options={sheetOptions([0.8])} />
        <Stack.Screen name="liste" options={{ title: t('basket.copyReceive'), headerLargeTitle: false }} />
        <Stack.Screen name="einkauf-fertig" options={{ presentation: 'fullScreenModal', headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="einfuehrung" options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="benachrichtigungen" options={{ title: t('profile.notifications') }} />
        <Stack.Screen name="alarme" options={{ title: t('profile.notifications') }} />
        <Stack.Screen name="auth/callback" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="einladung" options={{ title: t('groups.invitation'), headerLargeTitle: false }} />
        <Stack.Screen name="familie/index" options={{ title: t('groups.title') }} />
        <Stack.Screen name="familie/neu" options={{ title: t('groups.new'), headerLargeTitle: false }} />
        <Stack.Screen name="familie/beitreten" options={{ title: t('groups.manualCode'), headerLargeTitle: false }} />
        <Stack.Screen name="familie/[id]" options={{ title: t('groups.group') }} />
        <Stack.Screen name="kategorie/[id]" options={{ title: t('filter.category') }} />
        <Stack.Screen name="marktvergleich" options={sheetOptions([0.75, 1])} />
        <Stack.Screen name="listen-artikel/[id]" options={sheetOptions([0.5])} />
        <Stack.Screen name="einkaufsmodus" options={{ title: t('basket.shoppingMode') }} />
        <Stack.Screen name="markt/[id]" options={{ title: t('market.title') }} />
        <Stack.Screen name="einstellungen/sprache" options={{ title: t('language.title') }} />
        <Stack.Screen name="einstellungen/standort" options={{ title: t('profile.location') }} />
        <Stack.Screen name="einstellungen/maerkte" options={{ title: t('profile.stores') }} />
        <Stack.Screen name="einstellungen/mitteilungen" options={{ title: t('notifications.settings') }} />
        {/* Nur noch Weiterleitung zu „Rechtliches“ (Datenschutz und „Deine Daten“ stehen dort). */}
        <Stack.Screen name="einstellungen/datenschutz" options={{ title: t('profile.legal') }} />
        <Stack.Screen name="einstellungen/datenquellen" options={{ title: t('profile.sources') }} />
        <Stack.Screen name="einstellungen/hilfe" options={{ title: t('profile.helpFeedback') }} />
        <Stack.Screen name="einstellungen/rechtliches" options={{ title: t('profile.legal') }} />
        <Stack.Screen name="einstellungen/dokument/[doc]" options={{ headerLargeTitle: false }} />
      </Stack>
      <UndoToast />
    </View>
  );
}

// Höchstens so lange nach dem Laden des Zustands auf Fredoka warten (sonst springen Überschriften um).
const INTRO_FONT_WAIT_MS = 1_000;

// Startanimation über allem, bis sie fertig, der gespeicherte Zustand geladen und Fredoka bereit ist
// (spätestens 1 s nach dem Laden). Auf das Netz wartet sie nie.
function IntroOverlay() {
  const { loaded } = useAppState();
  const [fontWaited, setFontWaited] = useState(false);
  const [done, setDone] = useState(false);
  const finish = useCallback(() => setDone(true), []);
  useEffect(() => {
    if (!loaded) return;
    let active = true;
    void whenDisplayFontReady(INTRO_FONT_WAIT_MS).then(() => {
      if (active) setFontWaited(true);
    });
    return () => {
      active = false;
    };
  }, [loaded]);
  if (done) {
    return null;
  }
  return <BrandIntro ready={loaded && fontWaited} onDone={finish} />;
}

// Beim Wechsel Hell/Dunkel baut sich die Navigation neu auf (key), damit jeder Screen
// die neuen Farben liest. Listen, Korb und Anmeldung bleiben erhalten (Provider darüber).
// Der Vorhang (SchemeCurtain) deckt den Neuaufbau ab, damit nichts flackert.
export default function RootLayout() {
  return <LanguageProvider><ThemedApp /></LanguageProvider>;
}

function ThemedApp() {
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
                  <SchemeCurtain scheme={scheme} />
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
