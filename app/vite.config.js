import { appendFileSync, writeFileSync } from "node:fs";
import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { VitePWA } from "vite-plugin-pwa";
import { APP_VERSION } from "./src/version.js";
import { alertsMiddleware } from "./server/alerts-proxy.mjs";
import { securityHeadersMiddleware } from "./server/security-headers.mjs";

function reloadClientsOnActivate() {
  return {
    name: "reload-clients-on-activate",
    closeBundle: {
      order: "post",
      handler() {
      // Runs after VitePWA writes sw.js. Old prompt-mode pages never listen
      // for controllerchange, so the new worker reloads open windows itself.
      // IndexedDB and the offline-prep-data cache are left untouched.
      appendFileSync(
        new URL("./dist/sw.js", import.meta.url),
        `
self.addEventListener("install",()=>{self.skipWaiting()});
self.addEventListener("activate",(event)=>{event.waitUntil(self.clients.claim().then(()=>{setTimeout(()=>{self.clients.matchAll({type:"window",includeUncontrolled:true}).then((windows)=>{windows.forEach((client)=>{client.navigate(client.url).catch(()=>{});});});},0);}));});
`,
      );
      },
    },
  };
}

function alertsProxy() {
  return {
    name: "alerts-proxy",
    configureServer(server) {
      server.middlewares.use(securityHeadersMiddleware());
      server.middlewares.use(alertsMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(securityHeadersMiddleware());
      server.middlewares.use(alertsMiddleware());
    },
  };
}

function writeVersionFile() {
  return {
    name: "write-version-json",
    closeBundle() {
      writeFileSync(
        new URL("./dist/version.json", import.meta.url),
        `${JSON.stringify({ version: APP_VERSION }, null, 2)}\n`,
      );
    },
  };
}

export default defineConfig({
  plugins: [
    preact(),
    alertsProxy(),
    writeVersionFile(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false,
      includeAssets: ["icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png"],
      manifest: {
        name: "DaiOne",
        short_name: "DaiOne",
        description: "離線查詢避難處所、防空避難、AED 與官方防災指引。不能取代國家級警報。",
        lang: "zh-Hant-TW",
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: "#f3ede3",
        theme_color: "#f3ede3",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallback: "index.html",
        globPatterns: ["**/*.{js,css,html,png,svg,webmanifest,txt,md}"],
        globIgnores: [
          "**/data/**",
          "**/handbooks/**",
          "**/__cursor/**",
          "**/version.json",
          "**/service-worker.js",
          "**/serviceworker.js",
        ],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.endsWith("/version.json"),
            handler: "NetworkFirst",
            options: {
              cacheName: "daione-version",
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 2 },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname === "/api/alerts",
            handler: "NetworkFirst",
            options: {
              cacheName: "daione-live-alerts",
              networkTimeoutSeconds: 8,
              expiration: { maxEntries: 2, maxAgeSeconds: 60 * 30 },
            },
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.includes("/data/") ||
              url.pathname.includes("/handbooks/") ||
              url.pathname.includes("/alerts/") ||
              url.pathname.includes("/__cursor/assets/"),
            handler: "CacheFirst",
            options: {
              cacheName: "offline-prep-data",
              expiration: { maxEntries: 240 },
            },
          },
        ],
      },
    }),
    reloadClientsOnActivate(),
  ],
  build: {
    target: "es2018",
    sourcemap: false,
  },
});
