import { writeFile } from "node:fs/promises";

// Die öffentliche Originaldatei liegt als Base64 in der Pages-Konfiguration.
const encoded = process.env.GOOGLE_SITE_VERIFICATION_BASE64;
if (!encoded) throw new Error("Der Google-HTML-Nachweis fehlt in der Pages-Konfiguration.");

const bytes = Buffer.from(encoded, "base64");
const content = bytes.toString("latin1");
const match = /^google-site-verification: (google[0-9a-f]{16}\.html)(?:\r?\n)?$/.exec(content);
if (bytes.toString("base64") !== encoded || match?.[0] !== content) {
  throw new Error("Der Google-HTML-Nachweis hat ein ungültiges Format.");
}

try {
  await writeFile(new URL(`../dist/${match[1]}`, import.meta.url), bytes, { flag: "wx" });
} catch (error) {
  throw new Error(`Der Google-HTML-Nachweis konnte nicht zum Pages-Artefakt hinzugefügt werden (${error.code ?? "Dateifehler"}).`);
}
