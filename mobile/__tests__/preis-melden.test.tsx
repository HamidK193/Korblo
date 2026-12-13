import { fireEvent, render, screen } from '@testing-library/react-native';
import PriceReportSheet from '@/app/preis-melden/[id]';
import { sendPriceReport } from '@/lib/reports';
import { testProduct, testStores } from './red/fixtures';

const mockSession = {
  access_token: 'header.eyJhbXIiOlt7Im1ldGhvZCI6Im90cCJ9XX0.signature',
  user: {
    id: '11111111-1111-4111-8111-111111111111', email: 'test@example.org', is_anonymous: false,
    app_metadata: { provider: 'email', providers: ['email'] }, identities: [{ provider: 'email' }],
  },
};
let mockCurrentSession: typeof mockSession | null;
const mockStoreUuid = '22222222-2222-4222-8222-222222222222';
let mockStores = [{ ...testStores[0], uuid: mockStoreUuid }];
const mockSendCode = jest.fn();
const mockVerifyCode = jest.fn();

jest.mock('@/state/app-state', () => ({
  useAppState: () => ({ stores: mockStores, activeStoreIds: ['rewe'] }),
}));
jest.mock('@/state/family-state', () => ({
  useFamily: () => ({ session: mockCurrentSession, available: true, sendCode: mockSendCode, verifyCode: mockVerifyCode }),
}));
jest.mock('@/lib/social-auth', () => ({
  signInWithGoogle: jest.fn(), signInWithApple: jest.fn(),
  enabledProviders: jest.fn(async () => ['google']), appleNativeAvailable: jest.fn(async () => false),
}));
jest.mock('@/lib/supabase', () => ({ supabase: { storage: {} } }));
jest.mock('@/lib/reports', () => ({
  ...jest.requireActual('@/lib/reports'), sendPriceReport: jest.fn(),
}));
jest.mock('@/data/products', () => ({ getProduct: () => require('./red/fixtures').testProduct }));
jest.mock('@/lib/prices', () => ({ isStale: () => false }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { back: jest.fn() }, useLocalSearchParams: () => ({ id: 'ux-test-product' }) }));
jest.mock('@/components/sheet', () => ({
  SheetScroll: ({ children, ...props }: { children: React.ReactNode }) => {
    const React = require('react');
    return React.createElement(require('react-native').ScrollView, props, children);
  },
}));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(), launchCameraAsync: jest.fn(), launchImageLibraryAsync: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockCurrentSession = null;
  mockSession.user.is_anonymous = false;
  mockStores = [{ ...testStores[0], uuid: mockStoreUuid }];
  mockSendCode.mockResolvedValue(undefined);
  mockVerifyCode.mockResolvedValue(undefined);
  jest.mocked(sendPriceReport).mockResolvedValue({
    status: 'sent', id: 'test-report', isVerified: false, createdAt: '2026-11-29T12:00:00Z',
  } as Awaited<ReturnType<typeof sendPriceReport>>);
});

test('without a session the form shows the existing email-code login instead of submitting', async () => {
  await render(<PriceReportSheet />);
  expect(screen.getByPlaceholderText('E-Mail-Adresse')).toBeVisible();
  expect(screen.queryByText('Meldung senden')).not.toBeOnTheScreen();
  await fireEvent.changeText(screen.getByPlaceholderText('E-Mail-Adresse'), 'test@example.org');
  await fireEvent.press(screen.getByText('Code per E-Mail senden'));
  expect(mockSendCode).toHaveBeenCalledWith('test@example.org');
  await fireEvent.changeText(screen.getByPlaceholderText('123456'), '123456');
  await fireEvent.press(screen.getByText('Anmelden'));
  expect(mockVerifyCode).toHaveBeenCalledWith('test@example.org', '123456');
  expect(sendPriceReport).not.toHaveBeenCalled();
});

test('an anonymous session still requires login', async () => {
  mockSession.user.is_anonymous = true;
  mockCurrentSession = mockSession;
  await render(<PriceReportSheet />);
  expect(screen.getByPlaceholderText('E-Mail-Adresse')).toBeVisible();
  expect(screen.queryByText('Meldung senden')).not.toBeOnTheScreen();
});

test('a Google-only session still requires an email code', async () => {
  mockCurrentSession = { ...mockSession, access_token: 'header.eyJhbXIiOlt7Im1ldGhvZCI6Im9hdXRoIn1dfQ.signature' };
  await render(<PriceReportSheet />);
  expect(screen.getByPlaceholderText('E-Mail-Adresse')).toBeVisible();
  expect(screen.queryByText('Meldung senden')).not.toBeOnTheScreen();
});

test('after email login a real branch and entered price submit an unverified user report', async () => {
  const view = await render(<PriceReportSheet />);
  mockCurrentSession = mockSession;
  await view.rerender(<PriceReportSheet />);
  expect(screen.queryByPlaceholderText('E-Mail-Adresse')).not.toBeOnTheScreen();
  await fireEvent.changeText(screen.getByPlaceholderText('z. B. 1,49'), '1,99');
  await fireEvent.press(screen.getByText('Meldung senden'));
  expect(sendPriceReport).toHaveBeenCalledWith(
    expect.objectContaining({ gtin: testProduct.gtin, storeUuid: mockStoreUuid, price: 1.99, isOffer: false }),
    mockSession,
    expect.any(Object),
  );
  expect(screen.getByText('Danke! Deine Meldung ist ungeprüft und erscheint als Nutzermeldung')).toBeVisible();
  expect(screen.queryByText(/Bestpreis|Rangliste|zweites Gerät|Foto hat den Preis bestätigt/)).not.toBeOnTheScreen();
});

test('a demo branch without database UUID cannot be reported', async () => {
  mockCurrentSession = mockSession;
  mockStores = [{ ...testStores[0], uuid: undefined }] as typeof mockStores;
  await render(<PriceReportSheet />);
  expect(screen.queryByText('Meldung senden')).not.toBeOnTheScreen();
  expect(sendPriceReport).not.toHaveBeenCalled();
});

test.each(['0', '0,001', '199,999', '200', '200,01'])('price %s cannot be submitted', async (price) => {
  mockCurrentSession = mockSession;
  await render(<PriceReportSheet />);
  await fireEvent.changeText(screen.getByPlaceholderText('z. B. 1,49'), price);
  await fireEvent.press(screen.getByText('Meldung senden'));
  expect(sendPriceReport).not.toHaveBeenCalled();
});

test('TalkBack: market is a radio with its state, price and date fields are named, „Angebot“ is a checkbox, photo and „Fertig“ are buttons', async () => {
  mockCurrentSession = mockSession;
  await render(<PriceReportSheet />);
  expect(screen.getByRole('radio', { name: 'Rewe' })).toBeChecked();
  expect(screen.getByLabelText('Preis im Markt in Euro')).toBeOnTheScreen();
  const offer = screen.getByRole('checkbox', { name: /Das ist ein Angebot/ });
  expect(offer).not.toBeChecked();
  await fireEvent.press(offer);
  expect(screen.getByRole('checkbox', { name: /Das ist ein Angebot/ })).toBeChecked();
  expect(screen.getByLabelText('Angebot gültig bis (optional)')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Foto aufnehmen' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Foto auswählen' })).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Preis im Markt in Euro'), '1,99');
  await fireEvent.press(screen.getByText('Meldung senden'));
  expect(screen.getByRole('button', { name: 'Fertig' })).toBeOnTheScreen();
});
