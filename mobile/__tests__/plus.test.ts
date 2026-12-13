import { NO_PLUS, PLUS_CARD, parsePlusStatus, plusCardText, plusUntilText } from '@/lib/plus';

describe('Plus-Status', () => {
  it('wertet die Server-Antwort aus', () => {
    expect(parsePlusStatus({ active: true, source: 'freigabe', until: null })).toEqual({ active: true, source: 'freigabe', until: null });
    expect(parsePlusStatus({ active: false, source: null, until: null }).active).toBe(false);
    expect(parsePlusStatus(null).active).toBe(false);
    expect(parsePlusStatus('kaputt').active).toBe(false);
  });

  it('behandelt abgelaufene Freigaben als kein Plus', () => {
    expect(parsePlusStatus({ active: true, source: 'freigabe', until: '2020-01-01T00:00:00Z' }).active).toBe(false);
    expect(parsePlusStatus({ active: true, source: 'freigabe', until: '2999-01-01T00:00:00Z' }).active).toBe(true);
  });

  it('zeigt den letzten gültigen Tag', () => {
    expect(plusUntilText(null)).toBeNull();
    // Beginn des 01.01.27 (Berlin) → gültig bis 31.12.26.
    expect(plusUntilText('2026-12-31T23:00:00Z')).toBe('31.12.26');
  });

  it('Plus-Karte: abgemeldet in der Testphase, angemeldet in der Testphase, aktiv bezahlt', () => {
    expect(plusCardText(NO_PLUS, false, true)).toBe('Testphase: mit Konto gerade für alle frei.');
    expect(plusCardText({ active: true, source: 'testphase', until: null }, true, true)).toBe('Plus ist gerade für alle frei.');
    expect(plusCardText({ active: true, source: 'abo', until: '2026-12-31T23:00:00Z' }, true, true)).toBe('Aktiv bis 31.12.26');
    expect(plusCardText(NO_PLUS, true, true)).toBe(PLUS_CARD.pitch);
    expect(plusCardText(NO_PLUS, false, false)).toBe('Unbegrenzte Preisalarme, Familie bis 6 Personen und mehr.');
    // Solange es keine Anzeigen gibt, wird „Werbefrei“ nicht beworben.
    expect(Object.values(PLUS_CARD).filter((text) => typeof text === 'string').join(' ')).not.toMatch(/Werbe/);
  });
});
