import { joinHousehold } from '@/lib/family';

const mockGetSession = jest.fn();
const mockRpc = jest.fn();
const mockRunRequest = jest.fn();
const mockSetHeader = jest.fn();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getSession: () => mockGetSession() },
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockRpc.mockReturnValue({ setHeader: mockSetHeader, then: mockRunRequest });
  mockRunRequest.mockImplementation((resolve) => resolve({ data: 'group', error: null }));
  mockGetSession.mockResolvedValue({
    data: { session: { user: { id: 'alice' }, access_token: 'fixture-access-token' } }, error: null,
  });
});

test('automatic joining binds the existing authenticated RPC to the intended account', async () => {
  await expect(joinHousehold('ABCD2345', 'Anna', 'alice')).resolves.toBe('group');
  expect(mockRpc).toHaveBeenCalledWith('join_household', { p_code: 'ABCD2345', p_display_name: 'Anna' });
  expect(mockSetHeader).toHaveBeenCalledWith('Authorization', 'Bearer fixture-access-token');
  expect(mockRunRequest).toHaveBeenCalledTimes(1);
});

test.each([null, { user: { id: 'bob' } }, { user: { id: 'alice', is_anonymous: true } }])(
  'automatic joining cannot send an invite for a missing, different or anonymous session (%j)',
  async (session) => {
    mockGetSession.mockResolvedValue({ data: { session }, error: null });
    await expect(joinHousehold('ABCD2345', 'Anna', 'alice')).rejects.toThrow('not authenticated');
    expect(mockSetHeader).not.toHaveBeenCalled();
    expect(mockRunRequest).not.toHaveBeenCalled();
  },
);

test('the existing manual join uses the normal Supabase auth path', async () => {
  await expect(joinHousehold('ABCD2345', 'Anna')).resolves.toBe('group');
  expect(mockGetSession).not.toHaveBeenCalled();
  expect(mockRunRequest).toHaveBeenCalledTimes(1);
});
