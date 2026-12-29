import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Basispfad der Website:
// - lokal: "/"
// - GitHub Pages ohne eigene Domain: Unterordner "/Preisfuchs/"
// - GitHub Pages mit eigener Domain (Repo-Variable PAGES_CUSTOM_DOMAIN gesetzt,
//   z. B. "korblo.de"): "/"
const onPages = process.env.GITHUB_PAGES === "true";
const customDomain = (process.env.PAGES_CUSTOM_DOMAIN ?? "").trim();

// Rechtsseiten liegen als fertiges HTML in public/ (impressum/, datenschutz/, support/). Der Dev-Server
// würde für /impressum/ sonst die Erklärungsseite liefern; GitHub Pages und `vite preview` finden index.html selbst.
const LEGAL_PAGE = /^\/(impressum|datenschutz|support|datenquellen)\/?(?:index\.html)?(\?.*)?$/;
function legalPagesInDev(): Plugin {
  return {
    name: "korblo-legal-pages",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const match = req.url?.match(LEGAL_PAGE);
        if (match) req.url = `/${match[1]}/index.html${match[2] ?? ""}`;
        next();
      });
    }
  };
}

export default defineConfig({
  base: onPages && !customDomain ? "/Preisfuchs/" : "/",
  plugins: [react(), legalPagesInDev()],
  // Erklärungsseite, Web-App und eigenständige Einstiege.
  build: {
    rollupOptions: {
      input: {
        landing: resolve(import.meta.dirname, "index.html"),
        app: resolve(import.meta.dirname, "app/index.html"),
        invite: resolve(import.meta.dirname, "einladung/index.html"),
        android: resolve(import.meta.dirname, "android/index.html"),
        iphone: resolve(import.meta.dirname, "iphone/index.html"),
        comparison: resolve(import.meta.dirname, "einkaufskosten-vergleichen/index.html"),
        // Partner-Seite vom Flyer (docs/marketing/partner-vor-ort.md)
        cafe: resolve(import.meta.dirname, "cafe/index.html")
      }
    }
  },
  server: {
    port: 5173,
    strictPort: false,
    fs: {
      allow: [".."]
    }
  },
  preview: {
    allowedHosts: true
  }
});
