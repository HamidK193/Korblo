import { createSharedList } from '@/lib/family';

type Basket = { id: string; household_id: string; name: string; emoji: string };
const mockRows = new Map<string, Basket>();
const mockReadUnavailable = jest.fn<boolean, []>();
const mockLoseAnswer = jest.fn<boolean, []>();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      insert: (basket: Basket) => ({
        select: () => ({
          single: async () => {
            if (mockRows.has(basket.id)) return { data: null, error: new Error('plus_required') };
            mockRows.set(basket.id, basket);
            if (mockLoseAnswer()) throw new Error('Network request failed');
            return { data: { id: basket.id }, error: null };
          },
        }),
      }),
      select: () => {
        const filters: Record<string, string> = {};
        const read = {
          eq: (field: string, value: string) => {
            filters[field] = value;
            return read;
          },
          maybeSingle: async () => {
            if (mockReadUnavailable()) return { data: null, error: new Error('Network request failed') };
            const row = mockRows.get(filters.id);
            return { data: row?.household_id === filters.household_id ? { id: row?.id } : null, error: null };
          },
        };
        return read;
      },
    }),
  },
}));

beforeEach(() => {
  mockRows.clear();
  mockLoseAnswer.mockReset().mockReturnValue(false);
  mockReadUnavailable.mockReset().mockReturnValue(false);
});

test('retry finds the same basket after the response is lost, including when that basket filled the free slot', async () => {
  mockLoseAnswer.mockReturnValueOnce(true);
  mockReadUnavailable.mockReturnValueOnce(true);
  await expect(createSharedList('group-a', 'Abendessen', '🛒', 'request-a')).rejects.toThrow('Network request failed');
  await expect(createSharedList('group-a', 'Abendessen', '🛒', 'request-a')).resolves.toBe('request-a');
  expect(mockRows.size).toBe(1);
  expect(mockRows.get('request-a')?.household_id).toBe('group-a');
});

test('separate creations with the same name stay independent and recovery only checks the target group', async () => {
  await expect(createSharedList('group-a', 'Abendessen', '🛒', 'request-a')).resolves.toBe('request-a');
  await expect(createSharedList('group-a', 'Abendessen', '🛒', 'request-b')).resolves.toBe('request-b');
  await expect(createSharedList('group-b', 'Abendessen', '🛒', 'request-a')).rejects.toThrow('plus_required');
  expect(mockRows.size).toBe(2);
});
