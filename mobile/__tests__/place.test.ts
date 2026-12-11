import { findPlace, isSearchablePlace, parsePlace, placeFromBranches, placeFromStores, placeLabel } from '@/lib/place';

jest.mock('@/lib/supabase', () => ({ supabase: null }));

describe('parsePlace', () => {
  test('PLZ, place or both in one field', () => {
    expect(parsePlace('70173')).toEqual({ plz: '70173', city: '' });
    expect(parsePlace(' Stuttgart ')).toEqual({ plz: '', city: 'Stuttgart' });
    expect(parsePlace('70173 Stuttgart')).toEqual({ plz: '70173', city: 'Stuttgart' });
    expect(parsePlace('Freiburg im Breisgau, 79098')).toEqual({ plz: '79098', city: 'Freiburg im Breisgau' });
  });

  test('incomplete PLZ is not searchable yet', () => {
    expect(parsePlace('7017')).toEqual({ plz: '', city: '' });
    expect(isSearchablePlace(parsePlace('7017'))).toBe(false);
    expect(isSearchablePlace(parsePlace('70173'))).toBe(true);
    expect(isSearchablePlace(parsePlace('Ulm'))).toBe(true);
    expect(isSearchablePlace(parsePlace('U'))).toBe(false);
  });

  test('label', () => {
    expect(placeLabel({ plz: '70173', city: 'Stuttgart' })).toBe('70173 Stuttgart');
    expect(placeLabel({ plz: '', city: 'Ulm' })).toBe('Ulm');
  });
});

describe('findPlace', () => {
  const rows = [
    { latitude: 48.0, longitude: 9.0, postcode: '70173', city: 'Stuttgart' },
    { latitude: 49.0, longitude: 10.0, postcode: '70173', city: 'Stuttgart' },
  ];

  test('uses the device geocoder first', async () => {
    const found = await findPlace({ plz: '70173', city: 'Stuttgart' }, { geocode: async () => [{ latitude: 48.77, longitude: 9.18 }], lookup: async () => [] });
    expect(found).toEqual({ plz: '70173', city: 'Stuttgart', latitude: 48.77, longitude: 9.18 });
  });

  test('falls back to the centre of the stores with that PLZ when the geocoder fails', async () => {
    const found = await findPlace({ plz: '70173', city: '' }, {
      geocode: async () => { throw new Error('Geocoder nicht verfügbar'); },
      lookup: async (column, pattern) => (column === 'postcode' && pattern === '70173' ? rows : []),
    });
    expect(found).toEqual({ plz: '70173', city: 'Stuttgart', latitude: 48.5, longitude: 9.5 });
  });

  test('PLZ without a store: area of the first four numbers', async () => {
    const found = await placeFromStores({ plz: '70199', city: '' }, async (_column, pattern) => (pattern === '7019%' ? rows : []));
    expect(found?.latitude).toBe(48.5);
  });

  test('nothing found or lookup errors: undefined, never throws', async () => {
    await expect(findPlace({ plz: '99999', city: '' }, { geocode: async () => [], lookup: async () => { throw new Error('offline'); } })).resolves.toBeUndefined();
    await expect(findPlace({ plz: '', city: '' })).resolves.toBeUndefined();
  });
});

test('placeFromBranches takes PLZ and place of the nearest branch', () => {
  expect(placeFromBranches([
    { address: 'Hauptstr. 3, 70174 Stuttgart', distanceKm: 1.2 },
    { address: 'Königstr. 1, 70173 Stuttgart', distanceKm: 0.3 },
  ])).toEqual({ plz: '70173', city: 'Stuttgart' });
  expect(placeFromBranches([{ address: 'Adresse nicht hinterlegt', distanceKm: 1 }])).toEqual({ plz: '', city: '' });
});
