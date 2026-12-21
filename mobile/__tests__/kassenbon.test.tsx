import { fireEvent, render, screen } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';

import ReceiptScanScreen from '@/app/kassenbon';
import { previewReceipt, submitReceipt } from '@/lib/receipts';
import { recognizeReceipt, receiptOcrAvailability } from '@/lib/receipt-ocr';

const mockSession = {
  access_token: 'token',
  user: { id: '11111111-1111-4111-8111-111111111111', email: 'test@example.org', is_anonymous: false },
};
let mockCurrentSession: typeof mockSession | null;
let mockExecution = 'standalone';
const mockStoreUuid = '22222222-2222-4222-8222-222222222222';
const ARTICLE = '44444444-4444-4444-8444-444444444444';
const NETTO_MD_STORE = '55555555-5555-4555-8555-555555555555';
const NETTO_DANSK_STORE = '66666666-6666-4666-8666-666666666666';
const mockBranches = [
  { key: 'n1', uuid: NETTO_MD_STORE, chainId: 'netto', member: 'netto_md', address: 'Hauptstr. 1, 12345 Musterstadt', latitude: 0, longitude: 0, distanceKm: 0.8 },
  { key: 'n2', uuid: NETTO_DANSK_STORE, chainId: 'netto', member: 'netto_dansk', address: 'Am Markt 2, 12345 Musterstadt', latitude: 0, longitude: 0, distanceKm: 1.2 },
];

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { get executionEnvironment() { return mockExecution; }, appOwnership: null },
  ExecutionEnvironment: { StoreClient: 'storeClient', Standalone: 'standalone', Bare: 'bare' },
}));
jest.mock('@/state/app-state', () => ({
  useAppState: () => ({ stores: [{ ...require('./red/fixtures').testStores[1], uuid: mockStoreUuid }], branches: mockBranches, activeStoreIds: ['lidl'], priceData: {} }),
}));
jest.mock('@/state/family-state', () => ({
  useFamily: () => ({ session: mockCurrentSession, available: true, sendCode: jest.fn(), verifyCode: jest.fn() }),
}));
jest.mock('@/lib/social-auth', () => ({
  signInWithGoogle: jest.fn(), signInWithApple: jest.fn(),
  enabledProviders: jest.fn(async () => ['google']), appleNativeAvailable: jest.fn(async () => false),
}));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/lib/use-catalog-search', () => ({ useCatalogSearch: () => ({ items: [], loading: false }) }));
jest.mock('@/lib/receipts', () => ({ ...jest.requireActual('@/lib/receipts'), previewReceipt: jest.fn(), submitReceipt: jest.fn() }));
jest.mock('@/lib/receipt-ocr', () => ({ ...jest.requireActual('@/lib/receipt-ocr'), recognizeReceipt: jest.fn() }));
jest.mock('@/lib/android-insets', () => ({ useAndroidInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => {
  const router = { back: jest.fn() };
  return { router, useRouter: () => router };
});
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(), launchCameraAsync: jest.fn(), launchImageLibraryAsync: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockCurrentSession = mockSession;
  mockExecution = 'standalone';
});

test('in Expo Go the screen shows a friendly hint instead of the scanner', async () => {
  mockExecution = 'storeClient';
  expect(receiptOcrAvailability()).toBe('expo_go');
  await render(<ReceiptScanScreen />);
  expect(screen.getByText('Kassenbon-Scan geht in der installierten App')).toBeVisible();
  expect(screen.queryByText('Aufnehmen')).not.toBeOnTheScreen();
});

test('without a login the screen asks to sign in', async () => {
  mockCurrentSession = null;
  await render(<ReceiptScanScreen />);
  expect(screen.getByText(/melde dich bitte an/)).toBeVisible();
  expect(screen.queryByText('Aufnehmen')).not.toBeOnTheScreen();
});

test('photo → lines on the device → preview → review → submit → thanks', async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false, assets: [{ uri: 'file:///bon.jpg', mimeType: 'image/jpeg', fileSize: 500_000, width: 1, height: 1 }],
  } as never);
  jest.mocked(recognizeReceipt).mockResolvedValue({ status: 'ok', lines: ['LIDL', 'Butter 1,79 A', 'Gurke 0,69 A', 'SUMME 2,48'] });
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  jest.mocked(previewReceipt).mockResolvedValue({
    status: 'ok',
    preview: {
      retailer_id: 'lidl', retailer_hint: 'lidl', purchased_on: iso,
      items: [
        { position: 1, line_text: 'Butter 1,79 A', name: 'Butter', quantity: 1, unit_price: 1.79, candidates: [{ article_id: ARTICLE, name: 'Butter', brand_name: 'Milbona', package_size: '250 g', score: 0.9, source: 'match' }] },
        { position: 2, line_text: 'Gurke 0,69 A', name: 'Gurke', quantity: 1, unit_price: 0.69, candidates: [{ article_id: 'x', name: 'Salatgurke', score: 0.4, source: 'match' }] },
      ],
      skipped: [{ line_text: 'SUMME 2,48', reason: 'total' }],
    },
  });
  jest.mocked(submitReceipt).mockResolvedValue({ status: 'sent', id: 'r1' });

  await render(<ReceiptScanScreen />);
  await fireEvent.press(screen.getByText('Auswählen'));
  expect(await screen.findByText('4 Zeilen erkannt')).toBeVisible();
  expect(screen.getByText('Erst jetzt wird der erkannte Text an Korblo gesendet.')).toBeVisible();
  expect(previewReceipt).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByText('Bon prüfen'));
  expect(await screen.findByText('Milbona Butter · 250 g')).toBeVisible();
  expect(screen.getByText('Ohne Artikel – wird nicht übernommen')).toBeVisible();
  expect(screen.getByText('Nicht übernommen (1)')).toBeVisible();
  expect(screen.getByText(/Preise werden geprüft, bevor sie erscheinen/)).toBeVisible();

  await fireEvent.press(screen.getAllByText('Weglassen')[1]);
  await fireEvent.press(screen.getByText('Bon senden'));
  expect(submitReceipt).toHaveBeenCalledWith(
    expect.objectContaining({
      retailerId: 'lidl', storeId: mockStoreUuid, purchasedOn: iso,
      items: [expect.objectContaining({ articleId: ARTICLE })],
    }),
    mockSession, { supabase: null, t: expect.any(Function) },
  );
  expect(await screen.findByText('Danke! Wir prüfen deinen Bon. Die Preise erscheinen nach der Prüfung.')).toBeVisible();
});

function todayIso() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

// Bon bis zur Prüfansicht: Foto, erkannte Zeilen, Vorschau mit dieser Kette.
async function reviewNettoReceipt(lines: string[], retailer: string | null) {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false, assets: [{ uri: 'file:///bon.jpg', mimeType: 'image/jpeg', fileSize: 500_000, width: 1, height: 1 }],
  } as never);
  jest.mocked(recognizeReceipt).mockResolvedValue({ status: 'ok', lines });
  jest.mocked(previewReceipt).mockResolvedValue({
    status: 'ok',
    preview: {
      retailer_id: retailer, retailer_hint: retailer, purchased_on: todayIso(),
      items: [{ position: 1, line_text: 'Milch 1,19 A', name: 'Milch', quantity: 1, unit_price: 1.19, candidates: [{ article_id: ARTICLE, name: 'Milch', score: 0.9, source: 'match' }] }],
      skipped: [],
    },
  });
  jest.mocked(submitReceipt).mockResolvedValue({ status: 'sent', id: 'r1' });
  await render(<ReceiptScanScreen />);
  await fireEvent.press(screen.getByText('Auswählen'));
  await fireEvent.press(await screen.findByText('Bon prüfen'));
  expect(await screen.findByText('WELCHER NETTO?')).toBeVisible();
}

test('Netto Marken-Discount on the receipt: the company is preselected and sent with its nearest store', async () => {
  await reviewNettoReceipt(['Netto Marken-Discount', 'Milch 1,19 A'], 'netto_md');
  expect(screen.getByRole('radio', { name: 'Netto Marken-Discount', selected: true })).toBeVisible();
  expect(screen.queryByText('Netto (Stavenhagen)')).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Bon senden'));
  expect(submitReceipt).toHaveBeenCalledWith(
    expect.objectContaining({ retailerId: 'netto_md', storeId: NETTO_MD_STORE }), mockSession, { supabase: null, t: expect.any(Function) },
  );
});

test('a bare Netto asks which one and blocks sending until answered', async () => {
  await reviewNettoReceipt(['NETTO', 'Milch 1,19 A'], null);
  expect(screen.getByText('Bitte wähle aus, welcher Netto es war.')).toBeVisible();
  await fireEvent.press(screen.getByText('Bon senden'));
  expect(submitReceipt).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByText('Netto mit Hund (Stavenhagen)'));
  expect(screen.queryByText('Bitte wähle aus, welcher Netto es war.')).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Bon senden'));
  expect(submitReceipt).toHaveBeenCalledWith(
    expect.objectContaining({ retailerId: 'netto_dansk', storeId: NETTO_DANSK_STORE }), mockSession, { supabase: null, t: expect.any(Function) },
  );
});

test('a bare Netto: choosing a store decides the company', async () => {
  await reviewNettoReceipt(['Netto', 'Milch 1,19 A'], null);
  await fireEvent.press(screen.getByText('Filiale: Hauptstr. 1, 12345 Musterstadt'));
  expect(screen.getByRole('radio', { name: 'Netto Marken-Discount', selected: true })).toBeVisible();
  await fireEvent.press(screen.getByText('Bon senden'));
  expect(submitReceipt).toHaveBeenCalledWith(
    expect.objectContaining({ retailerId: 'netto_md', storeId: NETTO_MD_STORE }), mockSession, { supabase: null, t: expect.any(Function) },
  );
});

test('recognizeReceipt reports unavailable when the native module is missing', async () => {
  const { recognizeReceipt: real } = jest.requireActual('@/lib/receipt-ocr') as typeof import('@/lib/receipt-ocr');
  expect(await real('file:///bon.jpg', () => undefined)).toEqual({ status: 'unavailable' });
  expect(await real('file:///bon.jpg', () => ({ recognize: async () => { throw new Error("doesn't seem to be linked"); } }))).toEqual({ status: 'unavailable' });
  expect(await real('file:///bon.jpg', () => ({ recognize: async () => ({ blocks: [{ lines: [{ text: 'Kaffee 4,99', frame: { left: 0, top: 0, width: 100, height: 20 } }] }] }) }))).toEqual({ status: 'ok', lines: ['Kaffee 4,99'] });
  // Ohne Paket (wie hier in Jest) fängt das verzögerte Laden den Fehler ab.
  expect(await real('file:///bon.jpg')).toEqual({ status: 'unavailable' });
});
