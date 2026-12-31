import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    preact(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icons/icon-192.png", "icons/icon-512.png"],
      manifest: {
        name: "離線防災",
        short_name: "離線防災",
        description: "離線查詢避難處所、防空避難、AED 與官方防災指引。不能取代國家級警報。",
        lang: "zh-Hant-TW",
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: "#10231c",
        theme_color: "#10231c",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      },
      workbox: {
        clientsClaim: true,
        navigateFallback: "index.html",
        globPatterns: ["**/*.{js,css,html,png,svg,webmanifest}"],
        globIgnores: ["**/data/**", "**/handbooks/**", "**/__cursor/**"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.includes("/data/") ||
              url.pathname.includes("/handbooks/") ||
              url.pathname.includes("/alerts/") ||
              url.pathname.includes("/__cursor/assets/"),
            handler: "CacheFirst",
            options: {
              cacheName: "offline-prep-data",
              expiration: { maxEntries: 160 },
            },
          },
        ],
      },
    }),
  ],
  build: {
    target: "es2018",
    sourcemap: false,
  },
});
