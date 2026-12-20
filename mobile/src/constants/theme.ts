import { Platform } from 'react-native';

// Korblo, Look „Markt“ (docs/BRANDING.md): Tomate für Aktionen und Preise, Aubergine für Text,
// Butter und Creme für Flächen, Minze mit Grün für Ersparnisse.
export const LightColors = {
  // Akzent für Text, Links, Symbole, Auswahl-Rahmen und Tab-Farbe (auf hellem Grund ≥ 5,6:1).
  primary: '#B32E18',
  // Dunkelroter Text auf primarySoft
  primaryDark: '#9A2814',
  primarySoft: '#FFF0CC',
  // Gefüllte Aktionsknöpfe mit weißer Schrift (5,5:1), gedrückt etwas dunkler.
  action: '#C2341D',
  actionPressed: '#9A2814',
  offerSurface: '#C2341D1F',
  // Angebotspreis auf Produktkacheln: Aktion-Rot (5,5:1 auf Weiß).
  offerPrice: '#C2341D',
  // Roter Text auf hellem Grund (Preise), Ring der Wortmarke
  priceText: '#B32E18',
  ring: '#D23A22',
  butter: '#FFE7A3',
  butterSoft: '#FFF0CC',
  green: '#1F6B4A',
  // Grüne Fläche mit weißer Schrift (Haken, Fortschritt, Ersparnis-Karte)
  greenFill: '#1F6B4A',
  greenSoft: '#E3F6EC',
  greenText: '#1F6B4A',
  // Text auf Minze in größeren Hinweiskarten
  greenDark: '#1F4D36',
  // Inhalt warm-weiß; Navigation (Kopf, Tab-Leiste, Startkopf) in Creme, damit sich beides abhebt.
  background: '#FAF7F2',
  chrome: '#FFF1DE',
  chromeLine: '#EEDFCB',
  card: '#FFFFFF',
  tile: '#FFF4DC',
  text: '#2D1B3D',
  textSecondary: '#5E4D6B',
  // Gewählte Chips, Rückgängig-Leiste: dunkle Fläche, helle Schrift (im Dunkelmodus umgekehrt)
  inverse: '#2D1B3D',
  onInverse: '#FFFFFF',
  border: '#ECE4D8',
  divider: '#F3E6D4',
  // Leerer Abhaken-Kreis
  checkRing: '#C9B8A2',
  // Unterkante weißer Felder auf Creme
  fieldShadow: '#F0DFC4',
  danger: '#C2362B',
  dangerSoft: '#FBE4E1',
  warning: '#B7791F',
  // Brauner Hinweistext (fehlender Preis, alte Beobachtung)
  warningText: '#8A4B00',
  warningSoft: '#FFF6E5',
  warningBorder: '#F3D9A6',
  // Ungelesene Benachrichtigung
  unread: '#FFF7F7',
  chevron: '#B5B1AB',
  // Symbolfarben der Einstellungszeilen (Symbol in der Farbe auf 10 % derselben Farbe).
  tintOrange: '#E8692B',
  tintRed: '#D9443B',
  tintGreen: '#1F7A4D',
  tintBlue: '#3B6FD8',
  tintViolet: '#6B5BD2',
  tintTeal: '#0E8AA8',
  tintGray: '#6E6A64',
};

export type ColorName = keyof typeof LightColors;

// Dunkel (docs/BRANDING.md, Palette vom 09.12.2026): Aubergine-Grund, helle Schrift, Akzent #FF8F73.
// Gefüllte Knöpfe bleiben #C2341D mit weißer Schrift (5,5:1; #E0492F hätte nur 4,1:1).
export const DarkColors: Record<ColorName, string> = {
  primary: '#FF8F73',
  primaryDark: '#FFB19C',
  primarySoft: '#3A3020',
  action: '#C2341D',
  actionPressed: '#9A2814',
  offerSurface: '#C2341D1F',
  // Aktion-Rot als Schrift erreicht auf dunklen Karten nur etwa 2,6:1: hier der Akzent wie beim Preis.
  offerPrice: '#FF8F73',
  priceText: '#FF8F73',
  ring: '#E0492F',
  butter: '#4A3C1D',
  butterSoft: '#3A3020',
  green: '#A6E8C8',
  greenFill: '#2E8A60',
  greenSoft: '#1D3A2E',
  greenText: '#A6E8C8',
  greenDark: '#A6E8C8',
  background: '#1A1323',
  chrome: '#241A30',
  chromeLine: '#3F3250',
  card: '#2C2139',
  tile: '#362A44',
  text: '#FFF3E6',
  textSecondary: '#C9B8D6',
  inverse: '#FFF3E6',
  onInverse: '#2D1B3D',
  border: '#3F3250',
  divider: '#382C47',
  checkRing: '#6E5D7C',
  fieldShadow: '#140E1B',
  danger: '#FF8A7A',
  dangerSoft: '#4A231D',
  warning: '#E0A84A',
  warningText: '#FFB86B',
  warningSoft: '#43301C',
  warningBorder: '#6B5228',
  unread: '#3A2230',
  chevron: '#7D6F88',
  // Aufgehellt, damit die Symbole auf den dunklen Karten sichtbar bleiben.
  tintOrange: '#FFB07A',
  tintRed: '#FF8A7A',
  tintGreen: '#A6E8C8',
  tintBlue: '#9DB8F5',
  tintViolet: '#C3B8FF',
  tintTeal: '#8FD8EA',
  tintGray: '#C9B8D6',
};

export type ColorScheme = 'light' | 'dark';

// Aktuelle Farben. Wird beim Umschalten ersetzt; die App baut sich danach neu auf
// (siehe app/_layout.tsx), damit jeder Screen die neuen Werte liest.
export const Colors: Record<ColorName, string> = { ...LightColors };
let currentScheme: ColorScheme = 'light';

export function applyColorScheme(scheme: ColorScheme) {
  if (scheme === currentScheme) return;
  Object.assign(Colors, scheme === 'dark' ? DarkColors : LightColors);
  currentScheme = scheme;
}

export function activeColorScheme() {
  return currentScheme;
}

// iOS-Systemschrift (SF Pro) für Fließtext.
export const FontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
} as const;

// Gemeinsame Schriftrollen für Titel, Hinweise und Zeilenbeschreibungen.
export const Typography = {
  screenTitle: { size: 28, lineHeight: 34 },
  sectionTitle: { size: 21, lineHeight: 27 },
  sheetTitle: { size: 22, lineHeight: 28 },
  supporting: { size: 15, lineHeight: 21 },
} as const;

// Fredoka für Überschriften und Preise (SIL OFL 1.1, mit der App gebündelt, siehe lib/fonts.ts).
export const DisplayFonts = {
  semibold: 'Fredoka_600SemiBold',
  bold: 'Fredoka_700Bold',
} as const;

// Abstaende zwischen Elementen und zum Bildschirmrand.
export const Spacing = {
  one: 4,
  two: 8,
  three: 12,
  four: 16,
  five: 24,
  six: 32,
} as const;

// Innenabstaende nach Elementtyp, damit Karten luftig und Chips kompakt bleiben.
export const Inset = {
  card: 16,
  row: 14,
  compact: 12,
  banner: 20,
  empty: 32,
  chipH: 14,
  chipV: 9,
  pillH: 8,
  pillV: 4,
  buttonH: 24,
  buttonV: 14,
  stepperH: 12,
  stepperV: 8,
  segment: 4,
  segmentItem: 10,
} as const;

// Eckenradien wie im Konzept „Markt“: weiche Karten, runde Pillen und Buttons.
// Werte aus dem Konzept-CSS: Bildfläche 14, Zeilen 18, Hinweiskarten 20, Karten 22,
// Ranglisten-Karte 24, Korb-Karte 26, großes Produktbild 28.
export const Radius = {
  small: 8,
  medium: 14,
  row: 18,
  large: 20,
  card: 22,
  panel: 24,
  xl: 26,
  hero: 28,
  pill: 999,
} as const;

// Mindestgröße einer Tippfläche: 44 pt auf iOS (Apple HIG), 48 dp auf Android (Material, Play-Store-Prüfung).
export const TOUCH = Platform.select({ android: 48, default: 44 });

// Seitenrand der Screens im Konzept „Markt“ (390 pt breit, 20 pt Rand).
export const PAGE = 20;
