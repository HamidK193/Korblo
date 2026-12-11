import { router, type Href } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Group, Row } from '@/components/settings';
import { AppText, Icon, IconBadge, Segmented, type IconName } from '@/components/ui';
import { APP_VERSION } from '@/constants/app';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { useAndroidInsets } from '@/lib/android-insets';
import { THEME_OPTIONS, useThemePreference } from '@/lib/color-scheme';
import { priceStatusDetail, priceStatusFooter } from '@/lib/price-status';
import { formatEuro } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';
import { usePlus } from '@/state/plus-state';
import { useAlertsInbox, usePriceAlerts } from '@/state/price-alerts-state';

type Entry = { icon: IconName; tint: string; label: string; href?: Href; detail?: string; badge?: string };

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: Colors.tile, borderRadius: Radius.medium, paddingVertical: Inset.row, paddingHorizontal: Inset.compact, gap: 2 }}>
      <AppText weight="extrabold" size={20} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {value}
      </AppText>
      {/* Einzelne Wörter nie mitten im Wort umbrechen („Preisalar-me“), lieber etwas kleiner. */}
      <AppText size={12} color={Colors.textSecondary} numberOfLines={label.includes(' ') ? 3 : 1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {label}
      </AppText>
    </View>
  );
}

// Hell, Dunkel oder wie das Gerät. Beim Wechsel baut sich die App kurz neu auf.
function AppearanceGroup() {
  const { preference, setPreference } = useThemePreference();
  return (
    <Group title="Darstellung" footer="„Automatisch“ folgt der Einstellung deines Geräts.">
      <View style={{ padding: Inset.compact }}>
        <Segmented label="Darstellung" options={THEME_OPTIONS} value={preference} onChange={setPreference} />
      </View>
    </Group>
  );
}

const PLUS_BENEFITS = ['Werbefrei', 'Unbegrenzte Preisalarme', 'Familie bis 6 Personen', '12 Monate Preisverlauf'];

export default function ProfileScreen() {
  const { favorites, location, activeStoreIds, alarms, stores, trips, lists, restartOnboarding, priceData } = useAppState();
  const priceAlerts = usePriceAlerts();
  const { unreadCount } = useAlertsInbox();
  const { households, session } = useFamily();
  const plus = usePlus();
  const top = useAndroidInsets().top;
  const month = new Date().toISOString().slice(0, 7);
  const monthSaving = trips.filter((trip) => trip.finishedAt.startsWith(month)).reduce((sum, trip) => sum + trip.estimatedSaving, 0);

  const sections: { title: string; rows: Entry[] }[] = [
    {
      title: 'Einkaufen',
      rows: [
        { icon: { ios: 'location.fill', android: 'location_on', web: 'location_on' }, tint: Colors.tintOrange, label: 'Standort & Radius', href: '/einstellungen/standort', detail: [location.plz || location.city, `${location.radiusKm} km`].filter(Boolean).join(' · ') },
        { icon: { ios: 'storefront.fill', android: 'storefront', web: 'storefront' }, tint: Colors.tintGreen, label: 'Meine Märkte', href: '/einstellungen/maerkte', detail: `${activeStoreIds.length} aktiv` },
        { icon: { ios: 'list.bullet', android: 'list', web: 'list' }, tint: Colors.tintRed, label: 'Meine Listen', href: '/listen', detail: String(lists.length) },
        { icon: { ios: 'person.3.fill', android: 'groups', web: 'groups' }, tint: Colors.tintBlue, label: 'Familie & Gruppen', href: '/familie', detail: households.length ? String(households.length) : undefined },
        // Preisalarme im Konto; die Zahl neuer Treffer steht als Markierung daran.
        ...(priceAlerts.signedIn ? [{
          icon: { ios: 'bell.badge.fill', android: 'notifications_active', web: 'notifications_active' },
          tint: Colors.tintRed,
          label: 'Preisalarme',
          href: '/alarme',
          detail: priceAlerts.alerts.length ? String(priceAlerts.alerts.length) : undefined,
          badge: priceAlerts.unreadCount > 0 ? String(priceAlerts.unreadCount) : undefined,
        } satisfies Entry] : []),
      ],
    },
    {
      title: 'App',
      rows: [
        { icon: { ios: 'tray.fill', android: 'inbox', web: 'inbox' }, tint: Colors.tintOrange, label: 'Mitteilungen', href: '/benachrichtigungen', badge: unreadCount > 0 ? String(unreadCount) : undefined },
        { icon: { ios: 'bell.fill', android: 'notifications', web: 'notifications' }, tint: Colors.tintRed, label: 'Mitteilungen einstellen', href: '/einstellungen/mitteilungen' },
        { icon: { ios: 'hand.raised.fill', android: 'privacy_tip', web: 'privacy_tip' }, tint: Colors.tintViolet, label: 'Datenschutz & Werbung', href: '/einstellungen/datenschutz' },
      ],
    },
    {
      title: 'Über Korblo',
      rows: [
        { icon: { ios: 'chart.bar.doc.horizontal.fill', android: 'insights', web: 'insights' }, tint: Colors.tintGreen, label: 'Datenquellen', href: '/einstellungen/datenquellen', detail: priceStatusDetail(priceData) },
        { icon: { ios: 'questionmark.circle.fill', android: 'help', web: 'help' }, tint: Colors.tintTeal, label: 'Hilfe & Feedback', href: '/einstellungen/hilfe' },
        { icon: { ios: 'doc.text.fill', android: 'description', web: 'description' }, tint: Colors.tintGray, label: 'Rechtliches', href: '/einstellungen/rechtliches' },
      ],
    },
  ];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: Colors.background }}
      contentContainerStyle={{ padding: Spacing.four, paddingTop: Spacing.four + top, gap: Spacing.five, paddingBottom: Spacing.six }}>
      <AppText weight="extrabold" size={30}>
        Profil
      </AppText>

      {/* Kopfkarte */}
      <View style={{ backgroundColor: Colors.card, borderRadius: Radius.large, borderWidth: 1, borderColor: Colors.border, padding: Inset.card, gap: Spacing.four }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.four }}>
          <IconBadge name={{ ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' }} size={52} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText weight="extrabold" size={20}>
              Konto
            </AppText>
            <AppText size={13} color={Colors.textSecondary}>
              {session ? `Angemeldet als ${session.user.email}` : 'Du nutzt Korblo ohne Konto.'}
            </AppText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: Spacing.two }}>
          <Stat value={String(favorites.length)} label="Favoriten" />
          {/* Angemeldet: Alarme im Konto; abgemeldet: Alarme auf diesem Gerät. */}
          <Stat value={String(priceAlerts.signedIn ? priceAlerts.alerts.length : alarms.length)} label="Preisalarme" />
          <Stat value={`ca. ${formatEuro(monthSaving)}`} label="gespart im Monat (geschätzt)" />
        </View>
        <View style={{ gap: Spacing.two }}>
          <Pressable
            onPress={() => router.push('/konto')}
            accessibilityRole="button"
            style={({ pressed }) => ({
              minHeight: TOUCH,
              justifyContent: 'center',
              borderRadius: Radius.medium,
              borderWidth: 1,
              borderColor: Colors.border,
              paddingVertical: Inset.compact,
              alignItems: 'center',
              backgroundColor: pressed ? Colors.tile : Colors.card,
            })}>
            <AppText weight="bold" size={14}>
              {session ? 'Konto verwalten' : 'Anmelden (optional)'}
            </AppText>
          </Pressable>
          <AppText size={12} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
            Für dieselben Listen in der App und auf korblo.de und zum Teilen mit Familie oder Freunden.
          </AppText>
        </View>
      </View>

      {/* Plus */}
      <Pressable onPress={() => router.push('/plus')} accessibilityRole="button"
        accessibilityLabel={`Korblo Plus, ${plus.active ? 'aktiv' : 'bald verfügbar'}: ${PLUS_BENEFITS.join(', ')}`}
        accessibilityHint={plus.active ? 'Plus ansehen' : 'Mehr über Plus erfahren'}
        style={({ pressed }) => ({ backgroundColor: pressed ? Colors.actionPressed : Colors.action, borderRadius: Radius.large, padding: Inset.banner, gap: Spacing.three })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ backgroundColor: '#FFFFFF33', borderRadius: Radius.pill, paddingHorizontal: Inset.pillH, paddingVertical: Inset.pillV }}>
            <AppText weight="bold" size={11} color="#FFFFFF">
              {plus.active ? 'KORBLO PLUS · AKTIV' : 'KORBLO PLUS · BALD'}
            </AppText>
          </View>
          <Icon name={{ ios: 'crown.fill', android: 'workspace_premium', web: 'workspace_premium' }} color="#FFE1E2" size={26} />
        </View>
        <AppText weight="extrabold" size={22} color="#FFFFFF">
          {plus.active ? 'Plus ist aktiv' : 'Mehr sparen mit Plus'}
        </AppText>
        <View style={{ gap: Spacing.two }}>
          {PLUS_BENEFITS.map((benefit) => (
            <View key={benefit} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
              <Icon name={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }} color="#FFFFFF" size={18} />
              <AppText weight="semibold" size={14} color="#FFFFFF">
                {benefit}
              </AppText>
            </View>
          ))}
        </View>
        <View style={{ backgroundColor: '#FFFFFF', borderRadius: Radius.medium, paddingVertical: Inset.buttonV, alignItems: 'center', marginTop: Spacing.one }}>
          <AppText weight="bold" size={15} color={Colors.action}>
            {plus.active ? 'Ansehen' : 'Mehr erfahren'}
          </AppText>
        </View>
      </Pressable>

      {/* Einstellungen */}
      {sections.map((section) => (
        <Fragment key={section.title}>
        <Group title={section.title}>
          {section.rows.map((row, index) => (
            <Row
              key={row.label}
              icon={row.icon}
              tint={row.tint}
              label={row.label}
              detail={row.detail}
              badge={row.badge}
              onPress={row.href ? () => router.push(row.href as Href) : undefined}
              last={index === section.rows.length - 1}
            />
          ))}
        </Group>
        {section.title === 'App' ? <AppearanceGroup /> : null}
        </Fragment>
      ))}

      <Pressable onPress={() => router.push('/einfuehrung')} accessibilityRole="button" style={{ alignItems: 'center', minHeight: TOUCH, justifyContent: 'center' }}>
        <AppText weight="bold" size={14} color={Colors.primary}>
          Kurze Einführung ansehen
        </AppText>
      </Pressable>
      <Pressable onPress={restartOnboarding} accessibilityRole="button" style={{ alignItems: 'center', minHeight: TOUCH, justifyContent: 'center' }}>
        <AppText weight="bold" size={14} color={Colors.textSecondary}>
          Einrichtung erneut starten
        </AppText>
      </Pressable>

      <View style={{ alignItems: 'center', gap: 4 }}>
        <AppText size={12} color={Colors.textSecondary}>
          Korblo {APP_VERSION} · {stores.length} Märkte · {priceStatusFooter(priceData)}
        </AppText>
        <AppText size={12} color={Colors.textSecondary}>
          Die Preis-Rangliste ist nicht käuflich.
        </AppText>
      </View>
    </ScrollView>
  );
}
