import { dailyMinima } from '@/lib/price-history';

jest.mock('@/lib/supabase', () => ({ supabase: null }));

const now = new Date('2026-12-09T12:00:00Z');

describe('dailyMinima', () => {
  it('keeps the cheapest price per Berlin day, oldest first', () => {
    const days = dailyMinima(
      [
        { price: 1.29, observed_at: '2026-12-08T09:00:00Z' },
        { price: 0.99, observed_at: '2026-12-08T15:00:00Z' },
        { price: '1.19', observed_at: '2026-12-01T10:00:00Z' },
        // 23:30 UTC ist in Berlin schon der nächste Tag.
        { price: 1.49, observed_at: '2026-12-01T23:30:00Z' },
      ],
      now,
    );
    expect(days).toEqual([
      { day: '2026-12-01', price: 1.19 },
      { day: '2026-12-02', price: 1.49 },
      { day: '2026-12-08', price: 0.99 },
    ]);
  });

  it('skips app and personalised discounts and anything older than 8 weeks', () => {
    const days = dailyMinima(
      [
        { price: 0.5, observed_at: '2026-12-08T09:00:00Z', requires_app: true },
        { price: 0.6, observed_at: '2026-12-08T09:00:00Z', is_personalized: true },
        { price: 0.7, observed_at: '2026-12-08T09:00:00Z', offer_type: 'app_discount' },
        { price: 0.8, observed_at: '2026-09-01T09:00:00Z' },
        { price: 1.1, observed_at: '2026-12-08T09:00:00Z' },
      ],
      now,
    );
    expect(days).toEqual([{ day: '2026-12-08', price: 1.1 }]);
  });
});
