import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Basispfad der Website:
// - lokal: "/"
// - GitHub Pages ohne eigene Domain: Unterordner "/Preisfuchs/"
// - GitHub Pages mit eigener Domain (Repo-Variable PAGES_CUSTOM_DOMAIN gesetzt,
//   z. B. "korblo.de"): "/"
const onPages = process.env.GITHUB_PAGES === "true";
const customDomain = (process.env.PAGES_CUSTOM_DOMAIN ?? "").trim();

export default defineConfig({
  base: onPages && !customDomain ? "/Preisfuchs/" : "/",
  plugins: [react()],
  // Zwei Seiten: Erklärungsseite (/) und Web-App (/app/).
  build: {
    rollupOptions: {
      input: {
        landing: resolve(import.meta.dirname, "index.html"),
        app: resolve(import.meta.dirname, "app/index.html")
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
