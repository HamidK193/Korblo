import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { LoginPanel } from '@/components/login-panel';
import { ProductImage } from '@/components/product-image';
import { SheetScroll } from '@/components/sheet';
import { AppText, Icon, IconBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import { getProduct } from '@/data/products';
import { useBasicOffers, withBasicPrices } from '@/lib/basket-prices';
import {
  FEEDBACK_KINDS, FEEDBACK_SUCCESS_MESSAGE, feedbackProblem, isFeedbackSession, parseGermanDate, sendProductFeedback,
  suggestionField, type FeedbackKind, type ProductFeedback,
} from '@/lib/feedback';
import { formatEuro, shortDate } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { MAX_PHOTO_BYTES, PHOTO_SIZE_MESSAGE } from '@/lib/reports';
import { supabase } from '@/lib/supabase';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';

type Photo = NonNullable<ProductFeedback['photo']>;

const inputStyle = () => ({
  borderWidth: 1,
  borderColor: Colors.border,
  borderRadius: Radius.medium,
  paddingHorizontal: Inset.card,
  minHeight: 50,
  fontSize: 16,
  color: Colors.text,
}) as const;

function SectionLabel({ children }: { children: string }) {
  return (
    <AppText weight="bold" size={13} color={Colors.textSecondary}>
      {children}
    </AppText>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderRadius: Radius.pill,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? Colors.primary : Colors.border,
        backgroundColor: selected ? Colors.primarySoft : Colors.card,
      }}>
      <AppText weight={selected ? 'bold' : 'semibold'} size={14}>
        {label}
      </AppText>
    </Pressable>
  );
}

// Korrektur melden oder Vorschlag senden, optional mit Foto als Beleg (docs/KORREKTUREN.md).
export default function FeedbackSheet() {
  const params = useLocalSearchParams<{ id: string; kind?: string; obs?: string }>();
  const { getStore, priceData } = useAppState();
  const { session } = useFamily();
  const offersFor = useBasicOffers(params.id ? [params.id] : [], priceData.loadedAt);
  const stored = getProduct(params.id);
  const product = stored && withBasicPrices(stored, offersFor(stored.id));
  const offers = (product?.prices ?? []).filter((price) => price.id && !price.demo && (price.isOffer ?? Boolean(price.validUntil || price.regularPrice)));
  const kinds = FEEDBACK_KINDS.filter((item) => !item.offerOnly || offers.length > 0);
  const initialKind = kinds.find((item) => item.kind === params.kind)?.kind ?? kinds[0].kind;
  const [kind, setKind] = useState<FeedbackKind>(initialKind);
  const [observationId, setObservationId] = useState(offers.find((price) => price.id === params.obs)?.id ?? offers[0]?.id);
  const [suggestion, setSuggestion] = useState('');
  const [message, setMessage] = useState('');
  const [photo, setPhoto] = useState<Photo>();
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState<string>();
  const signedIn = isFeedbackSession(session);

  if (!product) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <AppText weight="bold">Produkt nicht gefunden.</AppText>
      </View>
    );
  }

  const offerKind = kind === 'offer_ended' || kind === 'offer_end_date';
  const field = suggestionField(kind);
  const offer = offerKind ? offers.find((price) => price.id === observationId) : undefined;
  const parsedPrice = field?.type === 'price' && suggestion.trim() ? Number(suggestion.replace(',', '.')) : undefined;
  const parsedDate = field?.type === 'date' && suggestion.trim() ? parseGermanDate(suggestion) : undefined;
  const fieldInvalid = Boolean(suggestion.trim()) && (
    (field?.type === 'price' && !/^\d+(?:[,.]\d{1,2})?$/.test(suggestion.trim())) || (field?.type === 'date' && !parsedDate));
  const feedback: ProductFeedback = {
    kind,
    productRef: product.id,
    productName: productTitle(product),
    articleId: product.id,
    observationId: offer?.id,
    gtin: product.gtin,
    retailerName: offer ? getStore(offer.storeId).name : undefined,
    message,
    suggestedText: field?.type === 'text' ? suggestion : undefined,
    suggestedPrice: parsedPrice,
    suggestedDate: parsedDate,
    photo,
  };
  const problem = fieldInvalid ? 'Bitte prüfe deine Eingabe.' : feedbackProblem(feedback);
  const valid = signedIn && !problem && (!offerKind || Boolean(offer));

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
    if (!valid || state === 'sending') return;
    setError(undefined);
    setState('sending');
    const result = await sendProductFeedback(feedback, session, { supabase });
    if (result.status === 'sent') {
      setState('done');
      return;
    }
    setError(result.status === 'not_available' ? 'Meldungen sind gerade nicht erreichbar.' : result.message);
    setState('idle');
  };

  if (state === 'done') {
    return (
      <SheetScroll contentContainerStyle={{ padding: Spacing.five, paddingTop: Spacing.six, gap: Spacing.four, alignItems: 'center' }}>
        <IconBadge name={{ ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' }} size={72} />
        <AppText weight="extrabold" size={24} style={{ textAlign: 'center' }}>
          {FEEDBACK_SUCCESS_MESSAGE}
        </AppText>
        <AppText size={15} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
          Erst nach der Prüfung ändert sich etwas in der App.
        </AppText>
        <Pressable onPress={() => router.back()} style={{ backgroundColor: Colors.primary, borderRadius: Radius.pill, paddingVertical: Inset.buttonV, paddingHorizontal: Inset.buttonH }}>
          <AppText weight="bold" size={15} color="#FFFFFF">
            Fertig
          </AppText>
        </Pressable>
      </SheetScroll>
    );
  }

  return (
    <SheetScroll keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: Spacing.four, paddingTop: Spacing.five, gap: Spacing.five, paddingBottom: Spacing.six }}>
      <AppText weight="extrabold" size={24} accessibilityRole="header">
        Korrektur melden
      </AppText>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
        <ProductImage product={product} style={{ width: 56, height: 56 }} thumbnail />
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size={15}>
            {productTitle(product)}
          </AppText>
          <AppText size={13} color={Colors.textSecondary}>
            {product.packageSize}
          </AppText>
        </View>
      </View>

      <View style={{ gap: Spacing.two }}>
        <SectionLabel>WAS STIMMT NICHT?</SectionLabel>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
          {kinds.map((item) => (
            <Chip
              key={item.kind}
              label={item.label}
              selected={kind === item.kind}
              onPress={() => {
                setKind(item.kind);
                setSuggestion('');
              }}
            />
          ))}
        </View>
      </View>

      {offerKind ? (
        <View style={{ gap: Spacing.two }}>
          <SectionLabel>WELCHES ANGEBOT?</SectionLabel>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
            {offers.map((price) => (
              <Chip
                key={price.id}
                label={[getStore(price.storeId).name, formatEuro(price.price), price.validUntil ? `bis ${shortDate(price.validUntil)}` : undefined]
                  .filter(Boolean).join(' · ')}
                selected={observationId === price.id}
                onPress={() => setObservationId(price.id)}
              />
            ))}
          </View>
        </View>
      ) : null}

      {field ? (
        <TextInput
          value={suggestion}
          onChangeText={(text) => setSuggestion(field.type === 'price' ? text.replace(/[^0-9,.]/g, '') : text)}
          keyboardType={field.type === 'price' ? 'decimal-pad' : 'default'}
          placeholder={field.placeholder}
          placeholderTextColor={Colors.textSecondary}
          maxLength={200}
          accessibilityLabel={field.placeholder}
          style={[inputStyle(), { borderColor: fieldInvalid ? Colors.danger : Colors.border }]}
        />
      ) : null}

      <View style={{ gap: Spacing.two }}>
        <SectionLabel>{offerKind ? 'HINWEIS (OPTIONAL)' : 'BESCHREIBUNG'}</SectionLabel>
        <TextInput
          value={message}
          onChangeText={setMessage}
          placeholder={kind === 'other' ? 'Was können wir besser machen?' : 'Was ist dir aufgefallen?'}
          placeholderTextColor={Colors.textSecondary}
          multiline
          maxLength={1000}
          accessibilityLabel="Beschreibung"
          style={[inputStyle(), { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }]}
        />
      </View>

      <View style={{ gap: Spacing.two }}>
        <SectionLabel>FOTO ALS BELEG (EMPFOHLEN)</SectionLabel>
        <AppText size={13} color={Colors.textSecondary}>
          Ein Foto vom Produkt oder vom Preisschild hilft uns, deine Meldung schnell zu prüfen. Es ist freiwillig.
        </AppText>
        {photo ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
            <Image source={photo.uri} style={{ width: 72, height: 72, borderRadius: Radius.medium }} contentFit="cover" accessibilityLabel="Ausgewähltes Foto" />
            <Pressable onPress={() => setPhoto(undefined)} hitSlop={6} accessibilityRole="button">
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
          Maximal 3 MB, JPG, PNG oder WebP. Bitte keine Gesichter und keine Kartendaten.
        </AppText>
      </View>

      {error ? (
        <AppText size={13} color={Colors.danger}>
          {error}
        </AppText>
      ) : null}

      {!signedIn ? (
        <View style={{ gap: Spacing.three }}>
          <AppText size={13} color={Colors.textSecondary}>Zum Senden melde dich bitte an.</AppText>
          <LoginPanel />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !valid }}
          disabled={!valid || state === 'sending'}
          onPress={submit}
          style={{ backgroundColor: !valid ? Colors.border : Colors.primary, borderRadius: Radius.pill, paddingVertical: Inset.buttonV, alignItems: 'center' }}>
          <AppText weight="bold" size={15} color="#FFFFFF">
            {state === 'sending' ? 'Wird gesendet …' : 'Meldung senden'}
          </AppText>
        </Pressable>
      )}

      <View style={{ flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' }}>
        <Icon name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} size={13} color={Colors.textSecondary} />
        <AppText size={12} color={Colors.textSecondary} style={{ flex: 1 }}>
          Deine Meldung wird mit deinem Konto verknüpft und von uns geprüft. Fotos liegen privat in deinem eigenen Ordner und werden nach der Prüfung gelöscht.
        </AppText>
      </View>
    </SheetScroll>
  );
}
