import type { Session } from '@supabase/supabase-js';
import {
  FEEDBACK_BUCKET, feedbackBody, feedbackErrorMessage, feedbackProblem, parseGermanDate, sendProductFeedback,
  type FeedbackDependencies, type ProductFeedback,
} from '../src/lib/feedback';

jest.mock('expo-crypto', () => ({ randomUUID: () => '33333333-3333-4333-8333-333333333333' }));

const session = {
  access_token: 'user-token',
  user: { id: '11111111-1111-4111-8111-111111111111', email: 'test@example.org', is_anonymous: false },
} as Session;
const ARTICLE = '44444444-4444-4444-8444-444444444444';
const OBSERVATION = '55555555-5555-4555-8555-555555555555';
const base: ProductFeedback = { kind: 'price', productRef: ARTICLE, productName: 'Butter 250 g', articleId: ARTICLE };
const response = (status: number, body: unknown) => ({ status, ok: status < 400, json: async () => body }) as Response;
const TODAY = new Date(2026, 11, 8, 12);

function setup(reply = response(200, [{ id: 'feedback-id', status: 'open', created_at: '2026-12-08T12:00:00Z' }])) {
  const fetchMock = jest.fn(async (input: RequestInfo | URL) =>
    String(input).startsWith('file:') ? ({ ok: true, arrayBuffer: async () => new ArrayBuffer(10) }) as Response : reply);
  const upload = jest.fn().mockResolvedValue({ data: {}, error: null });
  const from = jest.fn(() => ({ upload }));
  const dependencies: FeedbackDependencies = {
    url: 'https://db.example', anonKey: 'anon', fetch: fetchMock as unknown as typeof fetch,
    supabase: { storage: { from } } as unknown as FeedbackDependencies['supabase'], now: () => TODAY,
  };
  return { dependencies, fetchMock, upload, from };
}

test('sends the RPC with the user token and leaves empty fields out', async () => {
  const { dependencies, fetchMock } = setup();
  const result = await sendProductFeedback({ ...base, suggestedPrice: 1.79, message: '  ', retailerName: 'Lidl' }, session, dependencies);
  expect(result).toEqual({ status: 'sent', id: 'feedback-id' });
  const [url, request] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe('https://db.example/rest/v1/rpc/send_product_feedback');
  expect(request.headers).toEqual({ 'Content-Type': 'application/json', apikey: 'anon', Authorization: 'Bearer user-token' });
  expect(JSON.parse(String(request.body))).toEqual({
    p_kind: 'price', p_product_ref: ARTICLE, p_product_name: 'Butter 250 g', p_article_id: ARTICLE,
    p_retailer_name: 'Lidl', p_suggested_price: 1.79,
  });
});

test('photo goes to the private feedback bucket in the own folder first', async () => {
  const { dependencies, fetchMock, from, upload } = setup();
  await sendProductFeedback({ ...base, kind: 'image', photo: { uri: 'file:///photo.jpg', mime: 'image/jpeg', size: 10 } }, session, dependencies);
  expect(from).toHaveBeenCalledWith(FEEDBACK_BUCKET);
  const path = `${session.user.id}/33333333-3333-4333-8333-333333333333.jpg`;
  expect(upload.mock.calls[0][0]).toBe(path);
  expect(upload.mock.calls[0][2]).toMatchObject({ contentType: 'image/jpeg', upsert: false });
  const rpc = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
  expect(JSON.parse(String(rpc[1].body)).p_photo_path).toBe(path);
});

test('offer ended needs no text, other kinds need text, a suggestion or a photo', () => {
  expect(feedbackProblem({ ...base, kind: 'offer_ended', observationId: OBSERVATION }, TODAY)).toBeUndefined();
  expect(feedbackProblem({ ...base, kind: 'name' }, TODAY)).toMatch(/Beschreibe/);
  expect(feedbackProblem({ ...base, kind: 'name', suggestedText: 'Kerrygold' }, TODAY)).toBeUndefined();
  expect(feedbackProblem({ ...base, kind: 'offer_end_date' }, TODAY)).toMatch(/bis wann/);
  expect(feedbackProblem({ ...base, kind: 'offer_end_date', suggestedDate: '2026-12-13' }, TODAY)).toBeUndefined();
  expect(feedbackProblem({ ...base, kind: 'offer_end_date', suggestedDate: '2027-06-01' }, TODAY)).toMatch(/zu weit/);
  expect(feedbackProblem({ ...base, suggestedPrice: 0 }, TODAY)).toMatch(/Preis/);
});

test('ids that are not UUIDs (demo products) are not sent as references', () => {
  const body = feedbackBody({ ...base, productRef: 'milch-demo', articleId: 'milch-demo', observationId: 'x', gtin: '12', message: 'Hallo' });
  expect(body).toEqual({ p_kind: 'price', p_product_ref: 'milch-demo', p_product_name: 'Butter 250 g', p_message: 'Hallo' });
});

test('server errors become friendly German texts', async () => {
  expect(feedbackErrorMessage(400, 'rate_limited')).toMatch(/später/);
  expect(feedbackErrorMessage(400, 'duplicate')).toMatch(/schon gesendet/);
  expect(feedbackErrorMessage(400, 'invalid_field:suggested_price')).toBe('Bitte prüfe das Feld „Preis“.');
  expect(feedbackErrorMessage(401)).toMatch(/melde dich an/);
  const { dependencies } = setup(response(400, { code: 'P0001', message: 'duplicate' }));
  expect(await sendProductFeedback({ ...base, message: 'x' }, session, dependencies))
    .toEqual({ status: 'error', message: feedbackErrorMessage(400, 'duplicate') });
});

test('anonymous or missing sessions never reach the server', async () => {
  const { dependencies, fetchMock } = setup();
  const anonymous = { ...session, user: { ...session.user, is_anonymous: true } } as Session;
  expect((await sendProductFeedback({ ...base, message: 'x' }, anonymous, dependencies)).status).toBe('error');
  expect((await sendProductFeedback({ ...base, message: 'x' }, null, dependencies)).status).toBe('error');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('German dates without a year use the current year', () => {
  expect(parseGermanDate('13.12.', TODAY)).toBe('2026-12-13');
  expect(parseGermanDate('2.1.2027', TODAY)).toBe('2027-01-02');
  expect(parseGermanDate('31.11.', TODAY)).toBeUndefined();
  expect(parseGermanDate('morgen', TODAY)).toBeUndefined();
});
