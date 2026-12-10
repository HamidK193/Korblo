import { parseManifest, resolveKiBasicImage } from '@/lib/ki-basic-images';

const bundled = { butter_250: 11, apples_1kg: 12 };
const hashes = { butter_250: 'aaaaaaaaaaaa', apples_1kg: 'bbbbbbbbbbbb' };

describe('KI-Bilder der Basics', () => {
  test('without a manifest the bundled image is used', () => {
    expect(resolveKiBasicImage('butter_250', undefined, bundled, hashes)).toEqual({ source: 11 });
    expect(resolveKiBasicImage('milk_1l', undefined, bundled, hashes)).toBeUndefined();
  });

  test('same checksum keeps the bundled image, no download', () => {
    expect(resolveKiBasicImage('butter_250', { butter_250: 'aaaaaaaaaaaa' }, bundled, hashes)).toEqual({ source: 11 });
  });

  test('a changed image is loaded from korblo.de with the bundled one as fallback', () => {
    expect(resolveKiBasicImage('butter_250', { butter_250: 'cccccccccccc' }, bundled, hashes)).toEqual({
      source: { uri: 'https://korblo.de/ki-basics/butter_250.jpg?v=cccccccccccc', cacheKey: 'ki-basic-butter_250-cccccccccccc' },
      fallback: 11,
    });
  });

  test('a new basic without bundled image comes from korblo.de', () => {
    expect(resolveKiBasicImage('milk_1l', { milk_1l: 'dddddddddddd' }, bundled, hashes)?.source)
      .toEqual({ uri: 'https://korblo.de/ki-basics/milk_1l.jpg?v=dddddddddddd', cacheKey: 'ki-basic-milk_1l-dddddddddddd' });
  });

  test('an image removed from korblo.de is no longer shown', () => {
    expect(resolveKiBasicImage('apples_1kg', { butter_250: 'aaaaaaaaaaaa' }, bundled, hashes)).toBeUndefined();
  });

  test('the manifest is validated', () => {
    expect(parseManifest({ images: { butter_250: 'abcdef123456', 'bad id': 'abcdef', x: 'not-a-hash', y: 5 } }))
      .toEqual({ butter_250: 'abcdef123456' });
    expect(parseManifest({ images: [] })).toBeUndefined();
    expect(parseManifest(null)).toBeUndefined();
    expect(parseManifest('kaputt')).toBeUndefined();
  });
});
