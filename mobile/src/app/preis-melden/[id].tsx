import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { LoginPanel } from '@/components/login-panel';
import { ProductImage } from '@/components/product-image';
import { PrimaryButton } from '@/components/settings';
import { SheetScroll } from '@/components/sheet';
import { SheetHeader } from '@/components/sheet-header';
import { AppText, AppTextInput, Icon, IconBadge, ObservedDate, StoreBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import { getProduct } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { formatEuro, scopedToNearby } from '@/lib/pricing';
import { isReportSession, MAX_PHOTO_BYTES, PHOTO_SIZE_MESSAGE, REPORT_SUCCESS_MESSAGE, sendPriceReport, type PriceReport } from '@/lib/reports';
import { supabase } from '@/lib/supabase';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';
import { productTitle } from '@/lib/product-title';

type Photo = NonNullable<PriceReport['photo']>;

// Funktion statt fester Werte, damit Hell/Dunkel beim Neuaufbau greift.
const inputStyle = () => ({
  borderWidth: 1,
  borderColor: Colors.border,
  borderRadius: Radius.medium,
  paddingHorizontal: Inset.card,
  minHeight: 50,
  fontSize: 16,
  color: Colors.text,
}) as const;

// Datum im Format JJJJ-MM-TT aus "TT.MM." bzw. "TT.MM.JJJJ".
function toIsoDate(input: string): string | undefined {
  const match = input.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})?$/);
  if (!match) return undefined;
  const year = Number(match[3] ?? new Date().getFullYear());
  const month = Number(match[2]);
  const day = Number(match[1]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return undefined;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export default function PriceReportSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const product = getProduct(id);
  const { stores, activeStoreIds, nearby } = useAppState();
  const { session } = useFamily();
  const signedIn = isReportSession(session);
  // UUIDs only come from the existing is_active=true store query, never demo/Overpass.
  const reportable = stores.filter((store) => activeStoreIds.includes(store.id) && store.uuid);
  const [storeId, setStoreId] = useState<StoreId | undefined>(reportable[0]?.id);
  const [price, setPrice] = useState('');
  const [isOffer, setIsOffer] = useState(false);
  const [validUntil, setValidUntil] = useState('');
  const [photo, setPhoto] = useState<Photo>();
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState<string | undefined>();

  if (!product) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <AppText weight="bold">Produkt nicht gefunden.</AppText>
      </View>
    );
  }

  const store = reportable.find((item) => item.id === storeId);
  const parsedPrice = Number(price.replace(',', '.'));
  const priceValid = /^\d+(?:[,.]\d{1,2})?$/.test(price) && parsedPrice >= 0.01 && parsedPrice < 200;
  const validUntilIso = isOffer && validUntil.trim() ? toIsoDate(validUntil) : undefined;
  const dateValid = !isOffer || !validUntil.trim() || Boolean(validUntilIso);
  const canReport = Boolean(product.gtin) && reportable.length > 0;
  const valid = signedIn && canReport && Boolean(store) && priceValid && dateValid;
  const current = storeId ? scopedToNearby(product, nearby).prices.find((item) => item.storeId === storeId) : undefined;

  const pickPhoto = async (source: 'camera' | 'library') => {
    setError(undefined);
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError('Ohne Kamerafreigabe kannst du ein Foto aus deiner Mediathek wählen.');
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5, allowsEditing: true };
      const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.canceled ? undefined : result.assets[0];
      if (!asset) return;
      const mime = asset.mimeType ?? 'image/jpeg';
      if (mime !== 'image/jpeg' && mime !== 'image/png' && mime !== 'image/webp') {
        setError('Bitte wähle ein Foto im Format JPG, PNG oder WebP.');
        return;
      }
      if (asset.fileSize !== undefined && asset.fileSize > MAX_PHOTO_BYTES) {
        setError(PHOTO_SIZE_MESSAGE);
        return;
      }
      setPhoto({ uri: asset.uri, size: asset.fileSize, mime });
    } catch {
      setError('Das Foto konnte nicht geöffnet werden. Bitte versuche es erneut.');
    }
  };

  const submit = async () => {
    if (!valid || state === 'sending' || !store?.uuid || !product.gtin || !signedIn) return;
    setError(undefined);
    setState('sending');
    const result = await sendPriceReport(
      {
        gtin: product.gtin,
        storeUuid: store.uuid,
        price: Math.round(parsedPrice * 100) / 100,
        isOffer,
        validUntil: validUntilIso,
        productName: productTitle(product),
        photo,
      },
      session,
      { supabase },
    );
    if (result.status === 'sent') {
      setState('done');
    } else if (result.status === 'not_available') {
      setError('Preismeldungen sind gerade nicht erreichbar.');
      setState('idle');
    } else {
      setError(result.message);
      setState('idle');
    }
  };

  if (state === 'done') {
    return (
      <SheetScroll contentContainerStyle={{ padding: Spacing.five, paddingTop: Spacing.six, gap: Spacing.four, alignItems: 'center' }}>
        <IconBadge name={{ ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' }} size={72} />
        <AppText weight="extrabold" size={24} style={{ textAlign: 'center' }}>
          {REPORT_SUCCESS_MESSAGE}
        </AppText>
        <AppText size={15} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
          Erst nach der Moderation kann dein Preis als geprüft gelten.
        </AppText>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ backgroundColor: Colors.action, borderRadius: Radius.pill, paddingVertical: Inset.buttonV, paddingHorizontal: Inset.buttonH }}>
          <AppText weight="bold" size={15} color="#FFFFFF">
            Fertig
          </AppText>
        </Pressable>
      </SheetScroll>
    );
  }

  return (
    <SheetScroll keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: Spacing.four, paddingTop: Spacing.five, gap: Spacing.five, paddingBottom: Spacing.six }}>
      <SheetHeader title="Preis melden" />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
        <ProductImage product={product} style={{ width: 56, height: 56 }} thumbnail />
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size={15}>
            {productTitle(product)}
          </AppText>
          <AppText size={13} color={Colors.textSecondary}>
            {product.packageSize}
            {product.gtin ? ` · EAN ${product.gtin}` : ''}
          </AppText>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/kassenbon')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Inset.row, borderRadius: Radius.large, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card }}>
        <Icon name={{ ios: 'doc.text.viewfinder', android: 'receipt_long', web: 'receipt_long' }} size={22} color={Colors.primary} />
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size={15}>
            Ganzen Kassenbon scannen
          </AppText>
          <AppText size={12} color={Colors.textSecondary}>
            Alle Preise eines Einkaufs auf einmal melden
          </AppText>
        </View>
        <Icon name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={16} color={Colors.textSecondary} />
      </Pressable>

      {!canReport ? (
        <View style={{ backgroundColor: Colors.tile, borderRadius: Radius.large, padding: Inset.card, gap: Spacing.two }}>
          <AppText weight="bold" size={15}>
            Für dieses Produkt geht das noch nicht
          </AppText>
          <AppText size={13} color={Colors.textSecondary}>
            {product.gtin
              ? 'Keine aktive Filiale verfügbar. Aktualisiere unter Profil → Standort deine Märkte.'
              : 'Das ist ein Demo-Produkt ohne Barcode. Melden kannst du Produkte mit echten Preisen.'}
          </AppText>
        </View>
      ) : (
        <>
          <View style={{ gap: Spacing.three }}>
            <AppText weight="bold" size={13} color={Colors.textSecondary}>
              IN WELCHEM MARKT?
            </AppText>
            {/* Für TalkBack eine Auswahlgruppe wie der Suchradius: Markt als Radioknopf mit Zustand. */}
            <View accessibilityRole="radiogroup" accessibilityLabel="In welchem Markt?" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
              {reportable.map((item) => {
                const selected = storeId === item.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="radio"
                    accessibilityLabel={item.name}
                    accessibilityState={{ checked: selected }}
                    onPress={() => setStoreId(item.id)}
                    style={{
                      width: '31.5%',
                      alignItems: 'center',
                      gap: Spacing.two,
                      paddingVertical: Inset.compact,
                      borderRadius: Radius.medium,
                      borderWidth: selected ? 2 : 1,
                      borderColor: selected ? Colors.primary : Colors.border,
                    }}>
                    <StoreBadge storeId={item.id} size="large" />
                    <AppText weight="semibold" size={12}>
                      {item.name}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            {store ? (
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
                <AppText size={12} color={Colors.textSecondary} style={{ flex: 1 }}>
                  Filiale: {store.address}
                  {current ? ` · bisher bekannt: ${formatEuro(current.price)}` : ''}
                </AppText>
                {current ? <ObservedDate observation={current} /> : null}
              </View>
            ) : null}
          </View>

          <View style={{ gap: Spacing.two }}>
            <AppText weight="bold" size={13} color={Colors.textSecondary}>
              PREIS IM MARKT
            </AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
              <AppTextInput
                accessibilityLabel="Preis im Markt in Euro"
                value={price}
                onChangeText={(text) => setPrice(text.replace(/[^0-9,.]/g, ''))}
                keyboardType="decimal-pad"
                placeholder="z. B. 1,49"
                placeholderTextColor={Colors.textSecondary}
                style={[inputStyle(), { flex: 1, fontWeight: '700', fontSize: 20 }]}
              />
              <AppText weight="bold" size={20}>
                €
              </AppText>
            </View>
          </View>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isOffer }}
            onPress={() => setIsOffer(!isOffer)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Inset.row, borderRadius: Radius.large, borderWidth: 1, borderColor: isOffer ? Colors.primary : Colors.border, backgroundColor: isOffer ? Colors.primarySoft : Colors.card }}>
            <Icon
              name={isOffer ? { ios: 'checkmark.square.fill', android: 'check_box', web: 'check_box' } : { ios: 'square', android: 'check_box_outline_blank', web: 'check_box_outline_blank' }}
              size={22}
              color={isOffer ? Colors.primary : Colors.textSecondary}
            />
            <View style={{ flex: 1 }}>
              <AppText weight="bold" size={15}>
                Das ist ein Angebot
              </AppText>
              <AppText size={12} color={Colors.textSecondary}>
                Aktionspreis mit Gültigkeit, z. B. aus dem Prospekt
              </AppText>
            </View>
          </Pressable>
          {isOffer ? (
            <AppTextInput
              accessibilityLabel="Angebot gültig bis (optional)"
              value={validUntil}
              onChangeText={setValidUntil}
              placeholder="Gültig bis (optional), z. B. 11.10."
              placeholderTextColor={Colors.textSecondary}
              style={[inputStyle(), { borderColor: dateValid ? Colors.border : Colors.danger }]}
            />
          ) : null}

          <View style={{ gap: Spacing.two }}>
            <AppText weight="bold" size={13} color={Colors.textSecondary}>
              FOTO VOM PREISSCHILD (OPTIONAL)
            </AppText>
            {photo ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
                <Image source={photo.uri} style={{ width: 72, height: 72, borderRadius: Radius.medium }} contentFit="cover" />
                <Pressable accessibilityRole="button" onPress={() => setPhoto(undefined)} hitSlop={6}>
                  <AppText weight="bold" size={14} color={Colors.danger}>
                    Foto entfernen
                  </AppText>
                </Pressable>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', gap: Spacing.two }}>
                {(['camera', 'library'] as const).map((source) => (
                  <Pressable
                    key={source}
                    accessibilityRole="button"
                    accessibilityLabel={source === 'camera' ? 'Foto aufnehmen' : 'Foto auswählen'}
                    onPress={() => pickPhoto(source)}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two, paddingVertical: Inset.compact, borderRadius: Radius.medium, borderWidth: 1, borderColor: Colors.border }}>
                    <Icon
                      name={source === 'camera' ? { ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' } : { ios: 'photo.on.rectangle', android: 'photo_library', web: 'photo_library' }}
                      size={16}
                      color={Colors.text}
                    />
                    <AppText weight="bold" size={14}>
                      {source === 'camera' ? 'Aufnehmen' : 'Auswählen'}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            )}
            <AppText size={12} color={Colors.textSecondary}>
              Das Foto bleibt privat und dient der Moderation. Maximal 3 MB, JPG, PNG oder WebP. Bitte nur das Preisschild – keine Gesichter, keine Kartendaten.
            </AppText>
          </View>

          {error ? (
            <AppText size={13} color={Colors.danger}>
              {error}
            </AppText>
          ) : null}

          {!signedIn ? (
            <View style={{ gap: Spacing.three }}>
              <AppText size={13} color={Colors.textSecondary}>Zum Preis melden bestätige bitte deine E-Mail-Adresse per Code.</AppText>
              <LoginPanel emailOnly />
            </View>
          ) : (
            <PrimaryButton
              label={state === 'sending' ? 'Wird gesendet …' : 'Meldung senden'}
              disabled={!valid || state === 'sending'}
              onPress={submit}
            />
          )}
        </>
      )}

      {!canReport && !signedIn ? <LoginPanel emailOnly /> : null}

      <View style={{ flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' }}>
        <Icon name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} size={13} color={Colors.textSecondary} />
        <AppText size={12} color={Colors.textSecondary} style={{ flex: 1 }}>
          Deine Meldung wird mit deinem Konto verknüpft und bleibt bis zur Moderation ungeprüft. Fotos liegen privat in deinem eigenen Ordner. Keine Weitergabe an Open Prices.
        </AppText>
      </View>
    </SheetScroll>
  );
}
