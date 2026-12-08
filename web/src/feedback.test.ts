import { describe, expect, it } from "vitest";
import {
  LOGIN_REQUIRED_MESSAGE,
  MAX_PHOTO_BYTES,
  emptyDraft,
  feedbackBody,
  feedbackErrorMessage,
  feedbackPhotoPath,
  parsePrice,
  sendFeedback,
  validateFeedback,
  type FeedbackClient,
  type FeedbackContext
} from "./feedback";

const USER = "11111111-2222-4333-8444-555555555555";
const OBSERVATION = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const PHOTO_ID = "99999999-8888-4777-8666-555555555555";
const today = new Date(2026, 11, 8, 21, 30);
const product: FeedbackContext = { productRef: "butter_250", productName: "Butter 250 g" };
const offer: FeedbackContext = { ...product, observationId: OBSERVATION, retailerName: "Lidl", offer: true };

describe("Eingaben prüfen", () => {
  it("liest Preise mit Komma oder Punkt", () => {
    expect(parsePrice("1,79")).toBe(1.79);
    expect(parsePrice(" 2.5 € ")).toBe(2.5);
    expect(parsePrice("0")).toBeNull();
    expect(parsePrice("1,999")).toBeNull();
    expect(parsePrice("1000")).toBeNull();
  });

  it("verlangt außer bei Angeboten eine Angabe oder ein Foto", () => {
    expect(validateFeedback(emptyDraft("name"), product, null, today)?.field).toBe("message");
    expect(validateFeedback({ ...emptyDraft("name"), suggestedText: "Milbona Butter" }, product, null, today)).toBeNull();
    expect(validateFeedback(emptyDraft("image"), product, { type: "image/jpeg", size: 1000 }, today)).toBeNull();
    expect(validateFeedback(emptyDraft("offer_ended"), offer, null, today)).toBeNull();
  });

  it("erlaubt die Angebots-Arten nur an einem Angebotspreis", () => {
    expect(validateFeedback(emptyDraft("offer_ended"), product, null, today)?.field).toBe("kind");
    expect(validateFeedback(emptyDraft("offer_ended"), { ...offer, observationId: "demo-1" }, null, today)?.field).toBe("kind");
  });

  it("prüft Preis, Datum und Foto", () => {
    expect(validateFeedback({ ...emptyDraft("price"), suggestedPrice: "abc" }, product, null, today)?.field).toBe("price");
    expect(validateFeedback(emptyDraft("offer_end_date"), offer, null, today)?.field).toBe("date");
    expect(validateFeedback({ ...emptyDraft("offer_end_date"), suggestedDate: "2027-06-01" }, offer, null, today)?.field).toBe("date");
    expect(validateFeedback({ ...emptyDraft("offer_end_date"), suggestedDate: "2026-12-12" }, offer, null, today)).toBeNull();
    expect(validateFeedback(emptyDraft("other"), product, { type: "image/heic", size: 1000 }, today)?.field).toBe("photo");
    expect(validateFeedback(emptyDraft("other"), product, { type: "image/png", size: MAX_PHOTO_BYTES + 1 }, today)?.field).toBe("photo");
  });
});

describe("Anfrage bauen", () => {
  it("lässt leere Felder weg", () => {
    expect(feedbackBody(product, { ...emptyDraft("name"), message: "  ", suggestedText: " Milbona Butter " })).toEqual({
      p_kind: "name",
      p_product_ref: "butter_250",
      p_product_name: "Butter 250 g",
      p_suggested_text: "Milbona Butter"
    });
  });

  it("sendet Preis, Beobachtung, Händler und Foto", () => {
    const body = feedbackBody({ ...offer, articleId: "keine-uuid", gtin: "4001234567890" }, { ...emptyDraft("price"), suggestedPrice: "1,79", suggestedText: "ignoriert" }, `${USER}/${PHOTO_ID}.jpg`);
    expect(body).toEqual({
      p_kind: "price",
      p_product_ref: "butter_250",
      p_product_name: "Butter 250 g",
      p_observation_id: OBSERVATION,
      p_gtin: "4001234567890",
      p_retailer_name: "Lidl",
      p_suggested_price: 1.79,
      p_photo_path: `${USER}/${PHOTO_ID}.jpg`
    });
  });

  it("sendet das Enddatum nur bei „Angebot gilt bis“", () => {
    expect(feedbackBody(offer, { ...emptyDraft("offer_end_date"), suggestedDate: "2026-12-12" }).p_suggested_date).toBe("2026-12-12");
    expect(feedbackBody(offer, { ...emptyDraft("offer_ended"), suggestedDate: "2026-12-12" }).p_suggested_date).toBeUndefined();
  });

  it("baut den Fotopfad im eigenen Ordner", () => {
    expect(feedbackPhotoPath(USER, "image/webp", () => PHOTO_ID.toUpperCase())).toBe(`${USER}/${PHOTO_ID}.webp`);
  });
});

describe("Fehlertexte", () => {
  it("übersetzt die Meldungen des Servers", () => {
    expect(feedbackErrorMessage({ message: "login_required" })).toBe(LOGIN_REQUIRED_MESSAGE);
    expect(feedbackErrorMessage({ message: "JWT expired", code: "PGRST301" })).toBe(LOGIN_REQUIRED_MESSAGE);
    expect(feedbackErrorMessage({ message: "duplicate" })).toMatch(/letzten Stunde/);
    expect(feedbackErrorMessage({ message: "rate_limited" })).toMatch(/später/);
    expect(feedbackErrorMessage({ message: "photo_missing" })).toMatch(/Foto/);
    expect(feedbackErrorMessage({ message: "invalid_field:suggested_price" })).toBe("Bitte prüfe das Feld „Richtiger Preis“.");
    expect(feedbackErrorMessage({ message: "invalid_field:product_ref" })).toMatch(/neu/);
    expect(feedbackErrorMessage({ message: "boom" })).toMatch(/nicht gesendet/);
  });
});

function fakeClient({ user = { id: USER } as { id: string; is_anonymous?: boolean } | null, uploadError = null as unknown, rpcError = null as { message: string } | null } = {}) {
  const calls = { uploads: [] as { bucket: string; path: string; options: unknown }[], rpc: [] as Record<string, unknown>[] };
  const client: FeedbackClient = {
    auth: { getSession: async () => ({ data: { session: user ? { user } : null } }) },
    storage: {
      from: (bucket) => ({
        upload: async (path, _body, options) => {
          calls.uploads.push({ bucket, path, options });
          return { error: uploadError };
        }
      })
    },
    rpc: async (_name, args) => {
      calls.rpc.push(args);
      return rpcError ? { data: null, error: rpcError } : { data: [{ id: "f1", status: "open", created_at: "2026-12-08" }], error: null };
    }
  };
  return { client, calls };
}

const photo = new Blob(["x"], { type: "image/jpeg" });
const draft = { ...emptyDraft("price"), suggestedPrice: "1,79" };

describe("Senden", () => {
  it("lädt das Foto hoch und ruft danach die Datenbank auf", async () => {
    const { client, calls } = fakeClient();
    const result = await sendFeedback(client, product, draft, { photo, uuid: () => PHOTO_ID, today });
    expect(result).toEqual({ ok: true, id: "f1" });
    expect(calls.uploads).toEqual([{ bucket: "feedback-photos", path: `${USER}/${PHOTO_ID}.jpg`, options: { contentType: "image/jpeg", upsert: false } }]);
    expect(calls.rpc[0]).toMatchObject({ p_kind: "price", p_suggested_price: 1.79, p_photo_path: `${USER}/${PHOTO_ID}.jpg` });
  });

  it("sendet ohne Foto nichts an Storage", async () => {
    const { client, calls } = fakeClient();
    expect((await sendFeedback(client, offer, emptyDraft("offer_ended"), { today })).ok).toBe(true);
    expect(calls.uploads).toHaveLength(0);
    expect(calls.rpc[0]).toMatchObject({ p_kind: "offer_ended", p_observation_id: OBSERVATION });
  });

  it("verlangt eine echte Anmeldung", async () => {
    for (const user of [null, { id: USER, is_anonymous: true }]) {
      const { client, calls } = fakeClient({ user });
      expect(await sendFeedback(client, product, draft, { today })).toEqual({ ok: false, message: LOGIN_REQUIRED_MESSAGE, loginRequired: true });
      expect(calls.rpc).toHaveLength(0);
    }
  });

  it("prüft vor dem Senden", async () => {
    const { client, calls } = fakeClient();
    const result = await sendFeedback(client, product, emptyDraft("name"), { today });
    expect(result.ok).toBe(false);
    expect(calls.rpc).toHaveLength(0);
  });

  it("meldet einen fehlgeschlagenen Upload, ohne die Datenbank zu rufen", async () => {
    const { client, calls } = fakeClient({ uploadError: { statusCode: "500", message: "boom" } });
    const result = await sendFeedback(client, product, draft, { photo, uuid: () => PHOTO_ID, today });
    expect(result).toMatchObject({ ok: false, message: expect.stringMatching(/Foto/) });
    expect(calls.rpc).toHaveLength(0);
  });

  it("gibt das hochgeladene Foto für den nächsten Versuch zurück und nutzt es wieder", async () => {
    const first = fakeClient({ rpcError: { message: "rate_limited" } });
    const failed = await sendFeedback(first.client, product, draft, { photo, uuid: () => PHOTO_ID, today });
    expect(failed).toMatchObject({ ok: false, photoPath: `${USER}/${PHOTO_ID}.jpg` });

    const second = fakeClient();
    const photoPath = failed.ok ? undefined : failed.photoPath;
    expect((await sendFeedback(second.client, product, draft, { photo, photoPath, today })).ok).toBe(true);
    expect(second.calls.uploads).toHaveLength(0);
    expect(second.calls.rpc[0].p_photo_path).toBe(`${USER}/${PHOTO_ID}.jpg`);
  });

  it("lädt nach „photo_missing“ neu hoch und erkennt abgelaufene Anmeldung", async () => {
    const missing = fakeClient({ rpcError: { message: "photo_missing" } });
    expect(await sendFeedback(missing.client, product, draft, { photo, uuid: () => PHOTO_ID, today })).toMatchObject({ ok: false, photoPath: undefined });
    const expired = fakeClient({ rpcError: { message: "login_required" } });
    expect(await sendFeedback(expired.client, product, draft, { today })).toMatchObject({ ok: false, loginRequired: true });
  });
});
