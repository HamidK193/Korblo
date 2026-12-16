import { Pressable, View } from 'react-native';

import { Page } from '@/components/settings';
import { AppText, Icon, Pill, type IconName } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, type ColorName } from '@/constants/theme';
import { LOGO_SOURCE_TEXT } from '@/data/legal';
import { priceStatusNote } from '@/lib/price-status';
import { useAppState } from '@/state/app-state';
import { openLink } from '@/lib/open-link';

type Source = { name: string; provides: string; license?: string; icon: IconName; tint: ColorName; url?: string };

// Nur Quellen, die die Android-App wirklich nutzt (wie ios/…/DataSourcesScreen.swift und die Website).
const SOURCES: Source[] = [
  {
    name: 'Open Prices',
    provides: 'Preise mit Foto oder Beleg aus der Open-Food-Facts-Gemeinschaft.',
    license: 'ODbL',
    icon: { ios: 'tag.fill', android: 'sell', web: 'sell' },
    tint: 'tintBlue',
    url: 'https://prices.openfoodfacts.org',
  },
  {
    name: 'Prospekt-Angebote',
    provides: 'Angebote aus Händlerprospekten, erfasst über das Angebotsportal kaufDA. Wir zeigen sie als beobachtete Angebote mit Datum. Sie gelten oft nur für eine Woche oder eine Region; ist das Enddatum bekannt, verschwinden sie danach.',
    icon: { ios: 'newspaper.fill', android: 'newspaper', web: 'newspaper' },
    tint: 'tintOrange',
  },
  {
    name: 'Meldungen aus der App',
    provides: 'Preise, Kassenbons und Korrekturen, die Nutzer melden. Sie zählen erst nach einer Prüfung.',
    icon: { ios: 'person.2.fill', android: 'group', web: 'group' },
    tint: 'tintViolet',
  },
  {
    name: 'Open Food Facts',
    provides: 'Namen, Marken, Packungsgrößen, Zutaten, Nährwerte und Nutri-Score sowie Produktfotos (Urheber: Open Food Facts contributors, Foto der Produktseite des jeweiligen Artikels).',
    license: 'Daten: ODbL · Fotos: CC BY-SA 3.0',
    icon: { ios: 'barcode', android: 'barcode', web: 'barcode' },
    tint: 'tintGreen',
    url: 'https://world.openfoodfacts.org',
  },
  {
    name: 'Open Beauty Facts',
    provides: 'Produktdaten und Produktfotos für Drogerieartikel (Urheber: Open Beauty Facts contributors, Foto der Produktseite des jeweiligen Artikels).',
    license: 'Daten: ODbL · Fotos: CC BY-SA 3.0',
    icon: { ios: 'drop.fill', android: 'spa', web: 'spa' },
    tint: 'tintViolet',
    url: 'https://world.openbeautyfacts.org',
  },
  {
    name: 'Open Pet Food Facts',
    provides: 'Produktdaten und Produktfotos für Tierfutter (Urheber: Open Pet Food Facts contributors, Foto der Produktseite des jeweiligen Artikels).',
    license: 'Daten: ODbL · Fotos: CC BY-SA 3.0',
    icon: { ios: 'pawprint.fill', android: 'pets', web: 'pets' },
    tint: 'tintOrange',
    url: 'https://world.openpetfoodfacts.org',
  },
  {
    name: 'Open Products Facts',
    provides: 'Produktdaten und Produktfotos für weitere Artikel ohne Lebensmittel (Urheber: Open Products Facts contributors, Foto der Produktseite des jeweiligen Artikels).',
    license: 'Daten: ODbL · Fotos: CC BY-SA 3.0',
    icon: { ios: 'shippingbox.fill', android: 'inventory_2', web: 'inventory_2' },
    tint: 'tintBlue',
    url: 'https://world.openproductsfacts.org',
  },
  {
    name: 'OpenStreetMap',
    provides: 'Standorte und Öffnungszeiten der Märkte, © OpenStreetMap-Mitwirkende. Mit Standort zählen nur Preise von Ketten mit einer Filiale im gewählten Umkreis; Preise gelten je Kette, nicht je Filiale. Die Karte zeigt OpenStreetMap-Daten mit Kartenkacheln von OpenFreeMap (© OpenMapTiles).',
    license: 'ODbL · Karte: OpenFreeMap © OpenMapTiles',
    icon: { ios: 'map.fill', android: 'map', web: 'map' },
    tint: 'tintTeal',
    url: 'https://www.openstreetmap.org/copyright',
  },
  {
    name: 'KI-Produktbilder',
    provides: 'Manche Artikelbilder erzeugt ein offenes Bildmodell (FLUX.2 klein) aus dem Foto des Artikels aus Open Food Facts, Open Beauty Facts, Open Pet Food Facts oder Open Products Facts; sie stehen wie die Vorlage unter CC BY-SA 3.0. Kleine Schrift auf diesen Bildern kann vom Original abweichen. Die Bilder der Basics (z. B. „Butter · 250 g“) erzeugt dasselbe Modell oder ein zweites offenes Bildmodell (Z-Image-Turbo) ohne Vorlage als typische Ware ohne Marke; sie zeigen keinen bestimmten Artikel.',
    license: 'CC BY-SA 3.0, wie das Vorlage-Foto',
    icon: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
    tint: 'tintRed',
    url: 'https://creativecommons.org/licenses/by-sa/3.0/deed.de',
  },
  {
    name: 'Händlerlogos',
    provides: `${LOGO_SOURCE_TEXT} Die Logos kennzeichnen nur den Markt und bedeuten keine Partnerschaft oder Empfehlung.`,
    icon: { ios: 'cart.fill', android: 'storefront', web: 'storefront' },
    tint: 'tintOrange',
  },
  {
    name: 'Schrift Fredoka',
    provides: 'Für Überschriften und Preise, © The Fredoka Project Authors, mit der App ausgeliefert.',
    license: 'SIL Open Font License 1.1',
    icon: { ios: 'textformat', android: 'text_fields', web: 'text_fields' },
    tint: 'tintGreen',
    url: 'https://openfontlicense.org',
  },
];

export default function SourcesScreen() {
  const { priceData } = useAppState();
  return (
    <Page>
      <View style={{ backgroundColor: Colors.greenSoft, borderRadius: Radius.large, padding: Inset.card, gap: Spacing.two }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          <Icon name={{ ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' }} size={20} color={Colors.green} />
          <AppText weight="extrabold" size={16} color={Colors.green} style={{ flexShrink: 1 }}>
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
            onPress={() => source.url && openLink(source.url)}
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
