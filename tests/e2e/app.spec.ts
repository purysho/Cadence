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

test("demo can be marked, finalised, amended, voided and exported", async ({ page }) => {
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

test("installed production shell reloads offline", async ({ page, context }) => {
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
