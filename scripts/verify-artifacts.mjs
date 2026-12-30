import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { inflateRawSync } from "node:zlib";
import { crc32 } from "./zip-lib.mjs";

const root = resolve(import.meta.dirname, "..");
const releaseDir = resolve(root, "release");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const errors = [];
const checks = [];

function check(condition, message) {
  if (condition) checks.push(`PASS ${message}`);
  else errors.push(`FAIL ${message}`);
}

function readZip(file) {
  const buf = readFileSync(file);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("ZIP end-of-central-directory record not found");
  const total = buf.readUInt16LE(eocd + 10);
  const centralOffset = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  let pos = centralOffset;
  for (let n = 0; n < total; n += 1) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) throw new Error("Invalid ZIP central directory header");
    const method = buf.readUInt16LE(pos + 10);
    const expectedCrc = buf.readUInt32LE(pos + 16);
    const compSize = buf.readUInt32LE(pos + 20);
    const size = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOffset = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const compressed = buf.subarray(dataStart, dataStart + compSize);
    let data;
    if (method === 0) data = Buffer.from(compressed);
    else if (method === 8) data = inflateRawSync(compressed);
    else throw new Error(`Unsupported ZIP compression method ${method} for ${name}`);
    if (data.length !== size) throw new Error(`Uncompressed size mismatch for ${name}`);
    if (crc32(data) !== expectedCrc) throw new Error(`CRC mismatch for ${name}`);
    entries.set(name, data);
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

const sourceName = `Cadence-v${pkg.version}-source.zip`;
const webName = `Cadence-v${pkg.version}-web.zip`;
const sumsFile = resolve(releaseDir, "SHA256SUMS.txt");
check(existsSync(sumsFile), "release/SHA256SUMS.txt exists");
if (existsSync(sumsFile)) {
  const sums = new Map(readFileSync(sumsFile, "utf8").trim().split(/\r?\n/).map((line) => {
    const match = /^([a-f0-9]{64})  (.+)$/.exec(line);
    if (!match) throw new Error(`Malformed checksum line: ${line}`);
    return [match[2], match[1]];
  }));
  for (const name of [sourceName, webName]) {
    const file = resolve(releaseDir, name);
    check(existsSync(file), `release/${name} exists`);
    if (!existsSync(file)) continue;
    const actual = createHash("sha256").update(readFileSync(file)).digest("hex");
    check(sums.get(name) === actual, `SHA-256 matches for ${name}`);
  }
}

try {
  const source = readZip(resolve(releaseDir, sourceName));
  for (const required of ["package.json", "package-lock.json", "README.md", "LICENSE", "CHANGELOG.md", "HANDOFF.md", "src/App.tsx", "src/pages/ReviewPage.tsx", "src/pages/DataPage.tsx", "public/manifest.webmanifest", "public/sw.js", "scripts/generate-sw.mjs", "scripts/package-release.mjs", "scripts/release-assets.mjs", "scripts/verify-desktop-build.mjs", "scripts/verify-release-manifest.mjs", "tests/unit/release-manifest.test.ts", "docs/RELEASE_HARDENING.md", "docs/B09_VALIDATION_PACK.md", "docs/hero-banner.svg", "docs/screenshots/01-home.png", "docs/screenshots/04-review.png", "docs/screenshots/08-mobile-workbench.png", ".github/workflows/pages.yml", ".github/workflows/desktop.yml", "desktop/package.json", "desktop/package-lock.json", "desktop/main.cjs", "desktop/preload.cjs", "desktop/build/icon.ico", "desktop/build/icon.icns", "desktop/build/icon.png", "desktop/build/icons/16x16.png", "desktop/build/icons/512x512.png", "scripts/smoke-desktop.mjs"]) {
    check(source.has(required), `source ZIP contains ${required}`);
  }
  check(![...source.keys()].some((name) => /^(node_modules|dist|release|test-results)\//.test(name) || /(^|\/)node_modules\//.test(name)), "source ZIP excludes node_modules, dist, release and test output");
  check(![...source.keys()].some((name) => /^release\/desktop\//.test(name)), "source ZIP excludes built desktop installers");
  check(source.size > 35, `source ZIP has a complete file tree (${source.size} members)`);
  let desktopSource = {};
  try { desktopSource = JSON.parse(source.get("desktop/package.json")?.toString("utf8") ?? "{}"); } catch { desktopSource = {}; }
  check(desktopSource.version === pkg.version, "source ZIP desktop version matches root version");
  const desktopBuild = JSON.stringify(desktopSource.build ?? {});
  for (const target of ['"nsis"', '"portable"', '"dmg"', '"zip"', '"AppImage"', '"deb"']) {
    check(desktopBuild.includes(target), `source ZIP desktop config includes target ${target}`);
  }
  const sourceReadme = source.get("README.md")?.toString("utf8") ?? "";
  check(!/href="docs\/INSTALL\.md#/.test(sourceReadme) && sourceReadme.includes(`releases/download/v${pkg.version}/`), "source ZIP README points download links at the tagged release assets");
  check(sourceReadme.includes("https://purysho.github.io/Cadence/"), "source ZIP README links the live Cadence demo");
  check(!sourceReadme.includes("releases/latest/download"), "source ZIP README avoids ambiguous latest-release links");
  console.log(`Source ZIP: ${source.size} members`);
} catch (error) { errors.push(`FAIL source ZIP integrity: ${error instanceof Error ? error.message : String(error)}`); }

try {
  const web = readZip(resolve(releaseDir, webName));
  for (const required of ["index.html", "sw.js", "manifest.webmanifest", ".nojekyll", "icons/icon-192.png", "icons/icon-512.png", "icons/icon.svg"]) {
    check(web.has(required), `web ZIP contains ${required}`);
  }
  check([...web.keys()].some((name) => /^assets\/.+\.js$/.test(name)), "web ZIP contains a bundled JavaScript asset");
  check([...web.keys()].some((name) => /^assets\/.+\.css$/.test(name)), "web ZIP contains a bundled stylesheet");
  check(!web.has("CNAME"), "web ZIP does not impose a project-specific CNAME");
  check(![...web.keys()].some((name) => /^(src|tests|node_modules|release|desktop)\//.test(name)), "web ZIP contains only built output");
  if (web.has("manifest.webmanifest")) {
    const manifest = JSON.parse(web.get("manifest.webmanifest").toString("utf8"));
    check(manifest.icons?.some((icon) => icon.sizes === "192x192") && manifest.icons?.some((icon) => icon.sizes === "512x512"), "manifest declares 192 and 512 icons");
    check(manifest.start_url === "./" && manifest.scope === "./", "manifest uses portable relative start_url and scope");
  }
  if (web.has("sw.js")) {
    const sw = web.get("sw.js").toString("utf8");
    for (const file of ["index.html", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"]) {
      const listed = [...web.keys()].some((name) => name === file) && sw.includes(`./${file}`);
      check(listed, `service worker precaches ${file}`);
    }
    check(sw.includes('addEventListener("fetch"') && sw.includes("caches.open"), "service worker implements caching and fetch handling");
  }
  const html = web.get("index.html")?.toString("utf8") ?? "";
  check(html.includes("Content-Security-Policy") && html.includes('rel="manifest"'), "index.html includes CSP and manifest link");
  check(!/(?:src|href)="https?:\/\//i.test(html), "index.html loads no remote scripts or styles");
  console.log(`Web ZIP: ${web.size} members`);
} catch (error) { errors.push(`FAIL web ZIP integrity: ${error instanceof Error ? error.message : String(error)}`); }

const hero = resolve(root, "docs/hero-banner.svg");
const screenshots = ["01-home", "02-workbench", "03-finalise-dialog", "04-review", "05-data", "06-help", "07-library", "08-mobile-workbench"];
check(existsSync(hero), "docs/hero-banner.svg exists");
for (const shot of screenshots) {
  const file = resolve(root, `docs/screenshots/${shot}.png`);
  check(existsSync(file) && statPng(file), `docs/screenshots/${shot}.png is a non-empty PNG`);
}

function statPng(file) {
  const data = readFileSync(file);
  return data.length > 1000 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
}

for (const line of checks) console.log(line);
if (errors.length > 0) {
  for (const line of errors) console.error(line);
  console.error(`Artifact verification failed with ${errors.length} error(s).`);
  process.exit(1);
}
console.log(`Artifact verification passed: ${checks.length} checks.`);
