import { describe, expect, it } from "vitest";
import { kiBasicImageUrl, setBasicImages } from "./kiBasics";

describe("Basics-Bilder aus der Datenbank", () => {
  it("liefert Detail- und Kartenbild aus basic_images und nichts Eingebautes", () => {
    expect(kiBasicImageUrl("milk_35")).toBeUndefined();
    setBasicImages([
      { basic_type: "milk_35", image_url: "https://x.supabase.co/storage/v1/object/public/packshots/ki/basic-milk_35-rpc-regen34.jpg", thumb_url: "https://x.supabase.co/storage/v1/object/public/packshots/ki/basic-milk_35-rpc-regen34-400.jpg" },
      { basic_type: "butter_250", image_url: "http://unsicher.example/butter.jpg", thumb_url: "http://unsicher.example/butter-400.jpg" }
    ]);
    expect(kiBasicImageUrl("milk_35")).toMatch(/basic-milk_35-rpc-regen34\.jpg$/);
    expect(kiBasicImageUrl("milk_35", { thumb: true })).toMatch(/-400\.jpg$/);
    expect(kiBasicImageUrl("butter_250")).toBeUndefined();
  });
});
