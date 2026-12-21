import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { pastel, type PastelName } from '@/components/category-icon';
import { AppText, Icon } from '@/components/ui';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';
import { listRoute } from '@/lib/cloud-lists';
import { initials, sharedWithText } from '@/lib/family';
import { dismissShareHint } from '@/lib/share-hint';
import type { ShoppingList } from '@/state/app-state';
import { useFamily } from '@/state/family-state';

// Gemeinsam einkaufen sichtbar machen (docs/UX_V3_EINFACH.md, gleichnamiger Abschnitt): Kreise mit Initialen
// und „Gemeinsam mit …“ für geteilte Körbe, die einmalige Hinweis-Karte „Zusammen einkaufen?“ und der Weg ins
// Blatt „Korb teilen“.

const CIRCLE = 24;
const MAX_CIRCLES = 3;
const TINTS: PastelName[] = ['lavender', 'mint', 'peach', 'butter'];

// Öffnet das Blatt „Korb teilen“; mit `together` beginnt dort gleich „Gemeinsam bearbeiten“.
export function openShareSheet(listId: string, together = false) {
  router.push({ pathname: '/liste-teilen/[id]', params: together ? { id: listId, start: 'gemeinsam' } : { id: listId } });
}

// „Gemeinsam mit Anna“ mit kleinen Initialen-Kreisen, nur bei Körben in einer Gruppe (nicht bei eigenen
// Körben im Konto). `surface`: Grund unter den Kreisen, damit sich überlappende Kreise sauber trennen.
export function SharedWith({ list, surface = Colors.background }: { list: Pick<ShoppingList, 'shared'>; surface?: string }) {
  const { t } = useLanguage();
  const { households, members, session, personalHouseholdId } = useFamily();
  const householdId = list.shared?.householdId;
  if (!householdId || listRoute(list, personalHouseholdId) !== 'group') return null;
  const household = households.find((item) => item.id === householdId);
  const others = members.filter((member) => member.householdId === householdId && member.userId !== session?.user.id);
  const text = sharedWithText(others.map((member) => member.displayName), household, t);
  return (
    <Pressable
      // Führt zur Gruppe (Mitglieder, einladen); ohne bekannte Gruppe ist die Zeile nur Text.
      onPress={household ? () => router.push({ pathname: '/familie/[id]', params: { id: household.id } }) : undefined}
      accessibilityRole={household ? 'button' : 'text'}
      accessibilityLabel={text}
      accessibilityHint={household ? t('groups.open') : undefined}
      hitSlop={(TOUCH - 32) / 2}
      style={({ pressed }) => ({ minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, alignSelf: 'flex-start', opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flexDirection: 'row' }}>
        {others.length ? others.slice(0, MAX_CIRCLES).map((member, index) => (
          <View key={member.userId} style={{
            width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, marginLeft: index ? -6 : 0, borderWidth: 2, borderColor: surface,
            backgroundColor: pastel(TINTS[index % TINTS.length]), alignItems: 'center', justifyContent: 'center',
          }}>
            <AppText weight="extrabold" size={9} maxFontSizeMultiplier={1}>{initials(member.displayName)}</AppText>
          </View>
        )) : (
          <View style={{ width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, backgroundColor: pastel('lavender'), alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={{ ios: 'person.2.fill', android: 'group', web: 'group' }} size={14} />
          </View>
        )}
      </View>
      <AppText size={13} weight="bold" color={Colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>{text}</AppText>
    </Pressable>
  );
}

// Knopf „Teilen“ im Korb-Kopf: Personen-Symbol und Wort, neben „…“.
export function ShareButton({ onPress }: { onPress: () => void }) {
  const { t } = useLanguage();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('basket.share')}
      style={({ pressed }) => ({
        minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 14, paddingRight: 16,
        borderRadius: Radius.pill, backgroundColor: pressed ? Colors.butterSoft : Colors.card,
      })}>
      <Icon name={{ ios: 'person.2.fill', android: 'group', web: 'group' }} size={20} />
      <AppText weight="extrabold" size={15}>{t('basket.shareAction')}</AppText>
    </Pressable>
  );
}

// Einmalige Hinweis-Karte unter der Ergebnis-Karte. „Einkaufen“ bleibt der einzige gefüllte Knopf der Seite,
// darum ist „Jemanden einladen“ ein Umrissknopf.
export function ShareHintCard({ onInvite }: { onInvite: () => void }) {
  return (
    <View style={{ gap: Spacing.three, padding: Spacing.four, borderRadius: Radius.large, backgroundColor: pastel('lavender') }}>
      <View style={{ flexDirection: 'row', gap: Spacing.three }}>
        <Icon name={{ ios: 'person.2.fill', android: 'group', web: 'group' }} size={22} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="extrabold" size={15} accessibilityRole="header">Zusammen einkaufen?</AppText>
          <AppText size={13} color={Colors.textSecondary}>
            Teile den Korb mit jemandem aus deinem Haushalt. Neue Artikel und Haken seht ihr beide sofort.
          </AppText>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two }}>
        <Pressable
          onPress={onInvite}
          accessibilityRole="button"
          style={({ pressed }) => ({
            minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: 18, borderRadius: Radius.pill,
            borderWidth: 2, borderColor: Colors.text, backgroundColor: pressed ? Colors.butterSoft : Colors.card,
          })}>
          <AppText weight="extrabold" size={14}>Jemanden einladen</AppText>
        </Pressable>
        <Pressable
          onPress={dismissShareHint}
          accessibilityRole="button"
          accessibilityHint="Blendet diesen Hinweis dauerhaft aus"
          style={({ pressed }) => ({ minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: Spacing.three, opacity: pressed ? 0.6 : 1 })}>
          <AppText weight="bold" size={14} color={Colors.textSecondary}>Schließen</AppText>
        </Pressable>
      </View>
    </View>
  );
}
