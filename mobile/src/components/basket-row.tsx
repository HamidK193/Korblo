import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { ProductImage } from '@/components/product-image';
import { AppText, DisplayText, Icon, observationText, ObservedDate } from '@/components/ui';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { ListPlan, PlanItem } from '@/lib/list-plan';
import { formatEuro } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { useAppState } from '@/state/app-state';

// Ab diesem Anteil der Breite (oder schnell genug) entfernt das Wischen nach links den Artikel.
const REMOVE_SHARE = 0.35;
const STEP = 36;

// Wischen nach links entfernt (UX v3, docs/UX_V3_EINFACH.md „Korb“). Dahinter erscheint „Entfernen“ in Rot.
// Ohne native Gesten-Bibliothek (PanResponder); waagrechte Bewegungen gehören der Zeile, senkrechte der Liste.
function SwipeToRemove({ children, onRemove, disabled }: { children: ReactNode; onRemove: () => void; disabled: boolean }) {
  const [offset] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  const back = () => Animated.spring(offset, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
  const responder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, move) => !disabled && Math.abs(move.dx) > 12 && Math.abs(move.dx) > Math.abs(move.dy) * 1.5,
    onPanResponderMove: (_, move) => offset.setValue(Math.min(0, move.dx)),
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (_, move) => {
      if (width && (move.dx < -width * REMOVE_SHARE || (move.dx < -40 && move.vx < -0.8))) {
        Animated.timing(offset, { toValue: -width, duration: 160, useNativeDriver: true }).start(() => onRemove());
      } else {
        back();
      }
    },
    onPanResponderTerminate: back,
  });
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, { borderRadius: Radius.row, backgroundColor: Colors.action, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, paddingRight: Spacing.four }]}>
        <Icon name={{ ios: 'trash', android: 'delete', web: 'delete' }} size={18} color="#FFFFFF" />
        <AppText weight="extrabold" size={14} color="#FFFFFF">Entfernen</AppText>
      </View>
      <Animated.View style={{ transform: [{ translateX: offset }] }} {...responder.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

function StepButton({ icon, label, onPress }: { icon: 'minus' | 'plus' | 'trash'; label: string; onPress: () => void }) {
  const name = icon === 'plus'
    ? { ios: 'plus', android: 'add', web: 'add' } as const
    : icon === 'minus'
      ? { ios: 'minus', android: 'remove', web: 'remove' } as const
      : { ios: 'trash', android: 'delete', web: 'delete' } as const;
  const slop = (TOUCH - STEP) / 2;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={slop}
      style={({ pressed }) => ({
        width: STEP, height: STEP, borderRadius: STEP / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? Colors.butter : Colors.butterSoft,
      })}>
      <Icon name={name} size={16} color={Colors.text} />
    </Pressable>
  );
}

// Eine Zeile im Korb, schlicht: Bild, Name, Menge mit − und +, Preis (darunter klein das Datum). Tippen auf Bild
// oder Name öffnet den Artikel (Preise, entfernen); weitere Knöpfe gibt es in der Zeile nicht. Abgehakt wird im
// Einkaufsmodus; erledigte Artikel stehen durchgestrichen da. Bei 1 entfernt „−“ den Artikel (Mülleimer).
export function BasketRow({ item, plan, person, readOnly, onRemove }: {
  item: PlanItem; plan: ListPlan; person: string; readOnly: boolean; onRemove: (item: PlanItem) => void;
}) {
  const { checked, setQuantity, getStore } = useAppState();
  const product = item.product;
  if (!product) return null;
  const title = productTitle(product);
  const isChecked = checked.includes(product.id);
  const observation = item.observation;
  const planStore = plan.storeIds[0];
  // Bei einer Aufteilung den Markt zeigen, andernfalls auf fehlende Preise hinweisen.
  const note = observation
    ? plan.mode === 'split' && item.storeId ? getStore(item.storeId).name : undefined
    : item.elsewhere
      ? `${planStore && plan.mode === 'store' ? `Bei ${getStore(planStore).name} kein Preis` : 'Kein Preis'} · ${getStore(item.elsewhere.storeId).name} ${formatEuro(item.elsewhere.price)}`
      : 'Noch keine Preisbeobachtung';
  const dated = observation ?? item.elsewhere;
  const remove = () => onRemove(item);
  const open = () => router.push({ pathname: '/listen-artikel/[id]', params: { id: product.id } });
  return (
    <SwipeToRemove onRemove={remove} disabled={readOnly}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: 10, borderRadius: Radius.row, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card }}>
        <Pressable onPress={open} accessibilityRole="button" accessible={false} importantForAccessibility="no-hide-descendants">
          <ProductImage product={product} thumbnail iconSize={25} fit="contain"
            style={{ width: 64, height: 64, padding: 4, backgroundColor: Colors.tile, opacity: isChecked ? 0.55 : 1 }} />
        </Pressable>
        <View style={{ flex: 1, gap: Spacing.one }}>
          <Pressable
            onPress={open}
            accessibilityRole="button"
            accessibilityLabel={[
              `${item.quantity} × ${title}, ${product.packageSize}${isChecked ? ', erledigt' : ''}`,
              product.imageAi ? 'KI-Bild der Packung' : undefined,
              note,
              person,
              item.lineTotal !== undefined ? `${formatEuro(item.lineTotal)}${dated ? `, ${observationText(dated)}` : ''}` : undefined,
            ].filter(Boolean).join('. ')}
            accessibilityHint={readOnly ? 'Preise ansehen' : 'Preise ansehen oder entfernen'}
            accessibilityActions={readOnly ? undefined : [{ name: 'remove', label: 'Entfernen' }]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === 'remove') remove();
            }}
            style={{ gap: 2 }}>
            <AppText weight="extrabold" size={15} numberOfLines={2} color={isChecked ? Colors.textSecondary : Colors.text}
              style={{ textDecorationLine: isChecked ? 'line-through' : 'none' }}>
              {title}
            </AppText>
            <AppText size={13} color={Colors.textSecondary}>{product.packageSize}</AppText>
            {note || person ? (
              <AppText size={12} numberOfLines={2} weight={observation ? 'regular' : 'bold'} color={observation ? Colors.textSecondary : Colors.warningText}>
                {[note, person].filter(Boolean).join(' · ')}
              </AppText>
            ) : null}
          </Pressable>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two }}>
            {readOnly ? (
              <AppText weight="bold" size={14}>{item.quantity} ×</AppText>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
                {item.quantity > 1
                  ? <StepButton icon="minus" label={`${title}: eine weniger`} onPress={() => setQuantity(product.id, item.quantity - 1)} />
                  : <StepButton icon="trash" label={`${title} entfernen`} onPress={remove} />}
                <AppText weight="extrabold" size={15} accessibilityLabel={`Menge ${item.quantity}`} style={{ minWidth: 20, textAlign: 'center' }}>
                  {item.quantity}
                </AppText>
                <StepButton icon="plus" label={`${title}: eine mehr`} onPress={() => setQuantity(product.id, item.quantity + 1)} />
              </View>
            )}
            <View style={{ marginLeft: 'auto', alignItems: 'flex-end' }}>
              {item.lineTotal !== undefined ? (
                <DisplayText size={18} color={isChecked ? Colors.textSecondary : Colors.text}>{formatEuro(item.lineTotal)}</DisplayText>
              ) : (
                <AppText weight="bold" size={18} color={Colors.textSecondary}>–</AppText>
              )}
              {dated ? <ObservedDate observation={dated} /> : null}
            </View>
          </View>
        </View>
      </View>
    </SwipeToRemove>
  );
}
