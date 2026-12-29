import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const script = readFileSync(new URL("../public/app-forward.js", import.meta.url), "utf8");

function runForward(path) {
  const location = new URL(path, "https://korblo.example");
  const replace = vi.fn();
  runInNewContext(script, {
    URL,
    URLSearchParams,
    window: { location: { search: location.search, hash: location.hash, replace } },
    document: { baseURI: location.href }
  });
  return replace;
}

describe("Weiterleitung vor dem Laden der Erklärungsseite", () => {
  it.each(["gclid", "dclid", "gbraid", "wbraid", "fbclid", "ttclid", "msclkid"])(
    "lässt Kampagnenklicks mit %s auf der Erklärungsseite",
    (clickId) => expect(runForward(`/?utm_source=kampagne&${clickId}=beispiel#preise`)).not.toHaveBeenCalled()
  );

  it("öffnet alte Korb-Links samt Kampagnenparametern in der App", () => {
    expect(runForward("/?ttclid=beispiel&cart=artikel%3A1#korb"))
      .toHaveBeenCalledWith("https://korblo.example/app/?ttclid=beispiel&cart=artikel%3A1#korb");
  });

  it("bewahrt den bisherigen Einladungs- und Konto-Einstieg", () => {
    expect(runForward("/?einladung=ABCD2345")).toHaveBeenCalledWith("https://korblo.example/app/?einladung=ABCD2345");
    expect(runForward("/?code=beispiel")).toHaveBeenCalledWith("https://korblo.example/app/?code=beispiel");
    expect(runForward("/#gruppen")).toHaveBeenCalledWith("https://korblo.example/app/#gruppen");
  });
});
