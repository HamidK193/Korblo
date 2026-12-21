import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { LoginPanel } from '@/components/login-panel';
import { ReceiptReview } from '@/components/receipt-review';
import { PrimaryButton, SecondaryButton } from '@/components/settings';
import { EmptyState } from '@/components/system-states';
import { AppText, Icon, IconBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { useAndroidInsets } from '@/lib/android-insets';
import { recognizeReceipt, receiptOcrAvailability } from '@/lib/receipt-ocr';
import {
  isReceiptSession, previewReceipt, type ReceiptPhoto, type ReceiptPreview,
} from '@/lib/receipts';
import { MAX_PHOTO_BYTES } from '@/lib/reports';
import { useFamily } from '@/state/family-state';

// Kassenbon scannen: Foto → Texterkennung auf dem Gerät → Prüfen auf dem Server → Bestätigen → Senden.
// Ablauf und Server-Vertrag: docs/KASSENBON.md.
type Phase = 'start' | 'reading' | 'read' | 'checking' | 'review' | 'done';

function Header() {
  const router = useRouter();
  const { t } = useLanguage();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
      <AppText weight="extrabold" size={24} style={{ flex: 1 }}>
        {t('profile.scanReceipt')}
      </AppText>
      <Pressable
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        hitSlop={10}
        style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.tile, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={18} color={Colors.text} />
      </Pressable>
    </View>
  );
}

function Busy({ text }: { text: string }) {
  return (
    <View style={{ alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.six }}>
      <ActivityIndicator size="large" color={Colors.primary} />
      <AppText size={15} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
        {text}
      </AppText>
    </View>
  );
}

export default function ReceiptScanScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const insets = useAndroidInsets();
  const { session } = useFamily();
  const signedIn = isReceiptSession(session);
  const availability = receiptOcrAvailability();
  const [phase, setPhase] = useState<Phase>('start');
  const [photo, setPhoto] = useState<ReceiptPhoto>();
  const [lines, setLines] = useState<string[]>([]);
  const [showLines, setShowLines] = useState(false);
  const [preview, setPreview] = useState<ReceiptPreview>();
  const [error, setError] = useState<string>();

  const restart = () => {
    setPhase('start');
    setPhoto(undefined);
    setLines([]);
    setPreview(undefined);
    setShowLines(false);
    setError(undefined);
  };

  const pickPhoto = async (source: 'camera' | 'library') => {
    setError(undefined);
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError(t('receipt.cameraDenied'));
          return;
        }
      }
      // Zuschneiden nur auf Android (iOS schneidet quadratisch zu, das passt nicht zu langen Bons).
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: Platform.OS === 'android' };
      const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.canceled ? undefined : result.assets[0];
      if (!asset) return;
      const mime = asset.mimeType ?? 'image/jpeg';
      if (mime !== 'image/jpeg' && mime !== 'image/png' && mime !== 'image/webp') {
        setError(t('receipt.photoTypes'));
        return;
      }
      if (asset.fileSize !== undefined && asset.fileSize > MAX_PHOTO_BYTES) {
        setError(t('receipt.photoSize'));
        return;
      }
      const picked: ReceiptPhoto = { uri: asset.uri, mime, size: asset.fileSize };
      setPhoto(picked);
      setPhase('reading');
      const ocr = await recognizeReceipt(picked.uri);
      if (ocr.status === 'ok') {
        setLines(ocr.lines);
        setPhase('read');
      } else {
        setError(ocr.status === 'unavailable'
          ? t('receipt.installedOnly') + '.'
          : t('receipt.readFailed'));
        setPhase('start');
      }
    } catch {
      setError(t('receipt.openFailed'));
      setPhase('start');
    }
  };

  const check = async () => {
    setError(undefined);
    setPhase('checking');
    const result = await previewReceipt(lines, null, session, { t });
    if (result.status === 'ok') {
      setPreview(result.preview);
      setPhase('review');
    } else {
      setError(result.status === 'not_available' ? t('receipt.checkUnavailable') : result.message);
      setPhase('read');
    }
  };

  let content: React.ReactNode;
  if (phase === 'done') {
    content = (
      <View style={{ alignItems: 'center', gap: Spacing.four, paddingTop: Spacing.five }}>
        <IconBadge name={{ ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' }} size={72} />
        <AppText weight="extrabold" size={22} style={{ textAlign: 'center' }}>
          {t('receipt.success')}
        </AppText>
        <AppText size={14} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
          {t('receipt.afterSend')}
        </AppText>
        <PrimaryButton label={t('common.done')} onPress={() => router.back()} />
        <SecondaryButton label={t('receipt.scanAnother')} onPress={restart} />
      </View>
    );
  } else if (availability !== 'available') {
    content = (
      <EmptyState
        icon={{ ios: 'doc.text.viewfinder', android: 'document_scanner', web: 'document_scanner' }}
        title={t('receipt.installedOnly')}
        text={availability === 'expo_go'
          ? t('receipt.expoGo')
          : t('receipt.onPhone')}>
        <SecondaryButton label={t('common.back')} onPress={() => router.back()} />
      </EmptyState>
    );
  } else if (!signedIn) {
    content = (
      <View style={{ gap: Spacing.three }}>
        <AppText size={14} color={Colors.textSecondary}>
          {t('receipt.signIn')}
        </AppText>
        <LoginPanel />
      </View>
    );
  } else if (phase === 'reading') {
    content = <Busy text={t('receipt.reading')} />;
  } else if (phase === 'checking') {
    content = <Busy text={t('receipt.checking')} />;
  } else if (phase === 'review' && preview && photo) {
    content = preview.items.length ? (
      <ReceiptReview preview={preview} lines={lines} photo={photo} session={session} onSent={() => setPhase('done')} onRetake={restart} />
    ) : (
      <EmptyState title={t('receipt.noItems')} text={t('receipt.noItemsHelp')}>
        <SecondaryButton label={t('receipt.retake')} onPress={restart} />
      </EmptyState>
    );
  } else if (phase === 'read' && photo) {
    content = (
      <View style={{ gap: Spacing.four }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
          <Image source={photo.uri} style={{ width: 72, height: 96, borderRadius: Radius.medium }} contentFit="cover" accessibilityLabel={t('receipt.photo')} />
          <View style={{ flex: 1, gap: Spacing.one }}>
            <AppText weight="bold" size={17}>
              {lines.length === 1 ? t('receipt.linesOne') : t('receipt.linesMany', { count: lines.length })}
            </AppText>
            {lines.length ? (
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: showLines }} onPress={() => setShowLines(!showLines)} style={{ minHeight: TOUCH, justifyContent: 'center' }}>
                <AppText weight="bold" size={14} color={Colors.primary}>
                  {showLines ? t('receipt.hideText') : t('receipt.showText')}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
        {showLines ? (
          <View style={{ backgroundColor: Colors.tile, borderRadius: Radius.medium, padding: Inset.compact, gap: 2 }}>
            {lines.map((line, index) => (
              <AppText key={`${index}-${line}`} size={12}>
                {line}
              </AppText>
            ))}
          </View>
        ) : null}
        {lines.length ? (
          <>
            <PrimaryButton label={t('receipt.check')} onPress={check} />
            <View style={{ flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' }}>
              <Icon name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} size={13} color={Colors.textSecondary} />
              <AppText size={12} color={Colors.textSecondary} style={{ flex: 1 }}>
                {t('receipt.consent')}
              </AppText>
            </View>
          </>
        ) : (
          <AppText size={14} color={Colors.danger}>
            {t('receipt.noText')}
          </AppText>
        )}
        <SecondaryButton label={t('receipt.retake')} onPress={restart} />
      </View>
    );
  } else {
    content = (
      <View style={{ gap: Spacing.four }}>
        <AppText size={15} color={Colors.textSecondary}>
          {t('receipt.intro')}
        </AppText>
        <View style={{ flexDirection: 'row', gap: Spacing.two }}>
          {(['camera', 'library'] as const).map((source) => (
            <Pressable
              key={source}
              accessibilityRole="button"
              onPress={() => pickPhoto(source)}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two, paddingVertical: Inset.buttonV, borderRadius: Radius.medium, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card }}>
              <Icon
                name={source === 'camera' ? { ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' } : { ios: 'photo.on.rectangle', android: 'photo_library', web: 'photo_library' }}
                size={18}
                color={Colors.text}
              />
              <AppText weight="bold" size={15}>
                {source === 'camera' ? t('receipt.take') : t('receipt.choose')}
              </AppText>
            </Pressable>
          ))}
        </View>
        <AppText size={12} color={Colors.textSecondary}>
          {t('receipt.photoHint')}
        </AppText>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: Colors.background }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: Spacing.four, paddingTop: Spacing.five + insets.top, paddingBottom: Spacing.six + insets.bottom, gap: Spacing.five }}>
      <Header />
      {content}
      {error && phase !== 'review' ? (
        <AppText size={13} color={Colors.danger}>
          {error}
        </AppText>
      ) : null}
    </ScrollView>
  );
}
