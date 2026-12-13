import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { actionButtonColors, openAppSettings, PrimaryButton, SecondaryButton } from '@/components/settings';
import { EmptyState } from '@/components/system-states';
import { AppText, AppTextInput, Icon } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { catalogProducts, products, rememberCatalogProducts } from '@/data/products';
import { loadCatalogPage } from '@/lib/catalog';
import { useAppState } from '@/state/app-state';

// UPC-A (12 Stellen) entspricht EAN-13 mit fuehrender Null.
function normalizeGtin(code: string): string {
  const digits = code.replace(/\D/g, '');
  return digits.length === 12 ? `0${digits}` : digits;
}

function CloseButton() {
  return (
    <Pressable
      onPress={() => router.back()}
      accessibilityRole="button"
      accessibilityLabel="Scanner schließen"
      hitSlop={10}
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={18} color="#FFFFFF" />
    </Pressable>
  );
}

export default function ScannerScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const { addRecentSearch } = useAppState();
  const [failure, setFailure] = useState<{ gtin: string; unavailable: boolean }>();
  const [checking, setChecking] = useState(false);
  const [manual, setManual] = useState('');
  const activeLookup = useRef<AbortController | null>(null);

  useEffect(() => () => activeLookup.current?.abort(), []);

  const lookUp = async (code: string) => {
    const gtin = normalizeGtin(code);
    if (activeLookup.current || ![8, 13].includes(gtin.length)) return;
    const controller = new AbortController();
    activeLookup.current = controller;
    setChecking(true);
    try {
      const local = products.find((item) => item.gtin === gtin) ?? catalogProducts.find((item) => item.gtin === gtin);
      const product = local ?? (await loadCatalogPage(gtin, undefined, undefined, controller.signal)).items.find((item) => item.gtin === gtin);
      if (controller.signal.aborted) return;
      if (!product) {
        setFailure({ gtin, unavailable: false });
        return;
      }
      if (!local) rememberCatalogProducts([product]);
      addRecentSearch(product.name);
      router.replace({ pathname: '/produkt/[id]', params: { id: product.id } });
    } catch {
      if (!controller.signal.aborted) setFailure({ gtin, unavailable: true });
    } finally {
      if (!controller.signal.aborted) {
        activeLookup.current = null;
        setChecking(false);
      }
    }
  };

  if (failure) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background, padding: Spacing.five, justifyContent: 'center' }}>
        <EmptyState
          title={failure.unavailable ? 'Katalog gerade nicht erreichbar' : 'Artikel nicht gefunden'}
          text={`Du kannst den Barcode ${failure.gtin} erneut scannen oder nach dem Produktnamen suchen.`}>
          <View style={{ alignSelf: 'stretch', gap: Spacing.two, marginTop: Spacing.three }}>
            <PrimaryButton label="Erneut scannen" onPress={() => setFailure(undefined)} />
            <SecondaryButton label="Nach Namen suchen" onPress={() => router.dismissTo({ pathname: '/suche', params: { focus: String(Date.now()) } })} />
          </View>
        </EmptyState>
      </SafeAreaView>
    );
  }

  if (!permission) {
    return <View style={{ flex: 1, backgroundColor: '#000' }} />;
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background, padding: Spacing.five, justifyContent: 'center', gap: Spacing.four }}>
        <View style={{ alignItems: 'center', gap: Spacing.three }}>
          <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: Colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={{ ios: 'barcode.viewfinder', android: 'barcode_scanner', web: 'barcode_scanner' }} size={44} color={Colors.primary} />
          </View>
          <AppText weight="extrabold" size={24} style={{ textAlign: 'center' }}>
            Barcode scannen
          </AppText>
          <AppText size={15} color={Colors.textSecondary} style={{ textAlign: 'center', lineHeight: 21 }}>
            Halte die Kamera auf den Strichcode einer Verpackung. Korblo sucht den Artikel im Katalog.
          </AppText>
        </View>
        {permission.canAskAgain ? (
          <PrimaryButton label="Kamera erlauben" onPress={requestPermission} />
        ) : (
          <View style={{ gap: Spacing.two }}>
            <AppText size={14} color={Colors.warningText} style={{ textAlign: 'center' }}>
              Die Kamera ist für Korblo gesperrt. Du kannst sie in den Einstellungen deines Handys freigeben oder den Barcode unten eintippen.
            </AppText>
            <SecondaryButton label="Einstellungen öffnen" onPress={openAppSettings} />
          </View>
        )}
        <ManualEntry value={manual} onChange={setManual} onSubmit={() => void lookUp(manual)} busy={checking} />
        <SecondaryButton label="Abbrechen" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={checking ? undefined : (result: BarcodeScanningResult) => void lookUp(result.data)}
      />
      {/* Ueberlagerung: Schliessen, Sucher-Rahmen und manuelle Eingabe */}
      <SafeAreaView style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'space-between' }} pointerEvents="box-none">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: Spacing.four }}>
          <AppText weight="bold" size={17} color="#FFFFFF">
            Barcode scannen
          </AppText>
          <CloseButton />
        </View>
        <View style={{ alignItems: 'center' }} pointerEvents="none">
          <View style={{ width: '78%', aspectRatio: 1.6, borderRadius: Radius.large, borderWidth: 3, borderColor: '#FFFFFF' }} />
          <AppText weight="semibold" size={14} color="#FFFFFF" style={{ marginTop: Spacing.three }}>
            {checking ? 'Artikel wird gesucht …' : 'Strichcode in den Rahmen halten'}
          </AppText>
        </View>
        <KeyboardAvoidingView behavior="padding">
          <View style={{ margin: Spacing.four, backgroundColor: Colors.background, borderRadius: Radius.large, padding: Inset.card, gap: Spacing.two }}>
            <ManualEntry value={manual} onChange={setManual} onSubmit={() => void lookUp(manual)} busy={checking} />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

function ManualEntry({ value, onChange, onSubmit, busy }: { value: string; onChange: (value: string) => void; onSubmit: () => void; busy: boolean }) {
  const valid = !busy && [8, 12, 13].includes(value.length);
  return (
    <View style={{ gap: Spacing.two }}>
      <AppText weight="semibold" size={13} color={Colors.textSecondary}>
        Barcode lässt sich nicht scannen? Zahlen eintippen:
      </AppText>
      <View style={{ flexDirection: 'row', gap: Spacing.two }}>
        <AppTextInput
          accessibilityLabel="Barcode-Nummer"
          value={value}
          onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 13))}
          keyboardType="number-pad"
          placeholder="z. B. 4008400401621"
          placeholderTextColor={Colors.textSecondary}
          onSubmitEditing={() => valid && onSubmit()}
          style={{
            flex: 1,
            minHeight: Math.max(46, TOUCH),
            borderWidth: 1,
            borderColor: Colors.border,
            borderRadius: Radius.medium,
            paddingHorizontal: Inset.compact,
            fontSize: 16,
            color: Colors.text,
            backgroundColor: Colors.card,
          }}
        />
        <Pressable
          onPress={onSubmit}
          disabled={!valid}
          accessibilityRole="button"
          accessibilityState={{ disabled: !valid }}
          style={({ pressed }) => ({
            minHeight: Math.max(46, TOUCH),
            paddingHorizontal: Inset.card,
            borderRadius: Radius.medium,
            borderWidth: 1,
            justifyContent: 'center',
            borderColor: actionButtonColors(!valid, pressed).borderColor,
            backgroundColor: actionButtonColors(!valid, pressed).backgroundColor,
          })}>
          <AppText weight="bold" size={14} color={actionButtonColors(!valid).text}>
            {busy ? 'Suche …' : 'Suchen'}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}
