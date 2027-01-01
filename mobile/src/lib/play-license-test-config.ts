import Constants, { ExecutionEnvironment } from 'expo-constants';
import { NativeModules, Platform } from 'react-native';

const sdkKey = process.env.EXPO_PUBLIC_PLAY_SANDBOX_ANDROID_KEY;
const appUserId = process.env.EXPO_PUBLIC_PLAY_SANDBOX_APP_USER_ID ?? '';

export const PLAY_LICENSE_TEST_CONFIGURED = Boolean(Platform.OS === 'android'
  && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  && NativeModules.RNPurchases && sdkKey?.startsWith('goog_') && /^korblo-play-sandbox-\d+$/.test(appUserId));
