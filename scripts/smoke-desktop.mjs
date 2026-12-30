import { _electron as electron } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const desktopDir = resolve(root, "desktop");
const desktopVersion = JSON.parse(readFileSync(resolve(desktopDir, "package.json"), "utf8")).version;
const distIndex = resolve(root, "dist", "index.html");
if (!existsSync(distIndex)) throw new Error("dist/index.html is missing. Run npm run build first.");
if (!existsSync(resolve(desktopDir, "node_modules", "electron"))) {
  throw new Error("Desktop dependencies are missing. Run npm run desktop:install first.");
}

function electronExecutable() {
  const dist = resolve(desktopDir, "node_modules", "electron", "dist");
  const executable = process.platform === "win32"
    ? resolve(dist, "electron.exe")
    : process.platform === "darwin"
      ? resolve(dist, "Electron.app", "Contents", "MacOS", "Electron")
      : resolve(dist, "electron");
  if (!existsSync(executable)) {
    // Electron 45 installs its downloader as a separate bin and fetches on demand.
    console.log("Downloading the Electron runtime for the desktop smoke test…");
    execFileSync(process.execPath, [resolve(desktopDir, "node_modules", "electron", "install.js")], { cwd: desktopDir, stdio: "inherit" });
  }
  if (!existsSync(executable)) throw new Error(`Electron runtime not found at ${executable}`);
  return executable;
}

const userData = mkdtempSync(join(tmpdir(), "cadence-desktop-smoke-"));
// GitHub's Ubuntu 24.04 runners restrict unprivileged user namespaces, so the Linux CI
// smoke launch passes --no-sandbox. Local runs and the shipped app keep sandbox: true.
const noSandboxArgs = process.platform === "linux" && process.env.CADENCE_SMOKE_NO_SANDBOX === "1" ? ["--no-sandbox"] : [];
const launch = () => electron.launch({
  executablePath: electronExecutable(),
  args: [...noSandboxArgs, desktopDir],
  cwd: root,
  env: { ...process.env, CADENCE_USER_DATA_DIR: userData, ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
});

function expect(condition, message) {
  if (!condition) throw new Error(`Desktop smoke check failed: ${message}`);
}

let first;
let second;
try {
  first = await launch();
  const page = await first.firstWindow();
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });

  await page.getByRole("heading", { name: /Keep teaching/i }).waitFor({ timeout: 20_000 });
  const bridge = await page.evaluate(() => ({
    isDesktop: window.cadenceDesktop?.isDesktop === true,
    platform: window.cadenceDesktop?.platform,
    version: window.cadenceDesktop?.version,
    origin: window.location.origin,
    secure: window.isSecureContext,
    serviceWorkerControlled: "serviceWorker" in navigator ? Boolean(navigator.serviceWorker.controller) : false,
    nodeExposed: typeof window.require !== "undefined" || typeof window.process !== "undefined",
  }));
  expect(bridge.isDesktop, "preload bridge is not exposed");
  expect(bridge.version === desktopVersion, `unexpected desktop version ${bridge.version} (expected ${desktopVersion})`);
  expect(bridge.origin === "cadence://app", `unexpected origin ${bridge.origin}`);
  expect(bridge.secure, "custom origin is not a secure context");
  expect(!bridge.serviceWorkerControlled, "web service worker should not control the desktop build");
  expect(!bridge.nodeExposed, "Node globals must not be exposed to the renderer");

  // Create a real demo session in the isolated desktop profile.
  await page.getByRole("button", { name: /Try the live demo/i }).click();
  await page.waitForURL(/#\/session\//);
  await page.getByText(/Synthetic demo/i).first().waitFor();
  await page.locator(".session-head").waitFor();

  // Help must recognise the desktop app as installed and bundled for offline use.
  await page.getByRole("button", { name: /^Help$/i }).click();
  await page.getByRole("heading", { name: /Using Cadence/i }).waitFor();
  const installStatus = await page.locator(".install-status-grid").innerText();
  expect(/Running as installed app\s+Yes/i.test(installStatus), `installed status wrong:\n${installStatus}`);
  expect(/Browser install prompt available\s+Not currently/i.test(installStatus), `install prompt should be unavailable:\n${installStatus}`);
  expect(/Offline cache\s+Ready/i.test(installStatus), `offline status wrong:\n${installStatus}`);

  // Menu navigation runs in the main process and drives the same hash router.
  await first.evaluate(({ Menu }) => {
    const item = Menu.getApplicationMenu()?.items.flatMap((menu) => menu.submenu?.items ?? []).find((entry) => entry.label === "Data and backups");
    if (!item) throw new Error("Data and backups menu item missing");
    item.click();
  });
  await page.getByRole("heading", { name: /Your data stays on this device/i }).waitFor();

  expect(errors.length === 0, `renderer errors:\n${errors.join("\n")}`);
  await first.close();
  first = undefined;

  // Relaunch with the same profile: IndexedDB must survive on the stable custom origin.
  second = await launch();
  const secondPage = await second.firstWindow();
  await secondPage.getByRole("heading", { name: /Keep teaching/i }).waitFor({ timeout: 20_000 });
  await secondPage.getByRole("button", { name: /^Data$/i }).click();
  await secondPage.getByRole("heading", { name: /Your data stays on this device/i }).waitFor();
  const sessionCount = await secondPage.locator(".data-stats > div").first().locator("strong").innerText();
  expect(Number(sessionCount) >= 1, `demo session did not persist across relaunch (session count ${sessionCount})`);

  console.log(`Desktop smoke passed: origin ${bridge.origin}, secure=${bridge.secure}, no Node exposure, menu navigation, install status and IndexedDB persisted across relaunch.`);
} finally {
  if (first) await first.close().catch(() => undefined);
  if (second) await second.close().catch(() => undefined);
  rmSync(userData, { recursive: true, force: true });
}
