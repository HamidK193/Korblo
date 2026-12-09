import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { notificationPermission, requestNotificationPermission } from '@/lib/alarm-notifications';
import { supabase } from '@/lib/supabase';

// Push für Preisalarme (vorbereitet, docs/PREISALARME.md): Expo-Push-Token im Konto anmelden
// (register_push_token, Plattform 'expo'). Der Server verschickt erst, wenn KORBLO_PUSH_ENABLED=1.
// Nach der Erlaubnis fragt Korblo erst beim ersten Preisalarm, nie beim Start.
// Ohne Push-Möglichkeit (Expo Go, Web, keine EAS-projectId, kein Server) passiert nichts.

export type PushEnvironment = {
  platform: string;
  expoGo: boolean;
  projectId?: string;
  server: boolean;
  hasTokenApi: boolean;
};

export type PushResult = 'registered' | 'unavailable' | 'denied' | 'failed';

function projectIdFromConfig(): string | undefined {
  const fromExtra = (Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined)?.eas?.projectId;
  const fromEas = (Constants as { easConfig?: { projectId?: unknown } }).easConfig?.projectId;
  const id = typeof fromExtra === 'string' && fromExtra ? fromExtra : fromEas;
  return typeof id === 'string' && id ? id : undefined;
}

export function pushEnvironment(): PushEnvironment {
  return {
    platform: Platform.OS,
    expoGo: Constants.executionEnvironment === ExecutionEnvironment.StoreClient || Constants.appOwnership === 'expo',
    projectId: projectIdFromConfig(),
    server: supabase !== null,
    // In Tests oder ohne natives Modul fehlt die Funktion: Push bleibt dann aus.
    hasTokenApi: typeof Notifications.getExpoPushTokenAsync === 'function',
  };
}

// Push geht nur in einer eigenen App (Entwicklungs- oder Store-Build) mit EAS-projectId.
export function canUsePush(env: PushEnvironment): env is PushEnvironment & { projectId: string } {
  return (env.platform === 'android' || env.platform === 'ios') && !env.expoGo && Boolean(env.projectId) && env.server && env.hasTokenApi;
}

// `ask`: beim ersten Preisalarm nach der Erlaubnis fragen; sonst nur anmelden, wenn sie schon da ist.
export async function registerPushToken({ ask }: { ask: boolean }, env: PushEnvironment = pushEnvironment()): Promise<PushResult> {
  if (!canUsePush(env) || !supabase) return 'unavailable';
  const permission = ask ? await requestNotificationPermission() : await notificationPermission();
  if (permission !== 'granted') return 'denied';
  try {
    const token = await Notifications.getExpoPushTokenAsync({ projectId: env.projectId });
    const { error } = await supabase.rpc('register_push_token', { p_token: token.data, p_platform: 'expo' });
    if (error) throw error;
    return 'registered';
  } catch (error) {
    // z. B. ohne FCM-Zugangsdaten im Build: der Alarm bleibt in der App unter „Preisalarme“.
    console.warn('Push-Anmeldung nicht möglich', error);
    return 'failed';
  }
}
