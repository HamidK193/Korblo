import type { Session } from '@supabase/supabase-js';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { loadHouseholdLimits } from '@/lib/family';
import { activeOfferCampaign, offerCampaignWindow } from '@/lib/offer-ad';
import { loadPlusStatus, NO_PLUS } from '@/lib/plus';
import { PlusProvider, usePlus } from '@/state/plus-state';

const account = (id: string, token: string) => ({ user: { id }, access_token: token }) as Session;
const first = account('a', 'session-a-first');
const second = account('b', 'session-b');
const again = account('a', 'session-a-second');
const paid = { active: true, source: 'abo', until: '2999-01-01T00:00:00Z' };
const mockFamily: { authReady: boolean; session: Session | null } = { authReady: true, session: first };
const mockResponse = jest.fn<Promise<{ data: unknown; error: unknown }>, [string, string]>();
const mockGetSession = jest.fn();
jest.mock('@/state/family-state', () => ({ useFamily: () => mockFamily }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getSession: () => mockGetSession() },
    rpc: (name: string) => ({ setHeader: (_header: string, bearer: string) => mockResponse(name, bearer) }),
  },
}));

beforeEach(() => {
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true, writable: true });
  jest.clearAllMocks();
  mockFamily.session = first;
  mockFamily.authReady = true;
  mockResponse.mockReset();
  mockGetSession.mockReset();
});
afterEach(() => jest.restoreAllMocks());

test.each([
  null, { active: false }, { active: false, source: 'abo', until: null },
  { active: true, source: 'abo', until: null }, { active: true, source: 'freigabe', until: '2000-01-01T00:00:00Z' },
  { active: true, source: 'testphase', until: null },
])('does not confirm ad access for an ambiguous or active Plus response %j', async (data) => {
  mockResponse.mockResolvedValue({ data, error: null });
  expect((await loadPlusStatus(first)).confirmedNoPlus).toBe(false);
});

test('confirms an explicit inactive response or an authenticated client with no saved session', async () => {
  mockResponse.mockResolvedValue({ data: NO_PLUS, error: null });
  expect((await loadPlusStatus(first)).confirmedNoPlus).toBe(true);
  expect(mockResponse).toHaveBeenCalledWith('my_plus', 'Bearer session-a-first');
  mockGetSession.mockResolvedValueOnce({ data: { session: null }, error: new Error('unavailable') });
  await expect(loadPlusStatus(null)).rejects.toThrow('unavailable');
  mockGetSession.mockResolvedValueOnce({ data: { session: first }, error: null });
  expect((await loadPlusStatus(null)).confirmedNoPlus).toBe(false);
  mockGetSession.mockResolvedValueOnce({ data: { session: null }, error: null });
  expect((await loadPlusStatus(null)).confirmedNoPlus).toBe(true);
});

test('refresh closes ad access immediately and discards a late inactive response', async () => {
  mockResponse.mockResolvedValue({ data: NO_PLUS, error: null });
  const { result } = await renderHook(usePlus, { wrapper: PlusProvider });
  await waitFor(() => expect(result.current.confirmedNoPlus).toBe(true));

  let finishOld!: (value: { data: unknown; error: null }) => void;
  mockResponse.mockImplementationOnce(() => new Promise((resolve) => { finishOld = resolve; }))
    .mockResolvedValueOnce({ data: paid, error: null });
  await act(async () => { void result.current.refresh(); });
  expect(result.current.confirmedNoPlus).toBe(false);
  await act(async () => { await result.current.refresh(); });
  await act(async () => { finishOld({ data: NO_PLUS, error: null }); });
  expect(result.current.active).toBe(true);
  expect(result.current.confirmedNoPlus).toBe(false);

  mockResponse.mockResolvedValueOnce({ data: null, error: new Error('offline') });
  await act(async () => { await result.current.refresh(); });
  expect(result.current.active).toBe(true);
  expect(result.current.confirmedNoPlus).toBe(false);
  await act(async () => { await result.current.refresh(); });
  expect(result.current.confirmedNoPlus).toBe(true);
});

test('requires a new confirmation after switching A → B → A', async () => {
  let finishFirst!: (value: { data: unknown; error: null }) => void;
  mockResponse.mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }));
  const wrapper = ({ children }: { children: ReactNode }) => <PlusProvider>{children}</PlusProvider>;
  const { result, rerender } = await renderHook(usePlus, { wrapper });
  expect(result.current.confirmedNoPlus).toBe(false);

  mockResponse.mockResolvedValueOnce({ data: NO_PLUS, error: null });
  mockFamily.session = second;
  await rerender();
  expect(result.current.confirmedNoPlus).toBe(true);

  let finishAgain!: (value: { data: unknown; error: null }) => void;
  mockResponse.mockImplementationOnce(() => new Promise((resolve) => { finishAgain = resolve; }));
  mockFamily.session = again;
  await rerender();
  await act(async () => { finishFirst({ data: NO_PLUS, error: null }); });
  expect(result.current.confirmedNoPlus).toBe(false);
  await act(async () => { finishAgain({ data: paid, error: null }); });
  expect(result.current.active).toBe(true);
  expect(result.current.confirmedNoPlus).toBe(false);
});

test('invalidates a free result on background and checks for a new grant on return', async () => {
  let change: ((state: AppStateStatus) => void) | undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((kind, listener) => {
    if (kind === 'change') change = listener as typeof change;
    return { remove: jest.fn() };
  });
  mockResponse.mockResolvedValue({ data: NO_PLUS, error: null });
  const { result } = await renderHook(usePlus, { wrapper: PlusProvider });
  await waitFor(() => expect(result.current.confirmedNoPlus).toBe(true));

  await act(async () => { change?.('background'); });
  expect(result.current.confirmedNoPlus).toBe(false);
  await act(async () => { await result.current.refresh(); });
  expect(result.current.confirmedNoPlus).toBe(false);

  mockResponse.mockResolvedValueOnce({ data: { active: true, source: 'freigabe', until: null }, error: null });
  await act(async () => { change?.('active'); });
  expect(result.current.active).toBe(true);
  expect(result.current.confirmedNoPlus).toBe(false);
});

test('only accepts an explicit no-Plus result for every row of the group RPC', async () => {
  mockResponse.mockResolvedValueOnce({ data: null, error: null })
    .mockResolvedValueOnce({ data: [], error: new Error('unavailable') })
    .mockResolvedValueOnce({ data: [{ household_id: 'a', plus: null }], error: null })
    .mockResolvedValueOnce({ data: [{ household_id: 'a', plus: true }], error: null })
    .mockResolvedValueOnce({ data: [{ household_id: 'a', plus: false }], error: null })
    .mockResolvedValueOnce({ data: [], error: null });
  for (const expected of [false, undefined, false, false, true, true]) {
    expect((await loadHouseholdLimits('fixture'))?.allWithoutPlus).toBe(expected);
  }
  expect(mockResponse).toHaveBeenCalledWith('my_household_limits', 'Bearer fixture');
});

test('accepts only enabled and valid campaigns and applies an exclusive end', () => {
  const example = {
    id: 'test-angebot', advertiser: 'Beispielanbieter', message: 'Testtext', enabled: true,
    startsAtUtc: '2027-01-01T12:00:00Z', endsAtUtc: '2027-01-02T12:00:00Z',
  };
  const window = offerCampaignWindow(example);
  expect(activeOfferCampaign(window, Date.parse(example.startsAtUtc) - 1)).toBeNull();
  expect(activeOfferCampaign(window, Date.parse(example.startsAtUtc))?.id).toBe(example.id);
  expect(activeOfferCampaign(window, Date.parse(example.endsAtUtc))).toBeNull();
  expect(offerCampaignWindow(null)).toBeNull();
  expect(offerCampaignWindow({ ...example, enabled: false })).toBeNull();
  expect(offerCampaignWindow({ ...example, startsAtUtc: '2026-02-31T12:00:00Z' })).toBeNull();
  expect(offerCampaignWindow({ ...example, startsAtUtc: example.endsAtUtc })).toBeNull();
});
