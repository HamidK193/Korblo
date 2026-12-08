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
