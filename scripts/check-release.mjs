import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const failures = [];
const passes = [];
const check = (ok, label) => (ok ? passes : failures).push(`${ok ? "PASS" : "FAIL"} ${label}`);
const text = (rel) => existsSync(resolve(root, rel)) ? readFileSync(resolve(root, rel), "utf8") : "";

check(pkg.version === "0.1.0", "package version is 0.1.0");
check(pkg.license === "MIT", "package declares MIT licence");
check(pkg.engines?.node === ">=22 <25", "Node engine range is documented");
check(existsSync(resolve(root, "package-lock.json")), "package-lock.json is committed for reproducible installs");
for (const script of ["typecheck", "test", "test:e2e", "build", "package", "verify:artifacts", "check:release", "capture:screenshots", "desktop:install", "desktop:start", "desktop:dist", "test:desktop"]) {
  check(Boolean(pkg.scripts?.[script]), `package script ${script} exists`);
}
for (const file of ["index.html", "public/manifest.webmanifest", "public/icons/icon.svg", "public/icons/icon-192.png", "public/icons/icon-512.png", "public/.nojekyll", "scripts/generate-sw.mjs", "scripts/generate-icons.mjs", "public/sw.js"]) {
  check(existsSync(resolve(root, file)), `${file} exists`);
}
const index = text("index.html");
check(index.includes("Content-Security-Policy"), "index.html has a Content Security Policy");
check(!/(?:src|href)=["']https?:\/\//i.test(index), "index.html has no remote script, font or stylesheet URLs");
check(index.includes('rel="manifest"'), "index.html links the web app manifest");
check(index.includes('name="theme-color"'), "index.html sets a theme colour");

const manifest = JSON.parse(text("public/manifest.webmanifest") || "{}");
check(manifest.start_url === "./" && manifest.scope === "./", "manifest is relocatable under a subpath");
check(manifest.display === "standalone", "manifest requests standalone display");
check(Array.isArray(manifest.icons) && manifest.icons.length >= 2, "manifest lists install icons");

const readme = text("README.md");
check(readme.length > 2500, "README is substantial");
check(readme.includes("docs/hero-banner.svg"), "README displays the hero banner");
for (const n of ["01-home", "02-workbench", "04-review", "05-data", "06-help", "08-mobile-workbench"]) {
  check(readme.includes(`docs/screenshots/${n}.png`), `README displays screenshot ${n}`);
}
for (const term of ["Windows", "macOS", "Linux", "GitHub Desktop", "SHA256SUMS.txt", "technical preview", "not included", "PWA"]) {
  check(readme.toLowerCase().includes(term.toLowerCase()), `README explains ${term}`);
}
for (const doc of ["docs/HELP.md", "docs/PRIVACY.md", "docs/ACCESSIBILITY.md", "docs/CONTENT_REVIEW.md", "docs/ASSESSMENT_LIMITS.md", "docs/INSTALL.md", "docs/TRACEABILITY.md", "docs/RELEASE_CANDIDATE.md", "docs/adr/0001-local-first-architecture.md", "LICENSE", "CHANGELOG.md", "HANDOFF.md", ".github/workflows/pages.yml", ".github/workflows/desktop.yml"]) {
  check(existsSync(resolve(root, doc)) && statSync(resolve(root, doc)).size > 120, `${doc} exists and is not a stub`);
}

// Desktop shell, native packaging configuration, download buttons and CI workflow.
for (const file of ["desktop/package.json", "desktop/package-lock.json", "desktop/main.cjs", "desktop/preload.cjs", "desktop/build/icon.ico", "desktop/build/icon.icns", "desktop/build/icon.png", "desktop/build/icons/16x16.png", "desktop/build/icons/256x256.png", "desktop/build/icons/512x512.png", "scripts/smoke-desktop.mjs"]) {
  check(existsSync(resolve(root, file)), `${file} exists`);
}
const desktopPkg = JSON.parse(text("desktop/package.json") || "{}");
check(desktopPkg.version === pkg.version, "desktop version matches the root package version");
check(desktopPkg.private === true, "desktop package is marked private");
check(desktopPkg.main === "main.cjs", "desktop package entry is main.cjs");
check(Boolean(desktopPkg.devDependencies?.electron) && Boolean(desktopPkg.devDependencies?.["electron-builder"]), "desktop Electron and electron-builder versions are pinned");
check(desktopPkg.build?.extraResources?.some((entry) => entry.from === "../dist" && entry.to === "web"), "desktop build packages dist/ as its bundled web root");
const winTargetConfig = JSON.stringify(desktopPkg.build?.win?.target ?? []);
check(winTargetConfig.includes('"nsis"') && winTargetConfig.includes('"portable"'), "desktop build configures Windows installer and portable targets");
const macTargetConfig = JSON.stringify(desktopPkg.build?.mac?.target ?? []);
check(macTargetConfig.includes('"dmg"') && macTargetConfig.includes('"zip"') && macTargetConfig.includes('"x64"') && macTargetConfig.includes('"arm64"'), "desktop build configures macOS Intel and Apple silicon dmg/zip targets");
const linuxTargetConfig = JSON.stringify(desktopPkg.build?.linux?.target ?? []);
check(linuxTargetConfig.includes('"AppImage"') && linuxTargetConfig.includes('"deb"'), "desktop build configures Linux AppImage and deb targets");
const assetNames = [
  "Cadence-${version}-Windows-Setup.${ext}",
  "Cadence-${version}-Windows-Portable.${ext}",
  "Cadence-${version}-macOS-${arch}.${ext}",
  "Cadence-${version}-Linux-x86_64.${ext}",
  "Cadence-${version}-Linux-amd64.${ext}",
];
for (const name of assetNames) check(JSON.stringify(desktopPkg.build).includes(name), `desktop config names artifact ${name}`);
const desktopMain = text("desktop/main.cjs");
for (const term of ["registerSchemesAsPrivileged", "contextIsolation: true", "nodeIntegration: false", "sandbox: true", "setPermissionRequestHandler", "will-navigate", "will-attach-webview", "requestSingleInstanceLock", "protocol.handle(APP_SCHEME"]) {
  check(desktopMain.includes(term), `desktop main process includes ${term}`);
}
// The custom origin is assembled from constants; verify the pieces explicitly.
check(desktopMain.includes("const APP_SCHEME = \"cadence\"") && desktopMain.includes("const APP_HOST = \"app\"") && desktopMain.includes("${APP_SCHEME}://${APP_HOST}"), "desktop main process fixes the cadence://app origin");
check(text("scripts/smoke-desktop.mjs").includes("\"cadence://app\""), "desktop smoke test asserts the cadence://app origin");
const preload = text("desktop/preload.cjs");
check(preload.includes("contextBridge.exposeInMainWorld") && preload.includes("cadenceDesktop"), "desktop preload exposes the minimal cadenceDesktop bridge");
check(!preload.includes("ipcRenderer") && !preload.includes("require(\"node:fs") && !preload.includes("require(\"electron\").ipcRenderer"), "desktop preload exposes no IPC or filesystem capability");

const downloadLinks = [...readme.matchAll(/href="([^"]*releases\/latest\/download\/[^"]+)"/g)].map((match) => match[1]);
check(downloadLinks.length >= 3, "README desktop download buttons target release assets");
check(!/href="docs\/INSTALL\.md#/.test(readme), "README desktop buttons no longer open installation instructions");
for (const asset of [`Cadence-${pkg.version}-Windows-Setup.exe`, `Cadence-${pkg.version}-macOS-arm64.dmg`, `Cadence-${pkg.version}-Linux-x86_64.AppImage`]) {
  check(downloadLinks.some((link) => link.endsWith(asset)), `README download buttons include ${asset}`);
}
check(readme.includes("## Desktop apps") && readme.includes("SHA256SUMS-desktop.txt"), "README documents desktop apps and their checksum file");
const installDoc = text("docs/INSTALL.md");
check(installDoc.includes("## Desktop apps") && installDoc.includes("SHA256SUMS-desktop.txt"), "installation guide covers desktop packages and checksums");
const workflow = text(".github/workflows/desktop.yml");
for (const term of ["windows-latest", "macos-latest", "ubuntu-latest", "dist:win", "dist:mac", "dist:linux", "node desktop/node_modules/electron/install.js", "xvfb-run -a npm run test:desktop", "CADENCE_SMOKE_NO_SANDBOX", "Configure optional code signing", "SHA256SUMS-desktop.txt", "release/SHA256SUMS.txt", "binutils", "refs/tags/v", "softprops/action-gh-release"]) {
  check(workflow.includes(term), `desktop workflow includes ${term}`);
}
check(!/^\s*(?:CSC_LINK|CSC_KEY_PASSWORD|APPLE_ID|APPLE_APP_SPECIFIC_PASSWORD|APPLE_TEAM_ID|WIN_CSC_LINK|WIN_CSC_KEY_PASSWORD):\s*\$\{\{\s*secrets\./m.test(workflow), "desktop workflow does not pass empty signing secrets directly to electron-builder");
const smoke = text("scripts/smoke-desktop.mjs");
check(smoke.includes("CADENCE_SMOKE_NO_SANDBOX") && smoke.includes("--no-sandbox"), "desktop smoke supports the Linux CI no-sandbox flag");

// Source must not reach the network or embed remote assets.
function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = resolve(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx|css|html)$/.test(name)) out.push(full);
  }
  return out;
}
const sourceFiles = [...walk(resolve(root, "src")), resolve(root, "index.html")];
const remoteAsset = /(?:src|href)\s*=\s*["']https?:\/\/|@import\s+(?:url\()?["']?https?:\/\/|url\(\s*["']?https?:\/\//i;
for (const file of sourceFiles) {
  const content = readFileSync(file, "utf8");
  check(!remoteAsset.test(content), `${file.slice(root.length + 1)} has no remote runtime asset URL`);
}
const appSources = sourceFiles.filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => readFileSync(f, "utf8")).join("\n");
check(!/\bfetch\s*\(|XMLHttpRequest|new WebSocket|sendBeacon/.test(appSources), "application source makes no direct network requests");
for (const banned of ["googletagmanager", "google-analytics", "openai", "anthropic", "sentry", "hotjar"]) {
  check(!appSources.toLowerCase().includes(banned), `application source does not reference ${banned}`);
}

const contentReview = text("docs/CONTENT_REVIEW.md");
check(contentReview.includes("draft_review_pending") && contentReview.includes("not"), "content review records draft and validation status");
const privacy = text("docs/PRIVACY.md");
check(privacy.includes("IndexedDB") && privacy.includes("No telemetry") || privacy.includes("no telemetry"), "privacy doc explains local storage and telemetry");
const trace = text("docs/TRACEABILITY.md");
check((trace.match(/\| P0-/g) ?? []).length >= 12, "traceability matrix covers P0 requirements");

const verify = spawnSync(process.execPath, [resolve(root, "scripts/verify-artifacts.mjs")], { cwd: root, encoding: "utf8" });
if (verify.stdout) process.stdout.write(verify.stdout);
if (verify.stderr) process.stderr.write(verify.stderr);
check(verify.status === 0, "release artifact verification passes");

for (const line of passes) console.log(line);
if (failures.length > 0) {
  for (const line of failures) console.error(line);
  console.error(`Release check failed with ${failures.length} error(s).`);
  process.exit(1);
}
console.log(`Release check passed: ${passes.length} checks.`);
