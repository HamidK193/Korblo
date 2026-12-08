import { parsePlusStatus, plusUntilText } from '@/lib/plus';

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
});
