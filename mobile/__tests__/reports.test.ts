import type { Session } from '@supabase/supabase-js';
import {
  MAX_PHOTO_BYTES, PHOTO_SIZE_MESSAGE, isReportSession, reportBody, reportPhotoPath,
  sendPriceReport, type PriceReport, type ReportDependencies,
} from '../src/lib/reports';

jest.mock('expo-crypto', () => ({ randomUUID: () => '33333333-3333-4333-8333-333333333333' }));

const session = {
  access_token: 'header.eyJhbXIiOlt7Im1ldGhvZCI6Im90cCJ9XX0.signature',
  user: { id: '11111111-1111-4111-8111-111111111111', email: 'test@example.org', is_anonymous: false },
} as Session;
const report: PriceReport = {
  gtin: '4001234567891', storeUuid: '22222222-2222-4222-8222-222222222222',
  price: 1.99, isOffer: true, validUntil: '2026-12-01', productName: 'Milch',
};
const receipt = { id: 'report-id', status: 'unverified', is_verified: false, created_at: '2026-11-29T12:00:00Z' };
const response = (status: number, body: unknown) => ({ status, ok: status < 400, json: async () => body }) as Response;

function setup() {
  const fetchMock = jest.fn().mockResolvedValue(response(201, receipt));
  const upload = jest.fn().mockResolvedValue({ data: {}, error: null });
  const from = jest.fn(() => ({ upload }));
  const dependencies: ReportDependencies = {
    url: 'https://reports.example', anonKey: 'public-anon-key', fetch: fetchMock,
    supabase: { storage: { from } } as unknown as ReportDependencies['supabase'],
    now: () => new Date(2026, 10, 29, 23, 59),
  };
  return { dependencies, fetchMock, upload, from };
}

test('POST uses the user token and only the new API body, including local observed_on', async () => {
  const { dependencies, fetchMock } = setup();
  expect(await sendPriceReport(report, session, dependencies)).toEqual({
    status: 'sent', id: receipt.id, isVerified: false, createdAt: receipt.created_at,
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, request] = fetchMock.mock.calls[0];
  expect(url).toBe('https://reports.example/functions/v1/report-price');
  expect(request.method).toBe('POST');
  expect(request.headers).toEqual({
    'Content-Type': 'application/json', apikey: 'public-anon-key', Authorization: `Bearer ${session.access_token}`,
  });
  expect(JSON.parse(request.body)).toEqual({
    gtin: report.gtin, store_id: report.storeUuid, price: 1.99, is_offer: true,
    valid_until: '2026-12-01', observed_on: '2026-11-29', product_name: 'Milch',
  });
});

test('non-offer body omits offer expiry and clips the optional product name', () => {
  const body = JSON.parse(JSON.stringify(reportBody({ ...report, isOffer: false, productName: 'x'.repeat(201) }, new Date(2026, 0, 2))));
  expect(body).not.toHaveProperty('valid_until');
  expect(body).not.toHaveProperty('photo_path');
  expect(body.observed_on).toBe('2026-01-02');
  expect(body.product_name).toHaveLength(200);
});

test.each([
  null,
  { ...session, access_token: '' },
  { ...session, access_token: 'malformed-token' },
  { ...session, access_token: 'header.eyJhbXIiOlt7Im1ldGhvZCI6Im9hdXRoIn1dfQ.signature' },
  { ...session, user: { ...session.user, email: '' } },
  { ...session, user: { ...session.user, is_anonymous: true } },
])('missing or anonymous/email-less session never reaches fetch or Storage', async (candidate) => {
  const { dependencies, fetchMock, from } = setup();
  expect(isReportSession(candidate)).toBe(false);
  expect(await sendPriceReport(report, candidate, dependencies)).toEqual({ status: 'error', message: expect.stringContaining('E-Mail-Code') });
  expect(fetchMock).not.toHaveBeenCalled();
  expect(from).not.toHaveBeenCalled();
});

test.each([['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp']] as const)('photo %s uses a crypto UUID in the user folder', async (mime, extension) => {
  const { dependencies, fetchMock, upload, from } = setup();
  const bytes = new ArrayBuffer(24);
  fetchMock.mockResolvedValueOnce({ ok: true, arrayBuffer: async () => bytes });
  const path = `${session.user.id}/33333333-3333-4333-8333-333333333333.${extension}`;
  expect(reportPhotoPath(session.user.id, mime)).toBe(path);
  expect(await sendPriceReport({ ...report, photo: { uri: 'file:///photo', mime, size: 24 } }, session, dependencies)).toMatchObject({ status: 'sent' });
  expect(from).toHaveBeenCalledWith('price-report-photos');
  expect(upload).toHaveBeenCalledWith(path, bytes, {
    contentType: mime, upsert: false, headers: { Authorization: `Bearer ${session.access_token}` },
  });
  expect(path).toMatch(/^[0-9a-f-]{36}\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/);
  const body = JSON.parse(fetchMock.mock.calls[1][1].body);
  expect(body.photo_path).toBe(path);
  expect(body).not.toHaveProperty('photo_base64');
  expect(body).not.toHaveProperty('photo_mime');
  expect(body).not.toHaveProperty('device_id');
});

test('oversize picker metadata stops before reading or uploading the photo', async () => {
  const { dependencies, fetchMock, upload } = setup();
  expect(await sendPriceReport({ ...report, photo: { uri: 'file:///large', mime: 'image/jpeg', size: MAX_PHOTO_BYTES + 1 } }, session, dependencies))
    .toEqual({ status: 'error', message: PHOTO_SIZE_MESSAGE });
  expect(fetchMock).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
});

test.each([undefined, 1])('actual byte size enforces 3 MB even with missing/wrong metadata (%s)', async (size) => {
  const { dependencies, fetchMock, upload } = setup();
  fetchMock.mockResolvedValueOnce({ ok: true, arrayBuffer: async () => new ArrayBuffer(MAX_PHOTO_BYTES + 1) });
  expect(await sendPriceReport({ ...report, photo: { uri: 'file:///large', mime: 'image/png', size } }, session, dependencies))
    .toEqual({ status: 'error', message: PHOTO_SIZE_MESSAGE });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(upload).not.toHaveBeenCalled();
});

test('exactly 3 MB is accepted', async () => {
  const { dependencies, fetchMock, upload } = setup();
  fetchMock.mockResolvedValueOnce({ ok: true, arrayBuffer: async () => new ArrayBuffer(MAX_PHOTO_BYTES) });
  expect(await sendPriceReport({ ...report, photo: { uri: 'file:///limit', mime: 'image/webp', size: MAX_PHOTO_BYTES } }, session, dependencies))
    .toMatchObject({ status: 'sent' });
  expect(upload).toHaveBeenCalledTimes(1);
});

test.each([
  [401, { error: 'login_required' }, 'E-Mail-Code'],
  [409, { error: 'duplicate', id: 'existing' }, 'bereits gemeldet'],
  [429, { error: 'rate_limited', retry_after_seconds: 60 }, 'in 1 Minute'],
  [429, { error: 'rate_limited', retry_after_seconds: 61 }, 'in 2 Minuten'],
  [429, { error: 'rate_limited', retry_after_seconds: 3600 }, 'in 60 Minuten'],
  [400, { error: 'unknown_product', field: 'gtin' }, 'noch nicht im Katalog'],
  [500, { error: 'insert_failed' }, 'später'],
  [400, { error: 'invalid_json' }, 'später'],
])('API %s %j maps to a German error', async (status, body, message) => {
  const { dependencies, fetchMock } = setup();
  fetchMock.mockResolvedValueOnce(response(status as number, body));
  expect(await sendPriceReport(report, session, dependencies)).toEqual({ status: 'error', message: expect.stringContaining(message) });
});

test.each(['gtin', 'store_id', 'price', 'observed_on', 'valid_until', 'product_name', 'photo_path', 'is_offer'])(
  'invalid_field preserves the field name %s', async (field) => {
    const { dependencies, fetchMock } = setup();
    fetchMock.mockResolvedValueOnce(response(400, { error: 'invalid_field', field }));
    expect(await sendPriceReport(report, session, dependencies)).toEqual({ status: 'error', message: `Bitte prüfe das Feld „${field}“. Die Eingabe ist ungültig.` });
  },
);

test('network failure gives a connection message', async () => {
  const { dependencies, fetchMock } = setup();
  fetchMock.mockRejectedValueOnce(new TypeError('offline'));
  expect(await sendPriceReport(report, session, dependencies)).toEqual({ status: 'error', message: 'Keine Verbindung. Prüfe dein Internet und versuche es erneut.' });
});

test('upload failures do not submit a report', async () => {
  const { dependencies, fetchMock, upload } = setup();
  fetchMock.mockResolvedValueOnce({ ok: true, arrayBuffer: async () => new ArrayBuffer(10) });
  upload.mockResolvedValueOnce({ data: null, error: { statusCode: '401' } });
  expect(await sendPriceReport({ ...report, photo: { uri: 'file:///photo', mime: 'image/jpeg' } }, session, dependencies))
    .toEqual({ status: 'error', message: expect.stringContaining('E-Mail-Code') });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('missing configuration does not issue a request', async () => {
  const { dependencies, fetchMock } = setup();
  expect(await sendPriceReport(report, session, { ...dependencies, url: '' })).toEqual({ status: 'not_available' });
  expect(fetchMock).not.toHaveBeenCalled();
});

test('legacy published response cannot claim a verified success', async () => {
  const { dependencies, fetchMock } = setup();
  fetchMock.mockResolvedValueOnce(response(201, { published: true, reason: 'photo' }));
  expect(await sendPriceReport(report, session, dependencies)).toMatchObject({ status: 'error' });
});
