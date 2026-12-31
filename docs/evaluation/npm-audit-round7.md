# 第 7 輪 npm audit

日期：2026-12-31。目錄：`app/`。

## 升級前

- `npm audit --omit=dev`：0 項。
- 完整 `npm audit`：10 項，1 critical、2 high、7 moderate。都在開發用套件：`vite` 6.2.0、`glob`、`minimatch`、`css-what`、`domutils`、`css-select`、`node-html-parser`、`@preact/preset-vite`。

## 這次做了什麼

- `vite` 從 6.2.0 升到 6.4.6。這是 6.x 的修補版，沒有改正式相依。
- `@preact/preset-vite` 從原本鎖定版升到 2.10.6。
- `npm audit fix` 沒有改掉 `glob` 與 `minimatch`。`workbox-build` 7.4.1 宣告 `glob` `^11.0.1`，而 `glob` 11 沒有已修補版本。
- 因此在 `package.json` 加上 `overrides.glob` = `15.0.20`。這個版本帶入已修補的 `minimatch` 11.0.33。這只影響建置，不進入使用者下載的正式程式。
- 沒有執行 `npm audit fix --force`。它會把 `@preact/preset-vite` 降到 2.9.4，屬於破壞性變更。
- `vite-plugin-pwa` 維持 0.21.1。2.0.0 是主版本升級，這次沒有改。

## 升級後

- `npm audit --omit=dev`：0 項。
- 完整 `npm audit`：6 項，4 moderate、2 high。`glob` 與 `minimatch` 已不在通報裡。

完整輸出：

```
# npm audit report

css-what  2.0.0 - 8.0.0
Severity: moderate
css-what accepts and re-emits raw CSS structural delimiters in selectors (scope-escape / CSS injection in consumers) - https://github.com/advisories/GHSA-4x64-245j-54h4
css-what: Deeply nested selectors overflow the parser call stack - https://github.com/advisories/GHSA-2xp8-p559-r942
css-what: Serializing deeply nested selector ASTs exhausts the call stack - https://github.com/advisories/GHSA-9j36-46c5-8qff
fix available via `npm audit fix --force`
Will install @preact/preset-vite@2.9.4, which is a breaking change
node_modules/css-what
  css-select  <=6.0.0
  Depends on vulnerable versions of css-what
  Depends on vulnerable versions of domutils
  node_modules/css-select
    node-html-parser  3.0.0 - 9.0.19
    Depends on vulnerable versions of css-select
    node_modules/node-html-parser
      vite-prerender-plugin  *
      Depends on vulnerable versions of node-html-parser
      node_modules/vite-prerender-plugin
        @preact/preset-vite  >=2.10.0
        Depends on vulnerable versions of vite-prerender-plugin
        node_modules/@preact/preset-vite

domutils  <=4.0.2
Severity: high
domutils: Many nodes from deeply nested or wide documents cause excessive CPU use in removeSubsets() - https://github.com/advisories/GHSA-42h4-gpjh-8xhf
domutils: Deeply nested documents make find() and findAll() take quadratic time - https://github.com/advisories/GHSA-qx47-vpjg-465w
domutils: Deeply nested documents overflow the call stack during text extraction - https://github.com/advisories/GHSA-f3vc-4w2g-4762
domutils: Deeply nested documents overflow the call stack in findOne(), existsOne() and getElementById() - https://github.com/advisories/GHSA-5pwf-qwq7-cwxj
domutils: Comparing the positions of deeply nested nodes takes quadratic time - https://github.com/advisories/GHSA-pvqx-4ghw-x6gp
domutils: Nested feed items multiply media objects in getFeed() - https://github.com/advisories/GHSA-67qx-9g9r-35qr
fix available via `npm audit fix --force`
Will install @preact/preset-vite@2.9.4, which is a breaking change
node_modules/domutils

6 vulnerabilities (4 moderate, 2 high)

To address all issues (including breaking changes), run:
  npm audit fix --force
```

剩下的 6 項都來自 `@preact/preset-vite` 2.10.6 的預先渲染鏈：`vite-prerender-plugin` → `node-html-parser` → `css-select` → `css-what` / `domutils`。這些套件只在建置時解析我們自己的 HTML。公開前若上游釋出已修補、且不必降版的版本，再升級。
