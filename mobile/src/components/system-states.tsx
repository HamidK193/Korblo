import { ActivityIndicator, Pressable, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/settings';
import { AppText, ContentTitle, Icon, IconBadge, SupportingText, type IconName } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { isLargeFont } from '@/lib/font-scale';
import { formatDate } from '@/lib/pricing';
import { observedDateText } from '@/lib/observed-date';
import { useAppState, type PriceDataStatus } from '@/state/app-state';

type ListStateProps = {
  status: 'loading' | 'empty' | 'offline';
  title?: string;
  text?: string;
  loadedAt?: string;
  onRetry?: () => void;
  actionLabel?: string;
  children?: React.ReactNode;
  compact?: boolean;
};

// A common loading, empty or offline treatment for catalog and list screens.
export function ListState({ status, title, text, loadedAt, onRetry, actionLabel, children, compact }: ListStateProps) {
  if (status === 'loading') {
    return (
      <View accessibilityLabel="Produkte werden geladen" accessibilityRole="progressbar" style={{ flexDirection: 'row', gap: Spacing.three, paddingHorizontal: compact ? Spacing.four : 0 }}>
        {[0, 1].map((item) => (
          <View key={item} style={{ flex: 1, maxWidth: compact ? 148 : undefined, gap: Spacing.two }}>
            <View accessibilityLabel="Produktbild-Platzhalter" accessibilityRole="image" style={{ aspectRatio: 1, borderRadius: Radius.large, backgroundColor: Colors.tile }} />
            <View style={{ height: 12, width: '72%', borderRadius: Radius.pill, backgroundColor: Colors.tile }} />
            <View style={{ height: 10, width: '48%', borderRadius: Radius.pill, backgroundColor: Colors.tile }} />
          </View>
        ))}
      </View>
    );
  }

  if (status === 'offline') {
    const dated = loadedAt ? `Datenstand: ${formatDate(loadedAt.slice(0, 10))}.` : undefined;
    const offlineText = [text ?? 'Keine Verbindung. Du siehst zuletzt gespeicherte Daten.', dated].filter(Boolean).join(' ');
    return (
      <EmptyState title={title ?? 'Gerade offline'} text={offlineText} icon={{ ios: 'wifi.slash', android: 'wifi_off', web: 'wifi_off' }} style={compact ? { paddingVertical: Spacing.two } : undefined}>
        {children}
        {onRetry ? <ListStateAction label={actionLabel ?? 'Erneut versuchen'} onPress={onRetry} /> : null}
      </EmptyState>
    );
  }

  return (
    <EmptyState title={title ?? 'Noch keine Produkte'} text={text ?? 'Hier gibt es noch nichts zu sehen.'} style={compact ? { paddingVertical: Spacing.two } : undefined}>
      {children}
      {onRetry ? <ListStateAction label={actionLabel ?? 'Anderen Begriff versuchen'} onPress={onRetry} /> : null}
    </EmptyState>
  );
}

function ListStateAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({
        minHeight: TOUCH, justifyContent: 'center', alignItems: 'center', borderRadius: Radius.pill,
        backgroundColor: pressed ? Colors.actionPressed : Colors.action, paddingHorizontal: Inset.buttonH, paddingVertical: Inset.buttonV,
      })}>
      <SupportingText weight="bold" color="#FFFFFF" style={{ textAlign: 'center' }}>{label}</SupportingText>
    </Pressable>
  );
}

export function EmptyState({
  title,
  text,
  icon = { ios: 'tray', android: 'inbox', web: 'inbox' },
  children,
  style,
}: { title: string; text?: string; icon?: IconName; children?: React.ReactNode; style?: ViewStyle }) {
  return (
    <View style={[{ alignItems: 'center', gap: Spacing.three, paddingVertical: Inset.empty }, style]}>
      <IconBadge name={icon} size={64} />
      <ContentTitle style={{ textAlign: 'center' }}>
        {title}
      </ContentTitle>
      {text ? (
        <SupportingText style={{ textAlign: 'center' }}>
          {text}
        </SupportingText>
      ) : null}
      {children}
    </View>
  );
}

// Ganzer Bildschirm bei einem unerwarteten Fehler.
export function ErrorState({ onRetry, detail }: { onRetry: () => void; detail?: string }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background, justifyContent: 'center', padding: Spacing.five }}>
      <EmptyState
        title="Hier ist etwas schiefgelaufen"
        text="Lade die Ansicht erneut."
        icon={{ ios: 'exclamationmark.triangle', android: 'warning', web: 'warning' }}>
        <View style={{ alignSelf: 'stretch', marginTop: Spacing.three }}>
          <PrimaryButton label="Erneut versuchen" onPress={onRetry} />
        </View>
        {detail ? (
          <AppText size={12} color={Colors.textSecondary} selectable style={{ textAlign: 'center', marginTop: Spacing.three }}>
            {`Fehler: ${detail}`}
          </AppText>
        ) : null}
      </EmptyState>
    </SafeAreaView>
  );
}

type HintLayer = { text: string; icon?: IconName; spinner?: boolean; retry?: boolean; warn?: boolean };

// Welche Lage die Daten-Hinweiskarte zeigt; null bei frischen Live-Daten (und beim Nachladen im
// Hintergrund, solange gespeicherte Preise sichtbar sind).
export function dataHintLayer(priceData: PriceDataStatus): HintLayer | null {
  const offlineIcon: IconName = { ios: 'wifi.slash', android: 'wifi_off', web: 'wifi_off' };
  switch (priceData.kind) {
    case 'live':
      return null;
    case 'cached':
      if (priceData.background) return null;
      return {
        text: priceData.loadedAt
          ? `Preise konnten nicht aktualisiert werden. Zuletzt geladen am ${observedDateText(priceData.loadedAt.slice(0, 10))}.`
          : 'Preise konnten nicht aktualisiert werden. Du siehst zuletzt gespeicherte Preise.',
        icon: offlineIcon,
        retry: true,
      };
    case 'offline':
      return { text: 'Preise konnten nicht geladen werden. Du siehst Beispielpreise (Demo).', icon: offlineIcon, retry: true, warn: true };
    case 'demo':
      return priceData.reloading && !priceData.loadedAt
        ? { text: 'Preise werden geladen …', spinner: true }
        : { text: 'Demo-Daten: Beispielpreise, keine Marktpreise.', icon: { ios: 'info.circle', android: 'info', web: 'info' } };
  }
}

// Die eine Daten-Hinweiskarte für alle Seiten: Preise laden, ohne Verbindung (mit Stand vom Datum oder
// nur Beispielpreisen) oder Demo-Daten. Bei frischen Live-Daten zeigt sie nichts.
export function OfflineBanner({ style, loadingText }: { style?: ViewStyle; loadingText?: string }) {
  const { priceData, reloadPrices } = useAppState();
  const { fontScale, width } = useWindowDimensions();
  const stacked = width < 360 || isLargeFont(fontScale);
  const layer = dataHintLayer(priceData);
  if (!layer) {
    return null;
  }
  const busy = layer.spinner || priceData.reloading;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        {
          flexDirection: stacked ? 'column' : 'row',
          alignItems: stacked ? 'stretch' : 'center',
          gap: stacked ? Spacing.one : Spacing.three,
          backgroundColor: layer.warn ? Colors.warningSoft : Colors.card,
          borderRadius: Radius.medium,
          paddingHorizontal: Inset.row,
          paddingVertical: Spacing.two,
          borderWidth: 1,
          borderColor: layer.warn ? Colors.warningBorder : Colors.border,
        },
        style,
      ]}>
      <View style={{ flex: stacked ? undefined : 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
        {layer.spinner ? (
          <ActivityIndicator color={Colors.primary} />
        ) : layer.icon ? (
          <Icon name={layer.icon} size={18} color={layer.warn ? Colors.warning : Colors.textSecondary} />
        ) : null}
        <SupportingText color={Colors.text} style={{ flex: 1 }}>
          {layer.spinner ? loadingText ?? layer.text : layer.text}
        </SupportingText>
      </View>
      {layer.retry ? (
        busy ? (
          <ActivityIndicator color={Colors.primary} />
        ) : (
          <Pressable onPress={reloadPrices} accessibilityRole="button"
            style={({ pressed }) => ({
              minHeight: TOUCH, paddingHorizontal: Spacing.one, justifyContent: 'center',
              alignSelf: stacked ? 'flex-start' : undefined, opacity: pressed ? 0.7 : 1,
            })}>
            <SupportingText weight="bold" color={Colors.primary}>
              Erneut laden
            </SupportingText>
          </Pressable>
        )
      ) : null}
    </View>
  );
}

// Neuer Name der Daten-Hinweiskarte; OfflineBanner bleibt für bestehende Seiten.
export const DataHint = OfflineBanner;
