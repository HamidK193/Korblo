import type { Session } from '@supabase/supabase-js';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { useEffect, useState } from 'react';

import { PLAY_LICENSE_TEST_CONFIGURED } from '@/lib/play-license-test-config';
import { supabase } from '@/lib/supabase';

const testerEmailDigest = process.env.EXPO_PUBLIC_PLAY_SANDBOX_TESTER_EMAIL_SHA256 ?? '';
export const PLAY_LICENSE_TEST_IN_APP = PLAY_LICENSE_TEST_CONFIGURED && /^[a-f0-9]{64}$/.test(testerEmailDigest);

/** Use the verified server identity. A remembered session alone does not open the checkout. */
export async function playLicenseTestAllowed(session: Session | null): Promise<boolean> {
  if (!PLAY_LICENSE_TEST_IN_APP || !supabase || !session || session.user.is_anonymous) return false;
  try {
    const { data: { user }, error } = await supabase.auth.getUser(session.access_token);
    if (error || !user?.email_confirmed_at || !user.email || user.is_anonymous || user.id !== session.user.id) return false;
    const email = user.email.trim().toLowerCase();
    if (await digestStringAsync(CryptoDigestAlgorithm.SHA256, email) !== testerEmailDigest) return false;
    const { data, error: sessionError } = await supabase.auth.getSession();
    const current = data.session?.user;
    return !sessionError && current?.id === user.id && current.email?.trim().toLowerCase() === email;
  } catch {
    return false;
  }
}

export function usePlayLicenseTestAccess(session: Session | null): 'checking' | 'allowed' | 'denied' {
  const [checked, setChecked] = useState<{ session: Session; allowed: boolean } | null>(null);
  useEffect(() => {
    if (!PLAY_LICENSE_TEST_IN_APP || !session) return;
    let active = true;
    void playLicenseTestAllowed(session).then((allowed) => {
      if (active) setChecked({ session, allowed });
    });
    return () => { active = false; };
  }, [session]);
  if (!PLAY_LICENSE_TEST_IN_APP || !session) return 'denied';
  if (checked?.session !== session) return 'checking';
  return checked.allowed ? 'allowed' : 'denied';
}
