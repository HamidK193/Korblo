// Korblo, Look „Markt“ (docs/BRANDING.md): Tomate für Aktionen und Preise, Aubergine für Text,
// Butter und Creme für Flächen, Minze mit Grün für Ersparnisse.
export const Colors = {
  primary: '#C2341D',
  primaryDark: '#9A2814',
  primarySoft: '#FFF0CC',
  // Angebotspreise und Rabatt-Badges
  deal: '#C2341D',
  // Roter Text auf hellem Grund (Preise), Ring der Wortmarke
  priceText: '#B32E18',
  ring: '#D23A22',
  butter: '#FFE7A3',
  butterSoft: '#FFF0CC',
  green: '#1F6B4A',
  greenSoft: '#E3F6EC',
  greenText: '#1F6B4A',
  // Text auf Minze in größeren Hinweiskarten
  greenDark: '#1F4D36',
  background: '#FFF8EE',
  card: '#FFFFFF',
  tile: '#FFF4DC',
  text: '#2D1B3D',
  textSecondary: '#5E4A52',
  border: '#EEDFCB',
  divider: '#F3E6D4',
  // Leerer Abhaken-Kreis
  checkRing: '#C9B8A2',
  // Unterkante weißer Felder auf Creme
  fieldShadow: '#F0DFC4',
  danger: '#C2362B',
  warning: '#B7791F',
  // Brauner Hinweistext (fehlender Preis, alte Beobachtung)
  warningText: '#8A4B12',
} as const;

// Pastellflächen der Kategorie-Kreise, der Reihe nach vergeben.
export const CategoryTints = ['#E3F6EC', '#FFF0CC', '#F6D2C4', '#E3DAF0', '#FFFFFF'] as const;

// iOS-Systemschrift (SF Pro) für Fließtext.
export const FontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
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

// Mindestgröße einer Tippfläche (Apple HIG).
export const TOUCH = 44;

// Seitenrand der Screens im Konzept „Markt“ (390 pt breit, 20 pt Rand).
export const PAGE = 20;
