import { describe, expect, it } from "vitest";
import nettoCases from "../../data/fixtures/receipt-netto-cases.json";
import { translator } from "./locales/messages";
import {
  NETTO_CHAIN,
  NETTO_MEMBER_PROBLEM,
  RECEIPT_CHAINS,
  RECEIPT_LOGIN_MESSAGE,
  detectNetto,
  draftItems,
  initialReceiptChoice,
  receiptChain,
  receiptNettoMember,
  receiptRetailerId,
  preselectedCandidate,
  previewReceipt,
  purchaseDateProblem,
  receiptBody,
  receiptDraftProblem,
  receiptErrorMessage,
  submitReceipt,
  unknownChainHint,
  type ReceiptClient,
  type ReceiptDraft,
  type ReceiptPreview
} from "./receipts";

const USER = "11111111-1111-4111-8111-111111111111";
const PHOTO_ID = "22222222-2222-4222-8222-222222222222";
const ARTICLE = "33333333-3333-4333-8333-333333333333";
const today = new Date(2026, 11, 9, 12);

const preview: ReceiptPreview = {
  retailer_id: "lidl",
  retailer_hint: "lidl",
  purchased_on: "2026-12-09",
  items: [
    {
      position: 1, line_text: "Butter 2 x 1,79 3,58 A", name: "Butter", quantity: 2, unit_price: 1.79, total: 3.58,
      discount: 0.3, discount_text: "Lidl Plus Rabatt", is_weighed: false,
      candidates: [{ article_id: ARTICLE, name: "Butter", brand_name: "Milbona", package_size: "250 g", score: 1, source: "alias" }]
    },
    {
      position: 2, line_text: "Bananen 1,13 A", name: "Bananen", quantity: 0.756, unit_price: 1.49, is_weighed: true,
      candidates: [{ article_id: "x", name: "Bananen", brand_name: null, package_size: null, score: 0.45, source: "match" }]
    }
  ],
  skipped: [{ line_text: "SUMME 4,86", reason: "total" }]
};

function draft(patch: Partial<ReceiptDraft> = {}): ReceiptDraft {
  return { retailerId: "lidl", storeId: null, purchasedOn: "2026-12-09", items: draftItems(preview), ...patch };
}

function fakeClient({ user = { id: USER } as { id: string; is_anonymous?: boolean } | null, uploadError = null as unknown, rpcError = null as { message: string } | null, data = "r1" as unknown } = {}) {
  const calls = { uploads: [] as { bucket: string; path: string }[], rpc: [] as { name: string; args: Record<string, unknown> }[] };
  const client: ReceiptClient = {
    auth: { getSession: async () => ({ data: { session: user ? { user } : null } }) },
    storage: {
      from: (bucket) => ({
        upload: async (path) => {
          calls.uploads.push({ bucket, path });
          return { error: uploadError };
        }
      })
    },
    rpc: async (name, args) => {
      calls.rpc.push({ name, args });
      return { data: rpcError ? null : data, error: rpcError };
    }
  };
  return { client, calls };
}

const photo = new Blob(["jpg"], { type: "image/jpeg" });

describe("Vorschläge", () => {
  it("wählt bestätigte Zuordnungen und gute Treffer vor", () => {
    expect(preselectedCandidate([{ article_id: "a", name: "A", brand_name: null, package_size: null, score: 1, source: "alias" }])?.article_id).toBe("a");
    expect(preselectedCandidate([{ article_id: "b", name: "B", brand_name: null, package_size: null, score: 0.6, source: "match" }])?.article_id).toBe("b");
    expect(preselectedCandidate([{ article_id: "c", name: "C", brand_name: null, package_size: null, score: 0.59, source: "match" }])).toBeNull();
    expect(preselectedCandidate([])).toBeNull();
    const items = draftItems(preview);
    expect(items[0].article).toEqual({ id: ARTICLE, label: "Milbona Butter · 250 g" });
    expect(items[1].article).toBeNull();
  });

  it("erklärt unbekannte Ketten", () => {
    expect(unknownChainHint({ retailer_id: null, retailer_hint: "dm" })).toMatch(/noch nicht dabei/);
    expect(unknownChainHint({ retailer_id: null, retailer_hint: "aldi" })).toMatch(/Aldi Nord oder Aldi Süd/);
    expect(unknownChainHint({ retailer_id: "lidl", retailer_hint: "lidl" })).toBeNull();
    expect(unknownChainHint({ retailer_id: null, retailer_hint: null })).toBeNull();
  });
});

describe("Prüfen vor dem Senden", () => {
  it("verlangt Kette, gültiges Datum und einen Artikel", () => {
    expect(receiptDraftProblem(draft(), today)).toBeNull();
    expect(receiptDraftProblem(draft({ retailerId: null }), today)).toBe("Bitte wähle den Markt aus.");
    expect(receiptDraftProblem(draft({ items: draftItems(preview).map((entry) => ({ ...entry, article: null })) }), today)).toMatch(/Artikel/);
    expect(receiptDraftProblem(draft({ items: draftItems(preview).map((entry) => ({ ...entry, dropped: true })) }), today)).toMatch(/mindestens eine Position/);
  });

  it("erlaubt höchstens 30 Tage alte Bons", () => {
    expect(purchaseDateProblem("2026-12-09", today)).toBeNull();
    expect(purchaseDateProblem("2026-11-09", today)).toBeNull();
    expect(purchaseDateProblem("2026-11-08", today)).toMatch(/zu alt/);
    expect(purchaseDateProblem("2026-12-10", today)).toMatch(/Zukunft/);
    expect(purchaseDateProblem("", today)).toMatch(/Kaufdatum/);
  });

  it("baut die Positionen in Reihenfolge, ohne weggelassene", () => {
    const items = draftItems(preview);
    items[1] = { ...items[1], dropped: true };
    expect(receiptBody(draft({ items }), `${USER}/${PHOTO_ID}.jpg`)).toEqual({
      retailer_id: "lidl",
      store_id: null,
      purchased_on: "2026-12-09",
      photo_path: `${USER}/${PHOTO_ID}.jpg`,
      items: [{
        line_text: "Butter 2 x 1,79 3,58 A", name: "Butter", quantity: 2, unit_price: 1.79,
        discount: 0.3, discount_text: "Lidl Plus Rabatt", is_weighed: false, article_id: ARTICLE
      }]
    });
    const weighed = receiptBody(draft(), "p").items[1];
    expect(weighed).toEqual({ line_text: "Bananen 1,13 A", name: "Bananen", quantity: 0.756, unit_price: 1.49, is_weighed: true, article_id: null });
  });
});

describe("Fehlertexte", () => {
  it("übersetzt die Fehlercodes", () => {
    expect(receiptErrorMessage({ message: "login_required" })).toBe(RECEIPT_LOGIN_MESSAGE);
    expect(receiptErrorMessage({ message: "x", code: "PGRST301" })).toBe(RECEIPT_LOGIN_MESSAGE);
    expect(receiptErrorMessage({ message: "rate_limited" })).toMatch(/morgen/);
    expect(receiptErrorMessage({ message: "duplicate" })).toBe("Diesen Bon hast du schon gesendet. Danke!");
    expect(receiptErrorMessage({ message: "photo_required" })).toBe("Bitte füge ein Foto vom Bon hinzu.");
    expect(receiptErrorMessage({ message: "photo_missing" })).toMatch(/nicht angekommen/);
    expect(receiptErrorMessage({ message: "invalid_field:purchased_on" })).toMatch(/30 Tagen/);
    expect(receiptErrorMessage({ message: "invalid_field:store_id" })).toBe("Bitte wähle den Markt aus.");
    expect(receiptErrorMessage({ message: "invalid_field:items" })).toMatch(/höchstens 100/);
    expect(receiptErrorMessage({ message: "invalid_field:items.3" })).toBe("Bitte prüfe Position 3.");
    expect(receiptErrorMessage({ message: "invalid_field:items.2.unit_price" })).toBe("Bitte prüfe Position 2 (Preis).");
    expect(receiptErrorMessage({ message: "invalid_field:lines" })).toMatch(/kein lesbarer Bontext/);
    expect(receiptErrorMessage({ message: "boom" })).toMatch(/später/);
  });
});

describe("Vorschau", () => {
  it("behält die Anmeldungspflicht bei englischen und türkischen Fehlermeldungen", async () => {
    const expired = fakeClient({ rpcError: { message: "login_required" } });
    expect(await previewReceipt(expired.client, ["Butter 1,79"], null, translator("en"))).toEqual({
      ok: false, message: "Sign in to submit a receipt.", loginRequired: true
    });
    const anonymous = fakeClient({ user: { id: USER, is_anonymous: true } });
    expect(await submitReceipt(anonymous.client, draft(), { photo, today, t: translator("tr") })).toEqual({
      ok: false, message: "Fiş göndermek için giriş yap.", loginRequired: true
    });
    expect(anonymous.calls.uploads).toHaveLength(0);
    expect(anonymous.calls.rpc).toHaveLength(0);
  });

  it("schickt die Zeilen und die gewählte Kette", async () => {
    const { client, calls } = fakeClient({ data: preview });
    const result = await previewReceipt(client, ["LIDL", "Butter 1,79 A"], "lidl");
    expect(result).toMatchObject({ ok: true, preview: { retailer_id: "lidl" } });
    expect(calls.rpc[0]).toEqual({ name: "receipt_preview", args: { p_lines: ["LIDL", "Butter 1,79 A"], p_retailer_id: "lidl" } });
  });

  it("sendet keinen leeren Bon und meldet Fehler freundlich", async () => {
    const { client, calls } = fakeClient();
    expect(await previewReceipt(client, ["", " "])).toMatchObject({ ok: false, message: expect.stringMatching(/Bontext/) });
    expect(calls.rpc).toHaveLength(0);
    const expired = fakeClient({ rpcError: { message: "login_required" } });
    expect(await previewReceipt(expired.client, ["x 1,00"])).toMatchObject({ ok: false, loginRequired: true });
  });
});

describe("Senden", () => {
  it("lädt das Foto hoch und ruft danach submit_receipt", async () => {
    const { client, calls } = fakeClient();
    const result = await submitReceipt(client, draft(), { photo, uuid: () => PHOTO_ID, today });
    expect(result).toEqual({ ok: true, id: "r1" });
    expect(calls.uploads).toEqual([{ bucket: "receipt-photos", path: `${USER}/${PHOTO_ID}.jpg` }]);
    expect(calls.rpc[0].name).toBe("submit_receipt");
    expect((calls.rpc[0].args.p_receipt as { photo_path: string }).photo_path).toBe(`${USER}/${PHOTO_ID}.jpg`);
  });

  it("verlangt Anmeldung und Foto", async () => {
    const anonymous = fakeClient({ user: { id: USER, is_anonymous: true } });
    expect(await submitReceipt(anonymous.client, draft(), { photo, today })).toEqual({ ok: false, message: RECEIPT_LOGIN_MESSAGE, loginRequired: true });
    expect(anonymous.calls.uploads).toHaveLength(0);
    const noPhoto = fakeClient();
    expect(await submitReceipt(noPhoto.client, draft(), { photo: null, today })).toMatchObject({ ok: false, message: "Bitte füge ein Foto vom Bon hinzu." });
  });

  it("nutzt das hochgeladene Foto beim nächsten Versuch wieder, außer nach photo_missing", async () => {
    const first = fakeClient({ rpcError: { message: "rate_limited" } });
    const failed = await submitReceipt(first.client, draft(), { photo, uuid: () => PHOTO_ID, today });
    expect(failed).toMatchObject({ ok: false, photoPath: `${USER}/${PHOTO_ID}.jpg` });
    const second = fakeClient();
    await submitReceipt(second.client, draft(), { photo, photoPath: failed.ok ? undefined : failed.photoPath, today });
    expect(second.calls.uploads).toHaveLength(0);
    const missing = fakeClient({ rpcError: { message: "photo_missing" } });
    expect(await submitReceipt(missing.client, draft(), { photo, uuid: () => PHOTO_ID, today })).toMatchObject({ ok: false, photoPath: undefined });
  });

  it("übersetzt den beanstandeten Positionswert und behält den privaten Pfad für einen erneuten Versuch", async () => {
    const first = fakeClient({ rpcError: { message: "invalid_field:items.2.unit_price" } });
    expect(await submitReceipt(first.client, draft(), { photo, today, uuid: () => PHOTO_ID, t: translator("tr") })).toEqual({
      ok: false, message: "2. satırı kontrol et (fiyat).", loginRequired: undefined, photoPath: `${USER}/${PHOTO_ID}.jpg`
    });
    expect(receiptErrorMessage({ message: "invalid_field:items.2.internal_value" }, translator("en"))).toBe("Please check line 2.");
  });

  it("ruft die Datenbank nicht, wenn der Upload scheitert", async () => {
    const { client, calls } = fakeClient({ uploadError: { statusCode: "500" } });
    expect(await submitReceipt(client, draft(), { photo, uuid: () => PHOTO_ID, today })).toMatchObject({ ok: false, message: expect.stringMatching(/Foto/) });
    expect(calls.rpc).toHaveLength(0);
  });
});

describe("Netto: welche Firma? (data/fixtures/receipt-netto-cases.json, gleiche Fälle auf Android und iPhone)", () => {
  for (const testCase of nettoCases.cases) {
    it(testCase.name, () => {
      const preview = { retailer_id: testCase.server, retailer_hint: testCase.server };
      const initial = initialReceiptChoice(preview, testCase.lines);
      expect(detectNetto(testCase.lines).netto || testCase.server?.startsWith("netto_") === true).toBe(testCase.netto);
      if (testCase.netto) {
        expect(initial).toEqual({ choice: NETTO_CHAIN, member: testCase.member });
      } else {
        expect(initial.member).toBeNull();
        expect(initial.choice).toBe(testCase.server);
      }
      // Wählt der Nutzer selbst Netto, gilt dieselbe Firma (auch aus Hinweisen, die allein kein Netto zeigen).
      expect(receiptNettoMember(preview, testCase.lines)).toBe(testCase.member);
    });
  }

  it("zeigt einen Eintrag Netto, keine eigene Firma in der Auswahl", () => {
    const ids = RECEIPT_CHAINS.map((chain) => chain.retailerId);
    expect(ids).toContain(NETTO_CHAIN);
    expect(ids).not.toContain("netto_md");
    expect(ids).not.toContain("netto_dansk");
    expect(receiptChain("netto_dansk")?.chainId).toBe("netto");
    expect(receiptChain("netto_md")?.name).toBe("Netto");
  });

  it("erkennt jede Firma und fragt bei Netto allein", () => {
    expect(initialReceiptChoice({ retailer_id: null, retailer_hint: null }, ["NETTO", "Marken-Discount", "Milch 1,19 A"]))
      .toEqual({ choice: NETTO_CHAIN, member: "netto_md" });
    expect(initialReceiptChoice({ retailer_id: "netto_dansk", retailer_hint: "netto_dansk" }, ["NETTO ApS & Co. KG"]))
      .toEqual({ choice: NETTO_CHAIN, member: "netto_dansk" });
    const bare = initialReceiptChoice({ retailer_id: null, retailer_hint: null }, ["Netto", "Milch 1,19 A"]);
    expect(bare).toEqual({ choice: NETTO_CHAIN, member: null });
    // Bis zur Antwort bleibt das Senden gesperrt.
    const retailerId = receiptRetailerId(bare.choice, bare.member);
    expect(retailerId).toBe(NETTO_CHAIN);
    expect(receiptDraftProblem(draft({ retailerId }), today)).toBe(NETTO_MEMBER_PROBLEM);
    expect(receiptDraftProblem(draft({ retailerId: receiptRetailerId(bare.choice, "netto_dansk") }), today)).toBeNull();
    // Eine gewählte Kette des Nutzers (p_retailer_id) ist kein Hinweis auf die Firma, nur retailer_hint.
    expect(receiptNettoMember({ retailer_hint: null }, ["Netto"])).toBeNull();
  });

  it("die gewählte Filiale entscheidet die Firma", () => {
    expect(receiptRetailerId(NETTO_CHAIN, "netto_md", "netto_dansk")).toBe("netto_dansk");
    expect(receiptRetailerId(NETTO_CHAIN, null, "netto_md")).toBe("netto_md");
    expect(receiptRetailerId(NETTO_CHAIN, "netto_dansk", null)).toBe("netto_dansk");
    expect(receiptRetailerId(NETTO_CHAIN, null, "lidl")).toBe(NETTO_CHAIN);
    expect(receiptRetailerId("lidl", "netto_md", "netto_md")).toBe("lidl");
    expect(receiptRetailerId(null, null)).toBeNull();
  });

  it("sendet die Firma als retailer_id, nie netto", async () => {
    const sent = fakeClient();
    const result = await submitReceipt(sent.client, draft({ retailerId: receiptRetailerId(NETTO_CHAIN, "netto_dansk") }), { photo, uuid: () => PHOTO_ID, today });
    expect(result).toEqual({ ok: true, id: "r1" });
    expect((sent.calls.rpc[0].args.p_receipt as { retailer_id: string }).retailer_id).toBe("netto_dansk");

    const blocked = fakeClient();
    expect(await submitReceipt(blocked.client, draft({ retailerId: receiptRetailerId(NETTO_CHAIN, null) }), { photo, today }))
      .toEqual({ ok: false, message: NETTO_MEMBER_PROBLEM });
    expect(blocked.calls.uploads).toHaveLength(0);
    expect(blocked.calls.rpc).toHaveLength(0);
  });
});
