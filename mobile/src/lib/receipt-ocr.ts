import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

import { groupReceiptLines, wordsFromMlKit, type MlKitResult } from '@/lib/receipt-lines';

// Texterkennung auf dem Gerät mit Google ML Kit (@react-native-ml-kit/text-recognition).
// Das native Modul gibt es nur in der installierten App, nicht in Expo Go und nicht im Web.
// Es wird erst beim Scannen geladen, damit Expo Go und das Web nicht abstürzen.

export type ReceiptOcrAvailability = 'available' | 'expo_go' | 'web';

export const RECEIPT_OCR_UNAVAILABLE_MESSAGE = 'Kassenbon-Scan geht in der installierten App';

export function receiptOcrAvailability(): ReceiptOcrAvailability {
  if (Platform.OS === 'web') return 'web';
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient || Constants.appOwnership === 'expo') return 'expo_go';
  return 'available';
}

type TextRecognitionModule = { recognize: (uri: string) => Promise<MlKitResult> };

function loadTextRecognition(): TextRecognitionModule | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const module = require('@react-native-ml-kit/text-recognition') as { default?: TextRecognitionModule };
    return typeof module?.default?.recognize === 'function' ? module.default : undefined;
  } catch {
    return undefined;
  }
}

export type ReceiptOcrResult =
  | { status: 'ok'; lines: string[] }
  | { status: 'unavailable' }
  | { status: 'error' };

// Liest den Bon auf dem Gerät und gibt die Zeilen von oben nach unten zurück.
export async function recognizeReceipt(uri: string, load: () => TextRecognitionModule | undefined = loadTextRecognition): Promise<ReceiptOcrResult> {
  if (receiptOcrAvailability() !== 'available') return { status: 'unavailable' };
  const module = load();
  if (!module) return { status: 'unavailable' };
  try {
    const result = await module.recognize(uri);
    return { status: 'ok', lines: groupReceiptLines(wordsFromMlKit(result)) };
  } catch (error) {
    // Proxy des Pakets ohne verlinktes natives Modul ("doesn't seem to be linked").
    if (error instanceof Error && /linked/i.test(error.message)) return { status: 'unavailable' };
    return { status: 'error' };
  }
}
