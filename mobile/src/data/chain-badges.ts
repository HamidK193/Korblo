import type { StoreId } from '@/data/stores';

// Ersatz für Markt-Logos, solange die Datenbank keins liefert (lib/chain-logos.ts) oder ohne Netz:
// Kürzel in Kettenfarbe. Die Farben stammen aus den früher mitgelieferten Logo-Kacheln (Hintergrund
// und Schrift des Logos). Wo die Schrift auf dem Hintergrund unter 4,5:1 Kontrast lag, ist sie
// angepasst (EDEKA weiß statt Gelb, Netto und NORMA dunkleres Rot).
// short: höchstens 2 Zeichen (22 dp), label: höchstens 6 Zeichen (44 dp).
export type ChainBadge = { short: string; label: string; bg: string; fg: string };

export const CHAIN_BADGES: Record<StoreId, ChainBadge> = {
  lidl: { short: 'Li', label: 'Lidl', bg: '#0050AA', fg: '#FFF000' },
  aldi: { short: 'AS', label: 'ALDI S', bg: '#00005F', fg: '#FFFFFF' },
  aldi_nord: { short: 'AN', label: 'ALDI N', bg: '#FFFFFF', fg: '#202878' },
  rewe: { short: 'Re', label: 'REWE', bg: '#CC071E', fg: '#FFFFFF' },
  edeka: { short: 'E', label: 'EDEKA', bg: '#027ABF', fg: '#FFFFFF' },
  kaufland: { short: 'K', label: 'Kaufl.', bg: '#FFFFFF', fg: '#E00810' },
  penny: { short: 'P', label: 'PENNY', bg: '#CD1414', fg: '#FFFFFF' },
  netto: { short: 'N', label: 'Netto', bg: '#FFE000', fg: '#B0000F' },
  norma: { short: 'No', label: 'NORMA', bg: '#FFCC33', fg: '#A00010' },
  combi: { short: 'Co', label: 'combi', bg: '#E30613', fg: '#FFFFFF' },
};
