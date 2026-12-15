import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';

import { AppleLogo, GoogleLogo } from '@/components/brand-logos';
import { inputStyle, PrimaryButton } from '@/components/settings';
import { AppText, AppTextInput, Icon } from '@/components/ui';
import { APPLE_BROWSER_LOGIN_READY } from '@/constants/app';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';
import {
  appleNativeAvailable,
  enabledProviders,
  signInWithApple,
  signInWithGoogle,
  type SignInResult,
  type SocialProvider,
} from '@/lib/social-auth';
import { signInErrorReason } from '@/lib/sign-in-error';
import { useFamily } from '@/state/family-state';

const CODE_LENGTH = 6;
const BUTTON_HEIGHT = 54;

// Anbieter-Knopf im Stil von „Mit … fortfahren“: gleiche Höhe und Breite für alle Wege.
function ProviderButton({ label, icon, onPress, disabled, dark }: {
  label: string; icon: ReactNode; onPress: () => void; disabled?: boolean; dark?: boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.three,
        height: BUTTON_HEIGHT,
        borderRadius: Radius.medium,
        borderWidth: 1,
        borderColor: dark ? '#000000' : Colors.border,
        backgroundColor: dark ? (pressed ? '#333333' : '#000000') : pressed ? Colors.tile : Colors.card,
        opacity: disabled ? 0.6 : 1,
      })}>
      {icon}
      <AppText weight="bold" size={16} color={dark ? '#FFFFFF' : Colors.text}>
        {label}
      </AppText>
    </Pressable>
  );
}

// Natives Apple-Feld (Pflicht-Optik von Apple), nur auf dem iPhone geladen.
function NativeAppleButton({ onPress }: { onPress: () => void }) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { AppleAuthenticationButton, AppleAuthenticationButtonStyle, AppleAuthenticationButtonType } = require('expo-apple-authentication') as typeof import('expo-apple-authentication');
  return (
    <AppleAuthenticationButton
      buttonType={AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={Radius.medium}
      style={{ height: BUTTON_HEIGHT, width: '100%' }}
      onPress={onPress}
    />
  );
}

// Anmeldung wie in gängigen Apps: erst „Anmelden oder registrieren“ mit Apple, Google oder E-Mail,
// bei E-Mail danach Adresse und Einmal-Code. Ein neues Konto entsteht bei der ersten Anmeldung.
// Wird im Konto-Sheet und beim Preis-Melden verwendet; dort nur per E-Mail-Code (emailOnly),
// weil eine Meldung eine bestätigte Adresse braucht.
// `heading={false}`, wenn die Seite selbst schon „Anmelden“ heißt (Konto), sonst stünde der Titel doppelt da.
export function LoginPanel({ emailOnly = false, heading = true }: { emailOnly?: boolean; heading?: boolean }) {
  const { available, sendCode, verifyCode } = useFamily();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'start' | 'email' | 'code'>(emailOnly ? 'email' : 'start');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [providers, setProviders] = useState<SocialProvider[]>(['google']);
  const [appleNative, setAppleNative] = useState(false);

  useEffect(() => {
    if (emailOnly) return;
    let active = true;
    void Promise.all([enabledProviders(), appleNativeAvailable()]).then(([enabled, native]) => {
      if (!active) return;
      setProviders(enabled);
      setAppleNative(native);
    });
    return () => {
      active = false;
    };
  }, [emailOnly]);

  const run = async (action: () => Promise<void>, failText: string | ((failure: unknown) => string)) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (failure) {
      setError(typeof failText === 'string' ? failText : failText(failure));
    } finally {
      setBusy(false);
    }
  };

  if (!available) {
    return (
      <AppText size={14} color={Colors.warningText} style={{ textAlign: 'center' }}>
        Anmelden ist in dieser Version nicht verfügbar (kein Server konfiguriert).
      </AppText>
    );
  }

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  // Apple auf dem iPhone nativ, sobald Supabase Apple kennt; anderswo erst, wenn der Browser-Weg eingerichtet ist.
  const showApple = providers.includes('apple') && (appleNative || (Platform.OS !== 'ios' && APPLE_BROWSER_LOGIN_READY));
  // Google und Apple mit kurzem Grund („Fehler 10“, „Fehler 400: Bad ID token“), damit ein Fehlerbild sagt, woran es liegt.
  const social = (action: () => Promise<SignInResult>, failText: string) =>
    run(
      async () => void (await action()),
      (failure) => {
        const reason = signInErrorReason(failure);
        return reason ? `${failText.replace(/\.$/, '')} (Fehler ${reason}).` : failText;
      }
    );

  return (
    <View style={{ gap: Spacing.three }}>
      {step === 'start' ? (
        <>
          <View style={{ gap: 2 }}>
            {heading ? (
              <AppText weight="extrabold" size={18} accessibilityRole="header">
                Anmelden oder registrieren
              </AppText>
            ) : null}
            <AppText size={13} color={Colors.textSecondary}>
              Neu bei Korblo? Wähle einfach einen Weg, dein Konto entsteht bei der ersten Anmeldung.
            </AppText>
          </View>
          {showApple ? (
            appleNative ? (
              <NativeAppleButton onPress={() => social(signInWithApple, 'Die Anmeldung mit Apple hat nicht geklappt.')} />
            ) : (
              <ProviderButton dark label="Mit Apple fortfahren" disabled={busy} icon={<AppleLogo size={20} />}
                onPress={() => social(signInWithApple, 'Die Anmeldung mit Apple hat nicht geklappt.')} />
            )
          ) : null}
          {providers.includes('google') ? (
            <ProviderButton label="Mit Google fortfahren" disabled={busy} icon={<GoogleLogo size={20} />}
              onPress={() => social(signInWithGoogle, 'Die Anmeldung mit Google hat nicht geklappt.')} />
          ) : null}
          <ProviderButton label="Mit E-Mail fortfahren" disabled={busy}
            icon={<Icon name={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }} size={20} color={Colors.text} />}
            onPress={() => {
              setError(undefined);
              setStep('email');
            }} />
        </>
      ) : step === 'email' ? (
        <>
          {!emailOnly ? (
            <AppText weight="extrabold" size={18} accessibilityRole="header">
              Mit E-Mail fortfahren
            </AppText>
          ) : null}
          <AppTextInput
            accessibilityLabel="E-Mail-Adresse"
            value={email}
            onChangeText={setEmail}
            placeholder="E-Mail-Adresse"
            placeholderTextColor={Colors.textSecondary}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            autoFocus={!emailOnly}
            style={inputStyle()}
          />
          <PrimaryButton
            label={busy ? 'Wird gesendet …' : 'Code per E-Mail senden'}
            disabled={!emailValid || busy}
            onPress={() =>
              run(async () => {
                await sendCode(email);
                setStep('code');
              }, 'Die E-Mail konnte nicht gesendet werden. Prüfe die Adresse oder versuch es später noch einmal.')
            }
          />
          <AppText size={12} color={Colors.textSecondary}>
            Kein Passwort nötig: Du bekommst einen Code per Mail. Ist die Adresse neu, legen wir dabei ein Konto an.
          </AppText>
          {!emailOnly ? (
            <Pressable onPress={() => { setError(undefined); setStep('start'); }} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: TOUCH, justifyContent: 'center' }}>
              <AppText weight="bold" size={14} color={Colors.primary}>
                Andere Anmeldeart wählen
              </AppText>
            </Pressable>
          ) : null}
        </>
      ) : (
        <>
          <AppText size={14} color={Colors.textSecondary}>
            Wir haben einen {CODE_LENGTH}-stelligen Code an {email.trim()} geschickt. Schau auch im Spam-Ordner nach.
          </AppText>
          <AppTextInput
            accessibilityLabel={`${CODE_LENGTH}-stelliger Code aus der E-Mail`}
            value={code}
            onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, CODE_LENGTH))}
            placeholder="123456"
            placeholderTextColor={Colors.textSecondary}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            autoFocus
            style={[inputStyle(), { fontSize: 24, letterSpacing: 6, textAlign: 'center', fontWeight: '700' }]}
          />
          <PrimaryButton
            label={busy ? 'Wird geprüft …' : 'Anmelden'}
            disabled={code.length !== CODE_LENGTH || busy}
            onPress={() => run(() => verifyCode(email, code), 'Der Code stimmt nicht oder ist abgelaufen.')}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Pressable onPress={() => setStep('email')} accessibilityRole="button" style={{ minHeight: TOUCH, justifyContent: 'center' }}>
              <AppText weight="bold" size={14} color={Colors.primary}>
                Andere Adresse
              </AppText>
            </Pressable>
            <Pressable
              disabled={busy}
              onPress={() => run(() => sendCode(email), 'Der Code konnte nicht erneut gesendet werden. Warte kurz und versuch es noch einmal.')}
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              style={{ minHeight: TOUCH, justifyContent: 'center' }}>
              <AppText weight="bold" size={14} color={Colors.primary}>
                Code erneut senden
              </AppText>
            </Pressable>
          </View>
        </>
      )}

      {busy ? <ActivityIndicator color={Colors.primary} /> : null}
      {error ? (
        <AppText size={13} color={Colors.danger} style={{ textAlign: 'center' }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
