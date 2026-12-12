import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { BASIC_IMAGES_KEY, parseBasicImages, useKiBasicImage } from '@/lib/ki-basic-images';

let mockAnswer: (value: unknown) => void = () => undefined;
jest.mock('@/lib/supabase', () => ({
  supabase: { from: () => ({ select: () => ({ abortSignal: () => new Promise((resolve) => { mockAnswer = resolve; }) }) }) },
}));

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

  test('die gespeicherte Liste erscheint vor dem Netz, danach gilt und bleibt die neue', async () => {
    const row = (suffix: string) => ({ basic_type: 'butter_250', image_url: `${base}/butter-${suffix}.jpg`, thumb_url: `${base}/butter-${suffix}-400.jpg` });
    await AsyncStorage.setItem(BASIC_IMAGES_KEY, JSON.stringify([row('alt')]));
    const { result } = await renderHook(() => useKiBasicImage('butter_250'));
    await waitFor(() => expect(result.current?.thumb.uri).toBe(`${base}/butter-alt-400.jpg`));

    await act(async () => mockAnswer({ data: [row('neu')], error: null }));
    await waitFor(() => expect(result.current?.thumb.uri).toBe(`${base}/butter-neu-400.jpg`));
    await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem(BASIC_IMAGES_KEY))!)).toEqual([row('neu')]));
  });
});
