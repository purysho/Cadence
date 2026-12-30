import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";

const root = resolve(import.meta.dirname, "..");
const outDir = resolve(root, "docs/screenshots");
mkdirSync(outDir, { recursive: true });
const base = "http://127.0.0.1:4174";
const server = spawn("npm", ["run", "preview", "--", "--host", "127.0.0.1", "--port", "4174", "--strictPort"], { cwd: root, stdio: "ignore" });

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const response = await fetch(base);
      if (response.ok) return;
    } catch { /* not ready */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Preview server did not start. Run npm run build first.");
}

async function startDemo(page) {
  await page.goto(base);
  await page.getByRole("button", { name: /Try the live demo/i }).click();
  await page.waitForURL(/#\/session\//);
  await page.locator(".session-head").waitFor();
  const startTurn = page.getByRole("button", { name: /Start a turn/i }).first();
  if (await startTurn.isVisible().catch(() => false)) {
    await startTurn.click();
    await page.getByRole("dialog").getByRole("button", { name: /^Start turn$/i }).click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
  }
  await page.locator(".candidate-item").filter({ hasText: "C001" }).click();
  await page.locator("#mark-input:not([disabled])").waitFor({ timeout: 10_000 });
}

async function mark(page, values) {
  const tabs = page.getByRole("tab");
  const count = Math.min(await tabs.count(), values.length);
  for (let i = 0; i < count; i += 1) {
    await tabs.nth(i).click();
    await page.locator("#mark-input:not([disabled])").waitFor({ timeout: 10_000 });
    await page.locator("#mark-input").fill(values[i]);
    await page.getByRole("button", { name: "Set mark", exact: true }).click();
    await page.waitForFunction(() => !document.body.innerText.includes("Saving…"));
  }
}

try {
  await waitForServer();
  const browser = await chromium.launch();
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await desktop.newPage();
  await page.goto(base);
  await page.getByRole("heading", { name: /Keep teaching/i }).waitFor();
  await page.screenshot({ path: resolve(outDir, "01-home.png") });

  await page.getByRole("button", { name: /Try the live demo/i }).click();
  await page.waitForURL(/#\/session\//);
  await page.locator(".session-head").waitFor();
  const startTurn = page.getByRole("button", { name: /Start a turn/i }).first();
  if (await startTurn.isVisible().catch(() => false)) {
    await startTurn.click();
    await page.getByRole("dialog").getByRole("button", { name: /^Start turn$/i }).click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
  }
  await page.locator(".candidate-item").filter({ hasText: "C001" }).click();
  await page.locator("#mark-input:not([disabled])").waitFor({ timeout: 10_000 });
  await mark(page, ["8", "7", "8"]);
  await page.screenshot({ path: resolve(outDir, "02-workbench.png") });
  await mark(page, ["8", "7", "8", "6", "8"]);
  await page.getByRole("button", { name: /Finalise C001/i }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox").check();
  await page.screenshot({ path: resolve(outDir, "03-finalise-dialog.png") });
  await dialog.getByRole("button", { name: /Finalise and lock/i }).click();
  await page.getByRole("button", { name: /Review & export/i }).click();
  await page.getByRole("heading", { name: /^Candidates$/i }).waitFor();
  await page.screenshot({ path: resolve(outDir, "04-review.png") });

  await page.goto(`${base}/#/data`);
  await page.getByRole("heading", { name: /Your data stays on this device/i }).waitFor();
  await page.screenshot({ path: resolve(outDir, "05-data.png") });

  await page.goto(`${base}/#/help`);
  await page.getByRole("heading", { name: /Using Cadence/i }).waitFor();
  await page.screenshot({ path: resolve(outDir, "06-help.png") });

  await page.goto(`${base}/#/library`);
  await page.getByRole("heading", { name: /Sheets you can defend/i }).waitFor();
  await page.screenshot({ path: resolve(outDir, "07-library.png") });

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mobile = await phone.newPage();
  await startDemo(mobile);
  await mark(mobile, ["8", "7"]);
  await mobile.screenshot({ path: resolve(outDir, "08-mobile-workbench.png") });
  await phone.close();
  await desktop.close();
  await browser.close();
  console.log(`Captured screenshots in ${outDir}`);
} finally {
  server.kill("SIGTERM");
}
