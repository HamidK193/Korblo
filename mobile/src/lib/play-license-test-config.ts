import Constants, { ExecutionEnvironment } from 'expo-constants';
import { NativeModules, Platform } from 'react-native';

export const sandboxSdkKey = process.env.EXPO_PUBLIC_PLAY_SANDBOX_ANDROID_KEY;
export const sandboxAppUserId = process.env.EXPO_PUBLIC_PLAY_SANDBOX_APP_USER_ID ?? '';

export const PLAY_LICENSE_TEST_CONFIGURED = Boolean(Platform.OS === 'android'
  && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  && NativeModules.RNPurchases && sandboxSdkKey?.startsWith('goog_') && /^korblo-play-sandbox-\d+$/.test(sandboxAppUserId));
