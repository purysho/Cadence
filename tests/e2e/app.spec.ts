import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

test.describe.configure({ mode: "serial" });

async function startDemo(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Keep teaching/i })).toBeVisible();
  await page.getByRole("button", { name: /Try the live demo/i }).click();
  await expect(page).toHaveURL(/#\/session\//);
  await expect(page.getByText(/Synthetic demo/i).first()).toBeVisible();
}

async function markCriterion(page: Page, value: string) {
  await page.locator("#mark-input").fill(value);
  await page.getByRole("button", { name: "Set mark", exact: true }).click();
  await expect(page.locator("#mark-input")).toHaveValue(value);
  await expect(page.getByText("Saving…")).toHaveCount(0);
}

test("demo can be marked, finalised, amended, voided and exported", async ({ page, context, browserName }) => {
  await startDemo(page);
  const startTurn = page.getByRole("button", { name: /Start a turn/i }).first();
  if (await startTurn.isVisible().catch(() => false)) {
    await startTurn.click();
    await page.getByRole("dialog").getByRole("button", { name: /^Start turn$/i }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }

  // Move to C001 explicitly.
  await page.getByRole("listitem").filter({ hasText: "C001" }).click();
  await expect(page.getByText("Not in the active turn")).toHaveCount(0);

  const tabs = page.getByRole("tab");
  const count = await tabs.count();
  expect(count).toBeGreaterThanOrEqual(3);
  const values = ["8", "7", "8", "6", "8"];
  for (let i = 0; i < count; i += 1) {
    await tabs.nth(i).click();
    await markCriterion(page, values[i] ?? "7");
  }

  await expect(page.getByText("Exact total").first()).toBeVisible();
  await page.getByRole("button", { name: /Finalise C001/i }).click();
  const finaliseDialog = page.getByRole("dialog");
  await finaliseDialog.getByRole("checkbox").check();
  await finaliseDialog.getByRole("button", { name: /Finalise and lock/i }).click();
  await expect(page.getByText(/Locked final · revision 1/i)).toBeVisible();

  await page.getByRole("button", { name: /Review & export/i }).click();
  await expect(page.getByRole("heading", { name: /^Candidates$/i })).toBeVisible();
  const row = page.locator("tbody tr").filter({ hasText: "C001" });
  await expect(row).toContainText("Finalised");

  // CSV export contains a final row.
  const csvDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Export class CSV/i }).click();
  const csvDownload = await csvDownloadPromise;
  const csvPath = await csvDownload.path();
  const csv = readFileSync(csvPath!, "utf8");
  expect(csv).toContain("assessment_id");
  expect(csv).toContain("C001");
  expect(csv).toContain("finalised");

  // Student report download.
  const reportDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /C001 report/i }).click();
  const reportDownload = await reportDownloadPromise;
  const report = readFileSync(await reportDownload.path()!, "utf8");
  expect(report).toContain("Teacher-assessed feedback");
  expect(report).toContain("C001");

  // Print layout: render the standalone report to PDF in Chromium and check it is a real PDF.
  if (browserName === "chromium") {
    const reportPage = await context.newPage();
    await reportPage.setContent(report, { waitUntil: "load" });
    await expect(reportPage.getByRole("heading", { name: /Demo · Spoken communication/i })).toBeVisible();
    await expect(reportPage.getByText("Teacher-assessed feedback")).toBeVisible();
    await reportPage.emulateMedia({ media: "print" });
    const pdf = await reportPage.pdf({ format: "A4", printBackground: true });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1000);
    await reportPage.close();
  }

  // Reasoned amendment.
  await row.getByRole("button", { name: /^Amend$/ }).click();
  let dialog = page.getByRole("dialog");
  await dialog.locator("textarea").fill("Re-checked criterion 1 against recorded evidence");
  await dialog.getByRole("button", { name: /Start amendment/i }).click();
  await expect(row).toContainText("amendment open");
  await row.getByRole("button", { name: /Continue amendment/i }).click();
  await expect(page.getByText(/Amendment in progress/i)).toBeVisible();
  await page.getByRole("tab").first().click();
  await markCriterion(page, "9");
  await page.getByRole("button", { name: /Review & export/i }).click();

  const amendedRow = page.locator("tbody tr").filter({ hasText: "C001" });
  await amendedRow.getByRole("button", { name: /^Commit$/ }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Commit new final revision/i }).click();
  await expect(amendedRow).toContainText("Rev 2");
  await expect(amendedRow).toContainText("Re-checked criterion 1");

  // Void the final with a reason and target.
  await amendedRow.getByRole("button", { name: /Void final/i }).click();
  dialog = page.getByRole("dialog");
  await dialog.locator("textarea").fill("Entered against the wrong candidate");
  await dialog.getByRole("button", { name: /Void final with reason/i }).click();
  await expect(amendedRow).toContainText("No current final");
  await expect(amendedRow).toContainText("voided revision");
  await expect(amendedRow).toContainText("Not started");
});

test("data page exports, imports, restores and checks integrity", async ({ page }, testInfo) => {
  await startDemo(page);
  await page.goto("/#/data");
  await expect(page.getByRole("heading", { name: /Your data stays on this device/i })).toBeVisible();

  const backupPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download backup JSON/i }).click();
  const backup = await backupPromise;
  const backupPath = testInfo.outputPath("cadence-backup.json");
  await backup.saveAs(backupPath);
  const parsed = JSON.parse(readFileSync(backupPath, "utf8")) as { format: string; sessions: unknown[]; rubrics: unknown[] };
  expect(parsed.format).toBe("purysho-cadence-backup");
  expect(parsed.sessions.length).toBeGreaterThanOrEqual(1);

  await page.getByRole("button", { name: /Run integrity check/i }).click();
  await expect(page.getByText("Integrity check passed")).toBeVisible();

  const sessionCountBefore = await page.locator(".data-stats > div").first().locator("strong").innerText();
  expect(Number(sessionCountBefore)).toBeGreaterThanOrEqual(1);

  // Erase-all is double-confirmed and does not silently re-seed rubrics.
  await page.getByRole("button", { name: /Erase all data/i }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: /Erase everything permanently/i }).click();
  await expect(page.locator(".data-stats > div").first().locator("strong")).toHaveText("0");
  await expect(page.locator(".data-stats > div").nth(1).locator("strong")).toHaveText("0");

  // Import the backup by merge into the empty store.
  await page.locator("#backup-file").setInputFiles(backupPath);
  await expect(page.getByText(/exported/i).first()).toBeVisible();
  await page.getByRole("button", { name: /Import and merge/i }).click();
  await expect(page.locator(".data-stats > div").first().locator("strong")).toHaveText(sessionCountBefore);
  await expect(page.locator(".data-stats > div").nth(1).locator("strong")).toHaveText(String(parsed.rubrics.length));
  await expect(page.getByText(/Last full restore|sessions/i).first()).toBeVisible();

  // A malformed file is rejected before any write.
  const badPath = testInfo.outputPath("bad.json");
  const { writeFileSync } = await import("node:fs");
  writeFileSync(badPath, JSON.stringify({ nonsense: true }));
  await page.locator("#backup-file").setInputFiles(badPath);
  await expect(page.getByText("Not a Cadence backup file.")).toBeVisible();
});

test("installed production shell reloads offline", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Service-worker controlled offline reload is asserted in Chromium only; Firefox offline remains NOT RUN.");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Keep teaching/i })).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  // First reload lets the active worker take control of the page.
  await page.reload();
  await expect(page.getByRole("heading", { name: /Keep teaching/i })).toBeVisible();
  const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
  expect(controlled).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: /Keep teaching/i })).toBeVisible();
  await expect(page.getByText("Offline", { exact: true }).first()).toBeVisible();
  await context.setOffline(false);
});

test("app makes no cross-origin requests during a demo session", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await startDemo(page);
  await page.goto("/#/help");
  await expect(page.getByRole("heading", { name: /Using Cadence/i })).toBeVisible();
  const origin = new URL(page.url()).origin;
  const external = requests.filter((raw) => {
    const url = new URL(raw);
    return url.origin !== origin && !["data:", "blob:", "about:"].includes(url.protocol);
  });
  expect(external).toEqual([]);
});

test("keyboard-only: skip link, dialog focus/Escape, focus restore and workbench marking keys", async ({ page }) => {
  await page.goto("/");
  // Wait for the app to render before sending keyboard input, otherwise Firefox can
  // receive Tab while #root is still empty and focus never reaches the skip link.
  await expect(page.getByRole("heading", { name: /Keep teaching/i })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator("a.skip-link")).toBeFocused();

  const demoButton = page.getByRole("button", { name: /Try the live demo/i });
  await demoButton.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/session\//);

  const startTurn = page.getByRole("button", { name: /Start a turn/i }).first();
  if (await startTurn.isVisible().catch(() => false)) {
    await startTurn.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(startTurn).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /^Start turn$/i }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }

  // With focus outside a text field, ArrowUp applies one mark step to the selected criterion.
  await page.locator("body").click({ position: { x: 2, y: 2 } });
  const markInput = page.locator("#mark-input");
  const before = await markInput.inputValue();
  await page.keyboard.press("ArrowUp");
  await expect(markInput).not.toHaveValue(before);
  await page.keyboard.press("Delete");
  await expect(markInput).toHaveValue("");
});

test("key pages reflow without horizontal overflow at a 200% zoom equivalent", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 720 });
  const pages: Array<[string, RegExp]> = [
    ["/", /Keep teaching/i],
    ["/#/help", /Using Cadence/i],
    ["/#/data", /Your data stays on this device/i],
  ];
  for (const [hash, heading] of pages) {
    await page.goto(hash);
    await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow at ${hash}`).toBeLessThanOrEqual(1);
  }
});
