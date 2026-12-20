import { mkdir, writeFile } from "node:fs/promises";

const { APPLE_TEAM_ID: team, PF_BUNDLE_ID: bundle } = process.env;
if (!team || team.length !== 10 || /[^A-Z0-9]/.test(team)) throw new Error("Ungültige APPLE_TEAM_ID für AASA.");
if (!bundle || bundle.length > 255 || !bundle.includes(".") || bundle.split(".").some((part) => !part || /[^A-Za-z0-9-]/.test(part))) {
  throw new Error("Ungültige PF_BUNDLE_ID für AASA.");
}

const aasa = {
  applinks: {
    details: [{
      appIDs: [`${team}.${bundle}`],
      components: ["/einladung/", "/app/"].map((path) => ({ "/": path, "?": { einladung: "????????" } }))
    }]
  }
};

const directory = new URL("../dist/.well-known/", import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(new URL("apple-app-site-association", directory), `${JSON.stringify(aasa, null, 2)}\n`);
