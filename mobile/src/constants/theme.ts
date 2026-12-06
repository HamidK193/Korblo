// Korblo: Tomate für Marke, Aktionen und Angebote, Aubergine für Text,
// Butter und Creme für Flächen. Grün kennzeichnet Ersparnisse (docs/BRANDING.md).
export const Colors = {
  primary: '#C2341D',
  primaryDark: '#9A2814',
  primarySoft: '#FFF0CC',
  // Angebotspreise und Rabatt-Badges
  deal: '#C2341D',
  green: '#1F6B4A',
  greenSoft: '#E3F6EC',
  greenText: '#13A05A',
  background: '#FFF8EE',
  card: '#FFFFFF',
  tile: '#FFF4DC',
  text: '#2D1B3D',
  textSecondary: '#5E4A52',
  border: '#EEDFCB',
  danger: '#C2362B',
  warning: '#B7791F',
} as const;

// iOS-Systemschrift (SF Pro); Gewichte statt eigener Schriftdateien.
export const FontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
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

// Eckenradius aller eckigen Elemente; Kreise bleiben rund.
export const Radius = {
  small: 5,
  medium: 5,
  large: 5,
  pill: 5,
} as const;
