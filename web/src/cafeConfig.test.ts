import { describe, expect, it } from "vitest";
import { CAFE_PAGE, platformOf, storeButtons } from "./cafeConfig";

const live = { storesLive: true, appStoreUrl: "https://apps.apple.com/app/apple-store/id1?pt=1&ct=cafe-lb&mt=8", playStoreUrl: CAFE_PAGE.playStoreUrl };

describe("Seite /cafe", () => {
  it("vor dem Store-Start keine Store-Knöpfe", () => {
    expect(CAFE_PAGE.storesLive).toBe(false);
    expect(storeButtons(CAFE_PAGE, "ios")).toEqual([]);
  });

  it("Play-Link trägt die Kampagne cafe-lb", () => {
    expect(CAFE_PAGE.playStoreUrl).toContain("id=de.korblo.app");
    expect(decodeURIComponent(CAFE_PAGE.playStoreUrl)).toContain("utm_campaign=cafe-lb");
  });

  it("erkennt das Gerät", () => {
    expect(platformOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("ios");
    expect(platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe("ios");
    expect(platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe("other");
    expect(platformOf("Mozilla/5.0 (Linux; Android 15; Pixel 9)")).toBe("android");
    expect(platformOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("other");
  });

  it("nach dem Schalter: passender Store zuerst", () => {
    expect(storeButtons(live, "android").map((button) => [button.store, button.primary])).toEqual([["google_play", true], ["app_store", false]]);
    expect(storeButtons(live, "ios").map((button) => [button.store, button.primary])).toEqual([["app_store", true], ["google_play", false]]);
    expect(storeButtons(live, "other").every((button) => !button.primary)).toBe(true);
  });

  it("ohne App-Store-Adresse nur Google Play", () => {
    expect(storeButtons({ ...live, appStoreUrl: "" }, "ios").map((button) => button.store)).toEqual(["google_play"]);
  });
});
