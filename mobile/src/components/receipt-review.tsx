import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { PrimaryButton } from '@/components/settings';
import { AppText, AppTextInput, Icon, StoreBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import { chains } from '@/data/stores';
import { formatEuro } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import {
  candidateLabel, chainForRetailerId, formatReceiptDate, initialReceiptChoice, nearestNettoBranches, NETTO_CHAIN,
  NETTO_MEMBER_PROBLEM, NETTO_MEMBERS, NETTO_QUESTION, NETTO_QUESTION_HINT, parseReceiptDate, preselectedCandidate,
  purchaseDateProblem, RECEIPT_MAX_ITEMS, RECEIPT_RETAILER_IDS, receiptNettoMember, receiptRetailerId, retailerName,
  submitReceipt, todayIso,
  type NettoMemberId, type ReceiptPhoto, type ReceiptPreview, type ReceiptPreviewItem,
} from '@/lib/receipts';
import { supabase } from '@/lib/supabase';
import { useCatalogSearch } from '@/lib/use-catalog-search';
import { useAppState } from '@/state/app-state';
import type { Session } from '@supabase/supabase-js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Article = { id: string; label: string };
type Row = { key: string; item: ReceiptPreviewItem; article?: Article; included: boolean };

const SKIP_REASONS: Record<string, string> = {
  total: 'Summe', after_total: 'nach der Summe', deposit: 'Pfand', meta: 'Zahlung oder Kasse', date: 'Datum',
  address: 'Adresse', header: 'Marktname', text: 'ohne Preis', discount: 'Rabatt', discount_unmatched: 'Rabatt',
  storno: 'Storno', storno_unmatched: 'Storno', quantity: 'Menge', weight: 'Gewicht', price_only: 'nur Preis',
  no_name: 'ohne Name', price_out_of_range: 'Betrag zu hoch',
};

const inputStyle = () => ({
  borderWidth: 1,
  borderColor: Colors.border,
  borderRadius: Radius.medium,
  paddingHorizontal: Inset.card,
  minHeight: 50,
  fontSize: 16,
  color: Colors.text,
}) as const;

function decimal(value: number, digits: number): string {
  return value.toFixed(digits).replace(/\.?0+$/, '').replace('.', ',');
}

// „0,756 kg × 1,49 €/kg“, „2 × 1,79 €“ oder „1,79 €“ (Preis vor Rabatt).
export function amountText(item: Pick<ReceiptPreviewItem, 'quantity' | 'unit_price' | 'is_weighed'>): string {
  if (item.is_weighed) return `${decimal(item.quantity, 3)} kg × ${formatEuro(item.unit_price)}/kg`;
  if (item.quantity !== 1) return `${decimal(item.quantity, 3)} × ${formatEuro(item.unit_price)}`;
  return formatEuro(item.unit_price);
}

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
        paddingVertical: Inset.chipV,
        paddingHorizontal: Inset.chipH,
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

function TextButton({ label, onPress, color = Colors.primary }: { label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
      <AppText weight="bold" size={14} color={color}>
        {label}
      </AppText>
    </Pressable>
  );
}

// Katalogsuche wie in der Suche; nur geprüfte Katalogartikel (UUID) sind erlaubt.
function ArticleSearchResults({ query, onPick }: { query: string; onPick: (article: Article) => void }) {
  const search = useCatalogSearch(query);
  const items = search.items.filter((product) => UUID.test(product.id)).slice(0, 6);
  if (search.loading && !items.length) return <ActivityIndicator color={Colors.primary} />;
  if (!items.length) {
    return (
      <AppText size={13} color={Colors.textSecondary}>
        Nichts gefunden. Versuche ein anderes Wort.
      </AppText>
    );
  }
  return (
    <View style={{ gap: Spacing.one }}>
      {items.map((product) => {
        const label = `${productTitle(product)} · ${product.packageSize}`;
        return (
          <Pressable key={product.id} accessibilityRole="button" onPress={() => onPick({ id: product.id, label })} style={{ paddingVertical: Spacing.two }}>
            <AppText size={14}>{label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function ArticlePicker({ row, onPick }: { row: Row; onPick: (article: Article | undefined) => void }) {
  const [query, setQuery] = useState('');
  const trimmed = query.trim();
  return (
    <View style={{ gap: Spacing.two, paddingTop: Spacing.two, borderTopWidth: 1, borderTopColor: Colors.border }}>
      {row.item.candidates.length ? <SectionLabel>VORSCHLÄGE</SectionLabel> : null}
      {row.item.candidates.map((candidate) => {
        const selected = row.article?.id === candidate.article_id;
        return (
          <Pressable
            key={candidate.article_id}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onPick({ id: candidate.article_id, label: candidateLabel(candidate) })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two }}>
            <Icon
              name={selected ? { ios: 'largecircle.fill.circle', android: 'radio_button_checked', web: 'radio_button_checked' } : { ios: 'circle', android: 'radio_button_unchecked', web: 'radio_button_unchecked' }}
              size={18}
              color={selected ? Colors.primary : Colors.textSecondary}
            />
            <AppText size={14} style={{ flex: 1 }}>
              {candidateLabel(candidate)}
            </AppText>
          </Pressable>
        );
      })}
      <AppTextInput
        accessibilityLabel="Artikel im Katalog suchen"
        value={query}
        onChangeText={setQuery}
        placeholder="Im Katalog suchen, z. B. Butter"
        placeholderTextColor={Colors.textSecondary}
        autoCorrect={false}
        style={inputStyle()}
      />
      {trimmed.length >= 2 ? <ArticleSearchResults query={trimmed} onPick={onPick} /> : null}
      <TextButton label="Ohne Artikel lassen" color={Colors.textSecondary} onPress={() => onPick(undefined)} />
    </View>
  );
}

function ItemCard({ row, editing, onEdit, onPick, onToggle }: {
  row: Row; editing: boolean; onEdit: () => void; onPick: (article: Article | undefined) => void; onToggle: () => void;
}) {
  const { item } = row;
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: Colors.border,
        borderRadius: Radius.large,
        padding: Inset.card,
        gap: Spacing.two,
        backgroundColor: Colors.card,
        opacity: row.included ? 1 : 0.55,
      }}>
      <View style={{ flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="bold" size={15}>
            {item.name}
          </AppText>
          <AppText size={13} color={Colors.textSecondary}>
            {amountText(item)}
          </AppText>
          {item.discount ? (
            <AppText size={12} color={Colors.textSecondary}>
              Rabatt auf dem Bon: −{formatEuro(item.discount)}{item.discount_text ? ` (${item.discount_text})` : ''}. Übernommen wird der Preis vor Rabatt.
            </AppText>
          ) : null}
        </View>
      </View>
      {row.included ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          <Icon
            name={row.article ? { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' } : { ios: 'exclamationmark.circle', android: 'error_outline', web: 'error_outline' }}
            size={16}
            color={row.article ? Colors.primary : Colors.warning}
          />
          <AppText size={14} weight="semibold" color={row.article ? Colors.text : Colors.warningText} style={{ flex: 1 }}>
            {row.article ? row.article.label : 'Ohne Artikel – wird nicht übernommen'}
          </AppText>
        </View>
      ) : (
        <AppText size={13} color={Colors.textSecondary}>
          Weggelassen – wird nicht gesendet
        </AppText>
      )}
      <View style={{ flexDirection: 'row', gap: Spacing.five }}>
        {row.included ? <TextButton label={editing ? 'Fertig' : row.article ? 'Ändern' : 'Artikel wählen'} onPress={onEdit} /> : null}
        <TextButton label={row.included ? 'Weglassen' : 'Wieder aufnehmen'} color={row.included ? Colors.danger : Colors.primary} onPress={onToggle} />
      </View>
      {editing && row.included ? <ArticlePicker row={row} onPick={onPick} /> : null}
    </View>
  );
}

type Props = {
  preview: ReceiptPreview;
  // Erkannte Bonzeilen (bei Netto: Hinweise auf die Firma, docs/KASSENBON.md).
  lines: readonly string[];
  photo: ReceiptPhoto;
  session: Session | null;
  onSent: () => void;
  onRetake: () => void;
};

export function ReceiptReview({ preview, lines, photo, session, onSent, onRetake }: Props) {
  const { stores, branches } = useAppState();
  const [initial] = useState(() => initialReceiptChoice(preview, lines));
  // Kachel (retailers.id oder „netto“) und bei Netto die Firma (vom Bon, aus der Netto-Frage oder der Filiale).
  const [choice, setChoice] = useState<string | null>(initial.choice);
  const [nettoMember, setNettoMember] = useState<NettoMemberId | null>(initial.member);
  const [knownStore, setKnownStore] = useState(true);
  const [dateText, setDateText] = useState(formatReceiptDate(preview.purchased_on ?? todayIso()));
  const [rows, setRows] = useState<Row[]>(() => preview.items.map((item, index) => {
    const best = preselectedCandidate(item);
    return { key: String(index), item, included: true, article: best ? { id: best.article_id, label: candidateLabel(best) } : undefined };
  }));
  const [editing, setEditing] = useState<string>();
  const [showSkipped, setShowSkipped] = useState(false);
  const [photoPath, setPhotoPath] = useState<string>();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  const chainId = chainForRetailerId(choice);
  const isNetto = choice === NETTO_CHAIN;
  // Netto: nächste Filiale je Firma. Ohne Firma kann der Nutzer eine davon wählen; dann gilt ihre Firma.
  const nettoBranches = isNetto ? nearestNettoBranches(branches ?? []) : [];
  const nettoBranch = nettoBranches.find((item) => item.member === nettoMember);
  // Nächste Filiale der Kette aus der Supabase-Abfrage (nur mit UUID, wie beim Preis melden).
  const branch = isNetto ? nettoBranch : chainId ? stores.find((store) => store.id === chainId && store.uuid) : undefined;
  const storeId = branch && knownStore ? branch.uuid : null;
  // Gesendet wird bei Netto immer die Firma: die der gewählten Filiale, sonst die Antwort auf „Welcher Netto?“.
  const retailerId = receiptRetailerId(choice, nettoMember, nettoBranch && knownStore ? nettoBranch.member : null);
  const purchasedOn = parseReceiptDate(dateText);
  const dateProblem = purchaseDateProblem(purchasedOn);
  const included = rows.filter((row) => row.included);
  const withArticle = included.filter((row) => row.article);
  const unknownChain = !preview.retailer_id && preview.retailer_hint && !chainForRetailerId(preview.retailer_hint);
  const extraRetailer = preview.retailer_id && !chainForRetailerId(preview.retailer_id) ? preview.retailer_id : undefined;
  const problem = !retailerId
    ? 'Bitte wähle den Markt aus.'
    : retailerId === NETTO_CHAIN
      ? NETTO_MEMBER_PROBLEM
      : dateProblem
      ?? (!withArticle.length ? 'Wähle bei mindestens einer Position einen Artikel.' : undefined)
      ?? (included.length > RECEIPT_MAX_ITEMS ? 'Bitte behalte mindestens eine Position (höchstens 100).' : undefined);

  const chooseChain = (id: string) => {
    setChoice(id);
    setKnownStore(true);
    // Netto: Firma vom Bon übernehmen, wenn sie eindeutig ist; sonst fragen.
    if (id === NETTO_CHAIN && !nettoMember) setNettoMember(receiptNettoMember(preview, lines));
  };

  const chooseNettoMember = (member: NettoMemberId) => {
    setNettoMember(member);
    setKnownStore(true);
  };

  const update = (key: string, change: Partial<Row>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));

  const submit = async () => {
    if (problem || sending || !retailerId || retailerId === NETTO_CHAIN || !purchasedOn) return;
    setError(undefined);
    setSending(true);
    const result = await submitReceipt(
      {
        retailerId,
        storeId,
        purchasedOn,
        photo,
        photoPath,
        items: included.map((row) => ({ item: row.item, articleId: row.article?.id })),
      },
      session,
      { supabase },
    );
    setSending(false);
    if (result.status === 'sent') {
      onSent();
    } else if (result.status === 'not_available') {
      setError('Das Senden von Bons ist gerade nicht erreichbar.');
    } else {
      setPhotoPath(result.photoPath);
      setError(result.message);
    }
  };

  return (
    <View style={{ gap: Spacing.five }}>
      <View style={{ gap: Spacing.three }}>
        <SectionLabel>IN WELCHEM MARKT?</SectionLabel>
        {unknownChain ? (
          <AppText size={13} color={Colors.warningText}>
            Erkannt: {retailerName(preview.retailer_hint ?? '')}. Diese Kette ist bei Korblo noch nicht dabei. Wähle den Markt, falls er doch passt.
          </AppText>
        ) : null}
        {!choice && !unknownChain ? (
          <AppText size={13} color={Colors.textSecondary}>
            Den Markt konnten wir nicht sicher erkennen. Bitte wähle ihn aus.
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
          {chains.map((chain) => {
            const id = RECEIPT_RETAILER_IDS[chain.id];
            const selected = choice === id;
            return (
              <Pressable
                key={chain.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => chooseChain(id)}
                style={{
                  width: '31.5%',
                  alignItems: 'center',
                  gap: Spacing.two,
                  paddingVertical: Inset.compact,
                  borderRadius: Radius.medium,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? Colors.primary : Colors.border,
                }}>
                <StoreBadge storeId={chain.id} size="large" />
                <AppText weight="semibold" size={12}>
                  {chain.name}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        {extraRetailer ? (
          <View style={{ flexDirection: 'row' }}>
            <Chip label={retailerName(extraRetailer)} selected={choice === extraRetailer} onPress={() => chooseChain(extraRetailer)} />
          </View>
        ) : null}
        {isNetto ? (
          <View style={{ gap: Spacing.two }}>
            <SectionLabel>{NETTO_QUESTION.toUpperCase()}</SectionLabel>
            <AppText size={13} color={Colors.textSecondary}>
              {NETTO_QUESTION_HINT}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
              {NETTO_MEMBERS.map((member) => (
                <Chip
                  key={member.retailerId}
                  label={member.name}
                  selected={nettoMember === member.retailerId}
                  onPress={() => chooseNettoMember(member.retailerId)}
                />
              ))}
            </View>
            {!nettoMember && nettoBranches.length ? (
              <>
                <AppText size={13} color={Colors.textSecondary}>
                  Oder wähle deine Filiale:
                </AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
                  {nettoBranches.map((item) => (
                    <Chip key={item.key} label={`Filiale: ${item.address}`} selected={false} onPress={() => chooseNettoMember(item.member)} />
                  ))}
                </View>
              </>
            ) : null}
          </View>
        ) : null}
        {branch ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
            <Chip label={`Filiale: ${branch.address}`} selected={knownStore} onPress={() => setKnownStore(true)} />
            <Chip label="Andere Filiale / weiß nicht" selected={!knownStore} onPress={() => setKnownStore(false)} />
          </View>
        ) : retailerId && retailerId !== NETTO_CHAIN ? (
          <AppText size={12} color={Colors.textSecondary}>
            Filiale unbekannt – das ist in Ordnung.
          </AppText>
        ) : null}
      </View>

      <View style={{ gap: Spacing.two }}>
        <SectionLabel>KAUFDATUM</SectionLabel>
        <AppTextInput
          value={dateText}
          onChangeText={setDateText}
          placeholder="TT.MM.JJJJ"
          placeholderTextColor={Colors.textSecondary}
          keyboardType="numbers-and-punctuation"
          accessibilityLabel="Kaufdatum"
          style={[inputStyle(), { borderColor: dateProblem ? Colors.danger : Colors.border }]}
        />
        {dateProblem ? (
          <AppText size={12} color={Colors.danger}>
            {dateProblem}
          </AppText>
        ) : null}
      </View>

      <View style={{ gap: Spacing.three }}>
        <SectionLabel>{`POSITIONEN (${withArticle.length} VON ${rows.length} MIT ARTIKEL)`}</SectionLabel>
        {rows.map((row) => (
          <ItemCard
            key={row.key}
            row={row}
            editing={editing === row.key}
            onEdit={() => setEditing(editing === row.key ? undefined : row.key)}
            onPick={(article) => { update(row.key, { article }); setEditing(undefined); }}
            onToggle={() => { update(row.key, { included: !row.included }); if (editing === row.key) setEditing(undefined); }}
          />
        ))}
      </View>

      {preview.skipped.length ? (
        <View style={{ gap: Spacing.two }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showSkipped }} onPress={() => setShowSkipped(!showSkipped)} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
            <Icon name={showSkipped ? { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' } : { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={14} color={Colors.textSecondary} />
            <AppText weight="bold" size={14} color={Colors.textSecondary}>
              Nicht übernommen ({preview.skipped.length})
            </AppText>
          </Pressable>
          {showSkipped
            ? preview.skipped.map((line, index) => (
              <AppText key={`${index}-${line.line_text}`} size={12} color={Colors.textSecondary}>
                {line.line_text}
                {SKIP_REASONS[line.reason] ? ` · ${SKIP_REASONS[line.reason]}` : ''}
              </AppText>
            ))
            : null}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start', backgroundColor: Colors.tile, borderRadius: Radius.large, padding: Inset.card }}>
        <Icon name={{ ios: 'checkmark.shield', android: 'verified_user', web: 'verified_user' }} size={16} color={Colors.primary} />
        <AppText size={13} style={{ flex: 1 }}>
          Preise werden geprüft, bevor sie erscheinen. Das Foto dient nur als Beleg und wird nach der Prüfung gelöscht. Die Preise gehen nur in die Korblo-Datenbank.
        </AppText>
      </View>

      {error ? (
        <AppText size={13} color={Colors.danger}>
          {error}
        </AppText>
      ) : problem ? (
        <AppText size={13} color={Colors.textSecondary}>
          {problem}
        </AppText>
      ) : null}

      <PrimaryButton label={sending ? 'Wird gesendet …' : 'Bon senden'} disabled={Boolean(problem) || sending} onPress={submit} />
      <View style={{ alignItems: 'center' }}>
        <TextButton label="Anderes Foto nehmen" color={Colors.textSecondary} onPress={onRetake} />
      </View>
    </View>
  );
}
