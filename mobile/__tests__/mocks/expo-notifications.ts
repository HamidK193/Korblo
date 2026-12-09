// expo-notifications für Jest (nur was die App nutzt). Eingebunden in jest.setup.cjs; Tests steuern die
// Erlaubnis über jest.requireMock<typeof import('./mocks/expo-notifications')>('expo-notifications').mockNotifications.
type Status = 'granted' | 'undetermined' | 'denied';
type Permission = { status: Status; granted: boolean; canAskAgain: boolean; expires: 'never' };

export const AndroidImportance = { UNKNOWN: 0, UNSPECIFIED: 1, NONE: 2, MIN: 3, LOW: 4, DEFAULT: 5, HIGH: 6, MAX: 7 };

function permission(status: Status, canAskAgain = true): Permission {
  return { status, granted: status === 'granted', canAskAgain, expires: 'never' };
}

const state = { current: permission('undetermined'), afterRequest: permission('granted') };

export const getPermissionsAsync = jest.fn(async () => state.current);
export const requestPermissionsAsync = jest.fn(async () => {
  state.current = state.afterRequest;
  return state.current;
});
export const setNotificationChannelAsync = jest.fn(async () => null);
export const scheduleNotificationAsync = jest.fn(async (request: { identifier?: string }) => request.identifier ?? 'mitteilung');
export const setNotificationHandler = jest.fn();
export const addNotificationResponseReceivedListener = jest.fn(() => ({ remove: jest.fn() }));
export const getLastNotificationResponse = jest.fn((): unknown => null);
export const clearLastNotificationResponse = jest.fn();
export const getExpoPushTokenAsync = jest.fn(async () => ({ type: 'expo', data: 'ExponentPushToken[test-token-123]' }));

export const mockNotifications = {
  // Erlaubnis jetzt und nach einer Abfrage (Antwort im Dialog).
  setPermission(status: Status, { canAskAgain = true, afterRequest = status === 'undetermined' ? 'granted' : status }: { canAskAgain?: boolean; afterRequest?: Status } = {}) {
    state.current = permission(status, canAskAgain);
    state.afterRequest = permission(afterRequest, afterRequest !== 'denied');
  },
  reset() {
    state.current = permission('undetermined');
    state.afterRequest = permission('granted');
    for (const fn of [getPermissionsAsync, requestPermissionsAsync, setNotificationChannelAsync, scheduleNotificationAsync,
      setNotificationHandler, addNotificationResponseReceivedListener, getLastNotificationResponse, clearLastNotificationResponse, getExpoPushTokenAsync]) {
      fn.mockClear();
    }
  },
};
