import { parseBasicImages } from '@/lib/ki-basic-images';

const base = 'https://x.supabase.co/storage/v1/object/public/packshots/ki';

describe('KI-Bilder der Basics aus der Datenbank', () => {
  test('rows become detail and card images', () => {
    const images = parseBasicImages([
      { basic_type: 'butter_250', image_url: `${base}/basic-butter_250-rbasics-20261211.jpg`, thumb_url: `${base}/basic-butter_250-rbasics-20261211-400.jpg` },
    ]);
    expect(images?.get('butter_250')).toEqual({
      source: { uri: `${base}/basic-butter_250-rbasics-20261211.jpg` },
      thumb: { uri: `${base}/basic-butter_250-rbasics-20261211-400.jpg` },
    });
    expect(images?.get('milk_35')).toBeUndefined();
  });

  test('invalid rows are dropped, no list means no images', () => {
    const images = parseBasicImages([
      { basic_type: 'bad id', image_url: `${base}/a.jpg`, thumb_url: `${base}/a-400.jpg` },
      { basic_type: 'milk_35', image_url: 'http://unsicher.example/milk.jpg', thumb_url: `${base}/m-400.jpg` },
      { basic_type: 'eggs_10', image_url: `${base}/e.jpg` },
      null,
    ]);
    expect(images?.size).toBe(0);
    expect(parseBasicImages(null)).toBeUndefined();
    expect(parseBasicImages({ images: {} })).toBeUndefined();
  });
});
