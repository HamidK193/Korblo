import { Linking, Pressable, View } from 'react-native';

import { Page } from '@/components/settings';
import { AppText, Icon, Pill, type IconName } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, type ColorName } from '@/constants/theme';
import { priceStatusNote } from '@/lib/price-status';
import { useAppState } from '@/state/app-state';

type Source = { name: string; provides: string; license?: string; icon: IconName; tint: ColorName; url?: string };

const SOURCES: Source[] = [
  {
    name: 'Händler-Prospekte',
    provides: 'Wochenangebote der Supermärkte und Discounter.',
    icon: { ios: 'newspaper.fill', android: 'newspaper', web: 'newspaper' },
    tint: 'tintOrange',
  },
  {
    name: 'Open Prices',
    provides: 'Offene Preisdatenbank mit Preisen, die Nutzer in Märkten erfasst haben.',
    license: 'ODbL',
    icon: { ios: 'tag.fill', android: 'sell', web: 'sell' },
    tint: 'tintBlue',
    url: 'https://prices.openfoodfacts.org',
  },
  {
    name: 'Open Food Facts',
    provides: 'Produktdaten wie Zutaten, Nährwerte und Nutri-Score sowie Produktfotos (Urheber: Open Food Facts contributors, Foto der Produktseite des jeweiligen Artikels).',
    license: 'Daten: ODbL · Fotos: CC BY-SA 3.0',
    icon: { ios: 'barcode', android: 'barcode', web: 'barcode' },
    tint: 'tintGreen',
    url: 'https://world.openfoodfacts.org',
  },
  {
    name: 'KI-Produktbilder',
    provides: 'Studio-Bilder, die ein offenes Bildmodell (FLUX.2 klein) aus dem Open-Food-Facts-Foto eines Artikels erzeugt. Die Bilder werden vor der Veröffentlichung auf Schreibfehler geprüft; kleine Schrift kann vom Original abweichen.',
    license: 'CC BY-SA 3.0, wie das Vorlage-Foto',
    icon: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
    tint: 'tintRed',
  },
  {
    name: 'OpenStreetMap',
    provides: 'Standorte und Öffnungszeiten der Märkte.',
    license: 'ODbL',
    icon: { ios: 'map.fill', android: 'map', web: 'map' },
    tint: 'tintTeal',
    url: 'https://www.openstreetmap.org/copyright',
  },
  {
    name: 'Community-Meldungen',
    provides: 'Hinweise auf falsche oder neue Preise aus der Korblo-Community.',
    license: 'freiwillig',
    icon: { ios: 'person.2.fill', android: 'group', web: 'group' },
    tint: 'tintViolet',
  },
];

export default function SourcesScreen() {
  const { priceData } = useAppState();
  return (
    <Page>
      <View style={{ backgroundColor: Colors.greenSoft, borderRadius: Radius.large, padding: Inset.card, gap: Spacing.two }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          <Icon name={{ ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' }} size={20} color={Colors.green} />
          <AppText weight="extrabold" size={16} color={Colors.green}>
            Die Preis-Rangliste ist nicht käuflich.
          </AppText>
        </View>
        <AppText size={13} color={Colors.green}>
          Der günstigste Preis steht oben. Anzeigen und gesponserte Inhalte sind immer gekennzeichnet und ändern die
          Reihenfolge nie.
        </AppText>
      </View>

      <AppText size={14} color={Colors.textSecondary}>
        Korblo nutzt diese Datenquellen. Am einzelnen Preis steht das Datum der Beobachtung, die Quellen und Lizenzen
        nennen wir hier gesammelt.
      </AppText>

      <View style={{ gap: Spacing.three }}>
        {SOURCES.map((source) => (
          <Pressable
            key={source.name}
            disabled={!source.url}
            accessibilityRole={source.url ? 'link' : undefined}
            onPress={() => source.url && Linking.openURL(source.url)}
            style={({ pressed }) => ({
              borderWidth: 1,
              borderColor: Colors.border,
              borderRadius: Radius.large,
              padding: Inset.card,
              gap: Spacing.two,
              backgroundColor: pressed ? Colors.tile : Colors.card,
            })}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
              <View style={{ width: 36, height: 36, borderRadius: Radius.medium, backgroundColor: `${Colors[source.tint]}1A`, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={source.icon} size={18} color={Colors[source.tint]} />
              </View>
              {/* Lizenz unter dem Titel, damit lange Lizenztexte den Namen nicht auf drei Zeilen drücken. */}
              <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
                <AppText weight="bold" size={16}>
                  {source.name}
                </AppText>
                {source.license ? <Pill tone="gray" label={source.license} /> : null}
              </View>
            </View>
            <AppText size={14} color={Colors.textSecondary}>
              {source.provides}
            </AppText>
          </Pressable>
        ))}
      </View>

      <View style={{ backgroundColor: Colors.primarySoft, borderRadius: Radius.large, padding: Inset.card, gap: 4 }}>
        <AppText weight="bold" size={14} color={Colors.primaryDark}>
          Wichtiger Hinweis zu Preisen
        </AppText>
        <AppText size={13} color={Colors.primaryDark}>
          Preise sind Beobachtungen, keine garantierten Marktpreise. Im Markt kann der Preis abweichen.{' '}
          {priceStatusNote(priceData)}
        </AppText>
      </View>
    </Page>
  );
}
