import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CheckoutPage } from "./CheckoutPage";
import { ShareButton, ShareHint, TogetherLine } from "./ShareBasket";
import { ShareBasketDialog, ShareChoices } from "./ShareBasketDialog";
import { PlanLines } from "./ListPlanView";
import { buildCartLines } from "./comparison";
import { planForList } from "./listPlan";
import type { GroceryProduct } from "./data";
import type { CloudBasket } from "./useCloudBasket";
import { SHARE_COPY_TEXT, SHARE_HINT_TEXT, SHARE_TOGETHER_TEXT } from "./together";

// Gemeinsam einkaufen sichtbar machen (docs/UX_V3_EINFACH.md, Punkte 1–4).

const noop = () => undefined;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

type ButtonProps = { onClick?: () => void; children?: ReactNode };
function buttons(node: ReactNode): ReactElement<ButtonProps>[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement<ButtonProps>(node)) return [];
  return [...(node.type === "button" ? [node] : []), ...buttons(node.props.children)];
}

function product(id: string, price: number): GroceryProduct {
  return {
    id,
    name: id,
    category: "Milch, Molkerei & Eier",
    packageSize: "1 l",
    symbolName: "",
    prices: [{ id: `${id}-lidl`, retailer: "Lidl", storeLocation: "", price, observedAt: "2026-12-18", source: "Test", sourceDetail: "Test", confidence: 1 }]
  };
}

const products = [product("Milch", 1.09), product("Butter", 2.29), product("Brot", 1.99)];
const cartLines = buildCartLines({ Milch: 1, Butter: 1, Brot: 1 }, products, null);
const plan = planForList(cartLines, null, { kind: "auto" }, {})!;

function korb(extra: Partial<Parameters<typeof CheckoutPage>[0]> = {}) {
  return renderToStaticMarkup(
    <CheckoutPage
      model={{ cartLines, plan, loading: false, onChoose: noop, lineCount: 3, pieceCount: 3 }}
      onShare={noop}
      shareFeedback=""
      routeNear=""
      onSetLocation={noop}
      onManage={noop}
      onScan={noop}
      onBrowse={noop}
      onQuantity={noop}
      onRemove={noop}
      onClear={noop}
      filters={null}
      view="einkauf"
      onView={noop}
      favorites={null}
      onStartShopping={noop}
      {...extra}
    />
  );
}

const fakeBasket = { cart: {}, mode: "local", account: null, activeList: null, note: "" } as unknown as CloudBasket;

describe("Knopf „Teilen“ im Korb-Kopf", () => {
  it("zeigt den Korbwechsel am Titel und „Teilen“ neben „…“", () => {
    const html = korb({ basketName: "Testkorb" });
    const head = html.slice(html.indexOf('class="checkout-head"'), html.indexOf("korb-switch"));
    expect(head).toMatch(/aria-label="Korb wechseln, Testkorb"[^>]*><span>Testkorb<\/span>.*lucide-chevron-down/);
    expect(head).toMatch(/korb-share-button[^>]*>.*lucide-user-plus.*Teilen<\/button>.*<details[^>]*class="basket-menu"/);
    expect(text(html)).not.toContain("Korb teilen");
    expect(text(html)).not.toContain("Körbe verwalten");
  });

  it("öffnet das Blatt „Korb teilen“", () => {
    const onClick = vi.fn();
    const button = ShareButton({ onClick });
    expect(button.props["aria-haspopup"]).toBe("dialog");
    button.props.onClick();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("Blatt „Korb teilen“", () => {
  it("zeigt zuerst „Gemeinsam bearbeiten“, dann „Als Kopie senden“, je mit ihrem Satz", () => {
    const html = renderToStaticMarkup(
      <ShareBasketDialog basket={fakeBasket} signedIn={false} displayName="Sam" start="choose" onSignIn={noop} onSendCopy={noop} onInvited={noop} onClose={noop} />
    );
    expect(html).toContain('aria-labelledby="share-basket-title"');
    expect(html).toContain(">Korb teilen</h2>");
    const plain = text(html);
    const together = plain.indexOf("Gemeinsam bearbeiten");
    const copy = plain.indexOf("Als Kopie senden");
    expect(together).toBeGreaterThan(-1);
    expect(copy).toBeGreaterThan(together);
    expect(plain).toContain(SHARE_TOGETHER_TEXT);
    expect(plain).toContain(SHARE_COPY_TEXT);
    expect(SHARE_TOGETHER_TEXT).toBe("Lade Partner, Familie oder WG ein. Neue Artikel und Haken seht ihr sofort. Zu zweit kostenlos.");
    expect(SHARE_COPY_TEXT).toBe("Spätere Änderungen kommen nicht an.");
    // Hauptknopf gefüllt, Kopie als Umrissknopf.
    expect(html).toMatch(/button-primary[^"]*" type="button" aria-describedby="share-together-text"/);
    expect(html).toMatch(/button-outline[^"]*" type="button" aria-describedby="share-copy-text"/);
  });

  it("führt die Knöpfe in dieser Reihenfolge aus", () => {
    const onTogether = vi.fn();
    const onCopy = vi.fn();
    const [together, copy] = buttons(ShareChoices({ onTogether, onCopy }));
    together.props.onClick?.();
    expect(onTogether).toHaveBeenCalledTimes(1);
    expect(onCopy).not.toHaveBeenCalled();
    copy.props.onClick?.();
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it("wartet beim direkten Start auf die Körbe des Kontos", () => {
    const html = renderToStaticMarkup(
      <ShareBasketDialog basket={{ ...fakeBasket, mode: "connecting" }} signedIn displayName="Sam" start="together" onSignIn={noop} onSendCopy={noop} onInvited={noop} onClose={noop} />
    );
    expect(text(html)).toContain("Deine Körbe werden geladen …");
    expect(text(html)).not.toContain("Als Kopie senden");
  });
});

describe("Hinweis-Karte im Korb", () => {
  it("hat Titel, Satz und die Knöpfe „Jemanden einladen“ und „Schließen“", () => {
    const onInvite = vi.fn();
    const onClose = vi.fn();
    const hint = ShareHint({ onInvite, onClose });
    const plain = text(renderToStaticMarkup(hint));
    expect(plain).toContain("Zusammen einkaufen?");
    expect(plain).toContain(SHARE_HINT_TEXT);
    expect(SHARE_HINT_TEXT).toBe("Teile den Korb mit jemandem aus deinem Haushalt. Neue Artikel und Haken seht ihr beide sofort.");
    const [invite, close] = buttons(hint);
    expect(text(renderToStaticMarkup(invite))).toContain("Jemanden einladen");
    expect(text(renderToStaticMarkup(close))).toContain("Schließen");
    invite.props.onClick?.();
    close.props.onClick?.();
    expect(onInvite).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("steht unter der Ergebnis-Karte, vor den Artikeln", () => {
    const html = korb({ shareHint: <ShareHint onInvite={noop} onClose={noop} /> });
    const hint = html.indexOf('class="share-hint"');
    expect(hint).toBeGreaterThan(html.indexOf("Einkaufen"));
    expect(hint).toBeLessThan(html.indexOf('aria-label="Artikel im Korb"'));
  });

  it("bleibt weg, solange eine andere Hinweis-Karte steht", () => {
    expect(korb({ shareHint: <ShareHint onInvite={noop} onClose={noop} />, shareFeedback: "Link zum Korb wurde kopiert." })).not.toContain("share-hint");
  });
});

describe("Geteilter Korb ist erkennbar", () => {
  it("zeigt „Gemeinsam mit …“ mit Initialen im Korb-Kopf", () => {
    const html = korb({ together: ["Mia", "Jonas"] });
    expect(text(html)).toContain("Gemeinsam mit Mia und 1 weiteren");
    expect(html).toContain('<span class="together-faces" aria-hidden="true"><span class="together-face">M</span><span class="together-face">J</span></span>');
    expect(korb()).not.toContain("together-line");
  });

  it("zeigt höchstens drei Kreise und nichts ohne andere", () => {
    const html = renderToStaticMarkup(<TogetherLine names={["Anna", "Ben", "Cem", "Dora"]} />);
    expect(html.match(/together-face"/g)).toHaveLength(3);
    expect(text(html)).toContain("Gemeinsam mit Anna und 3 weiteren");
    expect(renderToStaticMarkup(<TogetherLine names={[]} />)).toBe("");
  });

  it("zeigt „von Mia“ an Artikeln, die andere hinzugefügt haben", () => {
    const html = renderToStaticMarkup(<PlanLines plan={plan} compact onQuantity={noop} onRemove={noop} byOthers={new Map([["Butter", "Mia"]])} />);
    expect(text(html)).toContain("von Mia");
    expect(html.match(/line-by/g)).toHaveLength(1);
  });
});
