import type { Branch } from '@/data/stores';
import { translate, type Translate } from '@/i18n/catalog';
import {
  chainForRetailerId, detectNetto, initialReceiptChoice, nearestNettoBranches, NETTO_CHAIN, previewReceipt,
  preselectedCandidate, purchaseDateProblem, parseReceiptDate, RECEIPT_RETAILER_IDS, receiptErrorMessage,
  receiptNettoMember, receiptRetailerId, receiptSubmitBody, submitReceipt, type ReceiptPreviewItem,
} from '@/lib/receipts';

type NettoCase = { name: string; lines: string[]; server: string | null; netto: boolean; member: string | null };
const nettoCases: { cases: NettoCase[] } = require('../../data/fixtures/receipt-netto-cases.json');

jest.mock('expo-crypto', () => ({ randomUUID: () => '33333333-3333-4333-8333-333333333333' }));

const session = {
  access_token: 'token',
  user: { id: '11111111-1111-4111-8111-111111111111', is_anonymous: false },
} as never;

const item: ReceiptPreviewItem = {
  position: 1, line_text: 'Butter 2 x 1,79 3,58 A', name: 'Butter', quantity: 2, unit_price: 1.79, total: 3.58,
  discount: 0.3, discount_text: 'Lidl Plus Rabatt', is_weighed: false,
  candidates: [{ article_id: 'a1', name: 'Butter', brand_name: 'Milbona', package_size: '250 g', score: 0.71, source: 'match' }],
};

function response(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, arrayBuffer: async () => new ArrayBuffer(10) } as unknown as Response;
}

test('error codes map to friendly German texts', () => {
  expect(receiptErrorMessage(400, 'login_required')).toBe('Bitte melde dich an, um einen Kassenbon zu senden.');
  expect(receiptErrorMessage(400, 'rate_limited')).toMatch(/morgen/);
  expect(receiptErrorMessage(400, 'duplicate')).toBe('Diesen Bon hast du schon gesendet. Danke!');
  expect(receiptErrorMessage(400, 'photo_required')).toBe('Bitte füge ein Foto vom Bon hinzu.');
  expect(receiptErrorMessage(400, 'photo_missing')).toBe('Das Foto ist nicht angekommen. Bitte versuche es erneut.');
  expect(receiptErrorMessage(400, 'invalid_field:purchased_on')).toMatch(/30 Tagen/);
  expect(receiptErrorMessage(400, 'invalid_field:store_id')).toBe('Bitte wähle den Markt aus.');
  expect(receiptErrorMessage(400, 'invalid_field:items')).toMatch(/mindestens eine Position/);
  expect(receiptErrorMessage(400, 'invalid_field:items.3.unit_price')).toBe('Bitte prüfe Position 3 (Preis).');
  expect(receiptErrorMessage(400, 'invalid_field:items.2')).toBe('Bitte prüfe Position 2.');
  expect(receiptErrorMessage(400, 'invalid_field:lines')).toMatch(/kein lesbarer Bontext/);
  expect(receiptErrorMessage(500, 'boom')).toMatch(/später/);
});

test('receipt error and date validation use the app language while the RPC contract stays German-market', async () => {
  const t: Translate = (key, values) => translate('tr', key, values);
  const today = new Date(2026, 11, 9);
  expect(purchaseDateProblem(parseReceiptDate('09.12.2026'), today, t)).toBeUndefined();
  expect(purchaseDateProblem(parseReceiptDate('10.12.2026'), today, t)).toBe('Satın alma tarihi gelecekte olamaz.');

  const fetchMock = jest.fn(async (_url: string, _init: RequestInit) => response(400, { message: 'invalid_field:items.3.unit_price' }));
  const result = await previewReceipt(['Butter 1,79 A'], null, session, { t, fetch: fetchMock as never, url: 'https://x.supabase.co', anonKey: 'anon' });
  expect(result).toEqual({ status: 'error', message: '3. kalemi kontrol et (Fiyat).' });
  expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({ p_lines: ['Butter 1,79 A'], p_retailer_id: null });
});

test('best candidate is preselected only when it is an alias or scores at least 0.6', () => {
  expect(preselectedCandidate(item)?.article_id).toBe('a1');
  expect(preselectedCandidate({ candidates: [{ ...item.candidates[0], score: 0.5 }] })).toBeUndefined();
  expect(preselectedCandidate({ candidates: [{ ...item.candidates[0], score: 1, source: 'alias' }] })?.article_id).toBe('a1');
  expect(preselectedCandidate({ candidates: [] })).toBeUndefined();
});

test('chains map to retailer ids', () => {
  expect(chainForRetailerId('aldi_sued')).toBe('aldi');
  expect(chainForRetailerId('netto_md')).toBe('netto');
  expect(chainForRetailerId('netto_dansk')).toBe('netto');
  expect(chainForRetailerId('dm')).toBeUndefined();
  // Eine Kachel Netto, die Firma kommt aus Bon, Netto-Frage oder Filiale.
  expect(RECEIPT_RETAILER_IDS.netto).toBe(NETTO_CHAIN);
});

describe('Netto: which company (data/fixtures/receipt-netto-cases.json, same cases on web and iPhone)', () => {
  test.each(nettoCases.cases.map((item) => [item.name, item] as const))('%s', (_name, item) => {
    const preview = { retailer_id: item.server, retailer_hint: item.server };
    const initial = initialReceiptChoice(preview, item.lines);
    expect(detectNetto(item.lines).netto || Boolean(item.server?.startsWith('netto_'))).toBe(item.netto);
    if (item.netto) {
      expect(initial).toEqual({ choice: NETTO_CHAIN, member: item.member });
    } else {
      expect(initial).toEqual({ choice: item.server, member: null });
    }
    // Wählt der Nutzer selbst Netto, gilt dieselbe Firma.
    expect(receiptNettoMember(preview, item.lines)).toBe(item.member);
  });

  test('each company is detected, a bare Netto asks', () => {
    expect(initialReceiptChoice({ retailer_id: null, retailer_hint: null }, ['NETTO', 'Marken-Discount']))
      .toEqual({ choice: NETTO_CHAIN, member: 'netto_md' });
    expect(initialReceiptChoice({ retailer_id: 'netto_dansk', retailer_hint: 'netto_dansk' }, ['NETTO ApS & Co. KG']))
      .toEqual({ choice: NETTO_CHAIN, member: 'netto_dansk' });
    expect(initialReceiptChoice({ retailer_id: null, retailer_hint: null }, ['Netto', 'Milch 1,19 A']))
      .toEqual({ choice: NETTO_CHAIN, member: null });
    expect(receiptRetailerId(NETTO_CHAIN, null)).toBe(NETTO_CHAIN);
  });

  test('a chosen store decides the company', () => {
    expect(receiptRetailerId(NETTO_CHAIN, 'netto_md', 'netto_dansk')).toBe('netto_dansk');
    expect(receiptRetailerId(NETTO_CHAIN, null, 'netto_md')).toBe('netto_md');
    expect(receiptRetailerId(NETTO_CHAIN, 'netto_dansk', null)).toBe('netto_dansk');
    expect(receiptRetailerId(NETTO_CHAIN, null, 'lidl')).toBe(NETTO_CHAIN);
    expect(receiptRetailerId('lidl', 'netto_md', 'netto_md')).toBe('lidl');
    expect(receiptRetailerId(null, null)).toBeNull();
  });

  test('nearest Netto store per company, only with a database id', () => {
    const branch = (key: string, member: string | undefined, distanceKm: number, uuid?: string): Branch => ({
      key, uuid, chainId: 'netto', member, address: key, latitude: 0, longitude: 0, distanceKm,
    });
    const nearest = nearestNettoBranches([
      branch('md-far', 'netto_md', 3, 'u1'), branch('md-near', 'netto_md', 1, 'u2'), branch('dansk-osm', 'netto_dansk', 0.5),
      branch('dansk', 'netto_dansk', 2, 'u3'), branch('open', undefined, 0.1, 'u4'),
      { ...branch('lidl', undefined, 0.2, 'u5'), chainId: 'lidl' },
    ]);
    expect(nearest.map((item) => [item.key, item.member])).toEqual([['md-near', 'netto_md'], ['dansk', 'netto_dansk']]);
  });
});

test('purchase date: German input, not in the future, at most 30 days old', () => {
  const today = new Date(2026, 11, 9);
  expect(parseReceiptDate('09.12.2026')).toBe('2026-12-09');
  expect(parseReceiptDate('9.12.26')).toBe('2026-12-09');
  expect(parseReceiptDate('31.02.2026')).toBeUndefined();
  expect(purchaseDateProblem('2026-12-09', today)).toBeUndefined();
  expect(purchaseDateProblem('2026-11-09', today)).toBeUndefined();
  expect(purchaseDateProblem('2026-11-08', today)).toMatch(/30 Tage/);
  expect(purchaseDateProblem('2026-12-10', today)).toMatch(/Zukunft/);
  expect(purchaseDateProblem(undefined, today)).toMatch(/Kaufdatum/);
});

test('submit body keeps the order, the receipt name and null for missing articles', () => {
  const body = receiptSubmitBody({
    retailerId: 'lidl', storeId: null, purchasedOn: '2026-12-09', photoPath: 'u/p.jpg',
    items: [
      { item, articleId: 'a1' },
      { item: { ...item, name: 'Bananen', line_text: 'Bananen 1,13 A', quantity: 0.756, unit_price: 1.49, discount: null, discount_text: null, is_weighed: true }, articleId: undefined },
    ],
  });
  expect(body).toEqual({
    retailer_id: 'lidl', store_id: null, purchased_on: '2026-12-09', photo_path: 'u/p.jpg',
    items: [
      { line_text: 'Butter 2 x 1,79 3,58 A', name: 'Butter', quantity: 2, unit_price: 1.79, discount: 0.3, discount_text: 'Lidl Plus Rabatt', is_weighed: false, article_id: 'a1' },
      { line_text: 'Bananen 1,13 A', name: 'Bananen', quantity: 0.756, unit_price: 1.49, is_weighed: true, article_id: null },
    ],
  });
});

test('preview posts the lines with the user token and returns the parsed preview', async () => {
  const fetchMock = jest.fn(async () => response(200, { retailer_id: 'lidl', retailer_hint: 'lidl', purchased_on: '2026-12-09', items: [item], skipped: [] }));
  const result = await previewReceipt(['Butter 1,79 A'], null, session, { fetch: fetchMock as never, url: 'https://x.supabase.co', anonKey: 'anon' });
  expect(result).toMatchObject({ status: 'ok', preview: { retailer_id: 'lidl', items: [{ name: 'Butter' }] } });
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe('https://x.supabase.co/rest/v1/rpc/receipt_preview');
  expect(JSON.parse(init.body as string)).toEqual({ p_lines: ['Butter 1,79 A'], p_retailer_id: null });
  expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token');
});

test('preview without a session or lines does not call the server', async () => {
  const fetchMock = jest.fn();
  expect(await previewReceipt(['x'], null, null, { fetch: fetchMock, url: 'u', anonKey: 'a' })).toEqual({ status: 'error', message: 'Bitte melde dich an, um einen Kassenbon zu senden.' });
  expect(await previewReceipt(['', ' '], null, session, { fetch: fetchMock, url: 'u', anonKey: 'a' })).toMatchObject({ status: 'error' });
  expect(fetchMock).not.toHaveBeenCalled();
});

test('submit uploads the photo into the own folder, then calls submit_receipt; keeps the path for a retry', async () => {
  const upload = jest.fn(async () => ({ error: null }));
  const supabase = { storage: { from: jest.fn(() => ({ upload })) } } as never;
  const fetchMock = jest.fn()
    .mockResolvedValueOnce(response(200, null)) // Foto lesen
    .mockResolvedValueOnce(response(400, { message: 'rate_limited' }))
    .mockResolvedValueOnce(response(200, 'receipt-id'));
  const draft = { retailerId: 'lidl', storeId: null, purchasedOn: '2026-12-09', photo: { uri: 'file:///bon.jpg', mime: 'image/jpeg' as const }, items: [{ item, articleId: 'a1' }] };
  const deps = { fetch: fetchMock as never, supabase, url: 'https://x.supabase.co', anonKey: 'anon' };
  const first = await submitReceipt(draft, session, deps);
  expect(first).toEqual({ status: 'error', message: 'Du hast heute schon viele Bons geschickt. Bitte versuche es morgen erneut.', photoPath: '11111111-1111-4111-8111-111111111111/33333333-3333-4333-8333-333333333333.jpg' });
  expect(upload).toHaveBeenCalledTimes(1);
  const second = await submitReceipt({ ...draft, photoPath: first.status === 'error' ? first.photoPath : undefined }, session, deps);
  expect(second).toEqual({ status: 'sent', id: 'receipt-id' });
  expect(upload).toHaveBeenCalledTimes(1);
  const body = JSON.parse((fetchMock.mock.calls[2] as unknown as [string, RequestInit])[1].body as string);
  expect(body.p_receipt.photo_path).toBe('11111111-1111-4111-8111-111111111111/33333333-3333-4333-8333-333333333333.jpg');
});

test('photo_missing forgets the uploaded path so the next try uploads again', async () => {
  const supabase = { storage: { from: () => ({ upload: async () => ({ error: null }) }) } } as never;
  const fetchMock = jest.fn(async () => response(400, { message: 'photo_missing' }));
  const result = await submitReceipt(
    { retailerId: 'lidl', purchasedOn: '2026-12-09', photo: { uri: 'f', mime: 'image/jpeg' }, photoPath: 'p.jpg', items: [{ item, articleId: 'a1' }] },
    session, { fetch: fetchMock as never, supabase, url: 'u', anonKey: 'a' },
  );
  expect(result).toEqual({ status: 'error', message: 'Das Foto ist nicht angekommen. Bitte versuche es erneut.', photoPath: undefined });
});
