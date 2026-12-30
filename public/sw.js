/* Cadence service worker source.
 * The production worker is generated into dist/sw.js by scripts/generate-sw.mjs
 * so its precache list and cache version match the exact built asset filenames.
 */
self.addEventListener("install", () => { self.skipWaiting(); });
