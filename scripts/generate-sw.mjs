import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = resolve(dir, name);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

const files = walk(dist).map((full) => relative(dist, full).split(sep).join("/")).sort();
if (!files.includes("index.html")) {
  console.error("dist/index.html is missing. Run vite build before generating the service worker.");
  process.exit(1);
}
const urls = ["./", ...files.filter((f) => f !== "sw.js").map((f) => `./${f}`)];
const hash = createHash("sha256");
for (const file of files.filter((f) => f !== "sw.js")) hash.update(file).update("\0").update(readFileSync(resolve(dist, file))).update("\0");
const version = hash.digest("hex").slice(0, 12);

const source = `/* Cadence service worker — generated for this production build. */
const VERSION = ${JSON.stringify(version)};
const CACHE = \`cadence-shell-\${VERSION}\`;
const PRECACHE = ${JSON.stringify(urls, null, 2)};

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(PRECACHE.map((path) => new URL(path, self.registration.scope).href));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("cadence-shell-") && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/sw.js")) return;

  const scopeUrl = new URL("./", self.registration.scope);
  const indexUrl = new URL("index.html", scopeUrl).href;
  const isNavigation = request.mode === "navigate";

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (isNavigation) {
      const cachedShell = await cache.match(indexUrl);
      if (cachedShell) return cachedShell;
      try {
        return await fetch(request);
      } catch {
        return new Response("Cadence is offline and its app shell is not cached yet.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
    }
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok && url.origin === self.location.origin) {
        const copy = response.clone();
        void cache.put(request, copy);
      }
      return response;
    } catch {
      return new Response("", { status: 504, statusText: "Offline" });
    }
  })());
});
`;
writeFileSync(resolve(dist, "sw.js"), source);
console.log(`Generated dist/sw.js for ${urls.length} precached URLs (cache version ${version}).`);
