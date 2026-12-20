import { router, type Href } from 'expo-router';
import { Alert, Pressable, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { Group, Row } from '@/components/settings';
import { AppText, ContentTitle, Icon, Segmented, SupportingText, type IconName } from '@/components/ui';
import { APP_VERSION } from '@/constants/app';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { useAndroidInsets } from '@/lib/android-insets';
import { THEME_OPTIONS, useThemePreference } from '@/lib/color-scheme';
import { plusCardText } from '@/lib/plus';
import { usesDemoPrices } from '@/lib/price-status';
import { formatEuro } from '@/lib/pricing';
import { recommendKorblo } from '@/lib/recommend';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';
import { usePlus } from '@/state/plus-state';
import { useAlertsInbox } from '@/state/price-alerts-state';

type Entry = { icon: IconName; tint: string; label: string; href?: Href; onPress?: () => void; detail?: string; badge?: string; danger?: boolean };

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

// Scroll-Position über das Neu-Einhängen hinweg: Der Wechsel Hell/Dunkel baut die App neu auf, danach
// steht man wieder bei „Darstellung“ statt oben.
let savedScrollY = 0;
function rememberScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
  savedScrollY = event.nativeEvent.contentOffset.y;
}

function confirm(title: string, text: string, action: string, onConfirm: () => void) {
  Alert.alert(title, text, [
    { text: 'Abbrechen', style: 'cancel' },
    { text: action, style: 'destructive', onPress: onConfirm },
  ]);
}

// Eine Zeile: Kreis mit Initiale, „Konto“, Stand und rechts „Anmelden“.
function AccountCard({ email, saving }: { email?: string; saving?: string }) {
  const initial = email?.trim().charAt(0).toUpperCase();
  return (
    <View style={{ backgroundColor: Colors.card, borderRadius: Radius.large, borderWidth: 1, borderColor: Colors.border, padding: Inset.card, gap: Spacing.three }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          {initial ? (
            <AppText weight="extrabold" size={18} color={Colors.primaryDark}>
              {initial}
            </AppText>
          ) : (
            <Icon name={{ ios: 'person.fill', android: 'person', web: 'person' }} size={22} color={Colors.primaryDark} />
          )}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="extrabold" size={17}>
            Konto
          </AppText>
          <SupportingText>
            {email ? `Angemeldet als ${email}` : 'Du nutzt Korblo ohne Konto.'}
          </SupportingText>
        </View>
        {email ? null : (
          <Pressable
            onPress={() => router.push('/konto')}
            accessibilityRole="button"
            style={({ pressed }) => ({
              minHeight: TOUCH,
              justifyContent: 'center',
              paddingHorizontal: Inset.chipH,
              borderRadius: Radius.pill,
              borderWidth: 1,
              borderColor: Colors.border,
              backgroundColor: pressed ? Colors.tile : Colors.card,
            })}>
            <AppText weight="bold" size={14}>
              Anmelden
            </AppText>
          </Pressable>
        )}
      </View>
      {saving ? (
        <AppText size={13} color={Colors.greenText}>
          {saving}
        </AppText>
      ) : null}
    </View>
  );
}

// Kompakte Plus-Karte: Plakette, Name, ein Satz, Chevron.
function PlusCard({ text }: { text: string }) {
  return (
    <Pressable
      onPress={() => router.push('/plus')}
      accessibilityRole="button"
      accessibilityLabel={`Korblo Plus, ${text}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.three,
        padding: Inset.card,
        borderRadius: Radius.large,
        borderWidth: 1,
        borderColor: Colors.border,
        backgroundColor: pressed ? Colors.tile : Colors.card,
      })}>
      <View style={{ backgroundColor: Colors.action, borderRadius: Radius.pill, paddingHorizontal: Inset.pillH, paddingVertical: Inset.pillV }}>
        <AppText weight="extrabold" size={11} color="#FFFFFF">
          PLUS
        </AppText>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText weight="extrabold" size={16}>
          Korblo Plus
        </AppText>
        <AppText size={13} color={Colors.textSecondary}>
          {text}
        </AppText>
      </View>
      <Icon name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} color={Colors.chevron} size={13} />
    </Pressable>
  );
}

function EntryGroup({ title, rows, children }: { title: string; rows: Entry[]; children?: React.ReactNode }) {
  return (
    <Group title={title}>
      {children}
      {rows.map((row, index) => (
        <Row
          key={row.label}
          icon={row.icon}
          tint={row.tint}
          label={row.label}
          detail={row.detail}
          badge={row.badge}
          danger={row.danger}
          onPress={row.onPress ?? (row.href ? () => router.push(row.href as Href) : undefined)}
          last={index === rows.length - 1}
        />
      ))}
    </Group>
  );
}

// Profil als ruhige Einstellungsseite: Konto, Plus, dann die Gruppen Einkauf, App, Hilfe und
// (angemeldet) Konto. Jedes Thema hat genau einen Ort (docs/APP_ABGLEICH.md, „Profil“).
export default function ProfileScreen() {
  const { location, storesFromOsm, activeStoreIds, stores, trips, restartOnboarding, priceData } = useAppState();
  const { unreadCount } = useAlertsInbox();
  const { households, session, signOut, deleteAccount } = useFamily();
  const plus = usePlus();
  const { preference, setPreference } = useThemePreference();
  const top = useAndroidInsets().top;

  const now = new Date();
  const month = now.toISOString().slice(0, 7);
  const monthSaving = trips.filter((trip) => trip.finishedAt.startsWith(month)).reduce((sum, trip) => sum + trip.estimatedSaving, 0);
  const saving = Math.round(monthSaving * 100) > 0 ? `Im ${MONTHS[now.getMonth()]} ca. ${formatEuro(monthSaving)} gespart (geschätzt)` : undefined;

  const place = storesFromOsm ? location.plz || location.city : '';
  const activeCount = stores.filter((store) => activeStoreIds.includes(store.id)).length;
  const marketsDetail = stores.length === 0 ? undefined : activeCount >= stores.length ? 'Alle' : `${activeCount} von ${stores.length}`;
  const demo = usesDemoPrices(priceData);

  const shopping: Entry[] = [
    { icon: { ios: 'basket', android: 'shopping_basket', web: 'shopping_basket' }, tint: Colors.tintOrange, label: 'Körbe verwalten', href: '/listen' },
    { icon: { ios: 'location.fill', android: 'location_on', web: 'location_on' }, tint: Colors.tintOrange, label: 'Standort', href: '/einstellungen/standort', detail: place ? `${place} · ${location.radiusKm} km` : 'Ganz Deutschland' },
    { icon: { ios: 'storefront.fill', android: 'storefront', web: 'storefront' }, tint: Colors.tintGreen, label: 'Meine Märkte', href: '/einstellungen/maerkte', detail: marketsDetail },
    { icon: { ios: 'bell.fill', android: 'notifications', web: 'notifications' }, tint: Colors.tintRed, label: 'Mitteilungen', href: '/benachrichtigungen', badge: unreadCount > 0 ? String(unreadCount) : undefined },
    { icon: { ios: 'person.3.fill', android: 'groups', web: 'groups' }, tint: Colors.tintBlue, label: 'Familie & Gruppen', href: '/familie', detail: households.length ? String(households.length) : undefined },
    { icon: { ios: 'doc.text.viewfinder', android: 'receipt_long', web: 'receipt_long' }, tint: Colors.tintViolet, label: 'Kassenbon scannen', href: '/kassenbon' },
  ];
  const app: Entry[] = [
    { icon: { ios: 'chart.bar.doc.horizontal.fill', android: 'insights', web: 'insights' }, tint: Colors.tintGreen, label: 'Datenquellen', href: '/einstellungen/datenquellen', detail: demo ? 'Demo' : undefined },
    { icon: { ios: 'doc.text.fill', android: 'description', web: 'description' }, tint: Colors.tintGray, label: 'Rechtliches', href: '/einstellungen/rechtliches' },
  ];
  const help: Entry[] = [
    { icon: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }, tint: Colors.tintRed, label: 'Einführung ansehen', href: '/einfuehrung' },
    { icon: { ios: 'questionmark.circle.fill', android: 'help', web: 'help' }, tint: Colors.tintTeal, label: 'Hilfe & Feedback', href: '/einstellungen/hilfe' },
    { icon: { ios: 'square.and.arrow.up', android: 'share', web: 'share' }, tint: Colors.tintGreen, label: 'Korblo weiterempfehlen', onPress: recommendKorblo },
    {
      icon: { ios: 'arrow.counterclockwise', android: 'restart_alt', web: 'restart_alt' },
      tint: Colors.tintGray,
      label: 'Einrichtung erneut starten',
      onPress: () => confirm('Einrichtung erneut starten?', 'Standort, Märkte und Körbe bleiben erhalten.', 'Starten', restartOnboarding),
    },
  ];
  const account: Entry[] = [
    {
      icon: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
      tint: Colors.tintGray,
      label: 'Abmelden',
      onPress: () => void signOut().catch(() => Alert.alert('Abmelden hat nicht geklappt.', 'Prüfe deine Internetverbindung.')),
    },
    {
      icon: { ios: 'trash.fill', android: 'delete', web: 'delete' },
      tint: Colors.danger,
      label: 'Konto löschen',
      danger: true,
      onPress: () =>
        confirm(
          'Konto löschen?',
          'Du verlässt alle Gruppen, und dein Konto wird mit seinen Körben endgültig gelöscht. Eine Kopie deiner Körbe bleibt auf diesem Gerät.',
          'Löschen',
          () => void deleteAccount().catch(() => Alert.alert('Das Konto konnte nicht gelöscht werden.', 'Prüfe deine Internetverbindung.')),
        ),
    },
  ];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentOffset={{ x: 0, y: savedScrollY }}
      onScroll={rememberScroll}
      scrollEventThrottle={64}
      style={{ backgroundColor: Colors.background }}
      contentContainerStyle={{ padding: Spacing.four, paddingTop: Spacing.four + top, gap: Spacing.five, paddingBottom: Spacing.six }}>
      {/* Titel wie auf den anderen Tabs (Suche, Angebote, Korb): Fredoka 28. */}
      <ContentTitle kind="screenTitle">
        Profil
      </ContentTitle>

      <View style={{ gap: Spacing.three }}>
        <AccountCard email={session?.user.email ?? undefined} saving={saving} />
        <PlusCard text={plusCardText(plus, Boolean(session))} />
      </View>

      <EntryGroup title="Einkauf" rows={shopping} />

      <EntryGroup title="App" rows={app}>
        <Row icon={{ ios: 'circle.lefthalf.filled', android: 'contrast', web: 'contrast' }} tint={Colors.tintViolet} label="Darstellung">
          <Segmented label="Darstellung" options={THEME_OPTIONS} value={preference} onChange={setPreference} />
        </Row>
      </EntryGroup>

      <EntryGroup title="Hilfe" rows={help} />

      {session ? <EntryGroup title="Konto" rows={account} /> : null}

      <View style={{ alignItems: 'center', gap: 4 }}>
        <AppText size={12} color={Colors.textSecondary}>
          Korblo {APP_VERSION}
          {demo ? ' · Demo-Daten' : ''}
        </AppText>
        <SupportingText style={{ textAlign: 'center' }}>
          Preise sind Beobachtungen, keine garantierten Marktpreise.
        </SupportingText>
      </View>
    </ScrollView>
  );
}
