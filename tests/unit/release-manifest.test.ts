import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error - plain ESM script without TypeScript declarations
import { allDesktopAssets } from "../../scripts/release-assets.mjs";
// @ts-expect-error - plain ESM script without TypeScript declarations
import { verifyDesktopManifest, verifyArchiveManifest } from "../../scripts/verify-release-manifest.mjs";
// @ts-expect-error - plain ESM script without TypeScript declarations
import { verifyDesktopBuild } from "../../scripts/verify-desktop-build.mjs";

const VERSION = "9.9.9";

function factory(dir: string, names: string[], checksumName: string, options: { omitChecksumEntry?: string; badHash?: string } = {}) {
  const lines: string[] = [];
  for (const name of names) {
    const body = Buffer.from(`synthetic-${name}`);
    writeFileSync(join(dir, name), body);
    const hash = createHash("sha256").update(body).digest("hex");
    if (name !== options.omitChecksumEntry) lines.push(`${name === options.badHash ? "0".repeat(64) : hash}  ${name}`);
  }
  writeFileSync(join(dir, checksumName), `${lines.join("\n")}\n`);
}

describe("release manifest verification", () => {
  it("passes when every expected desktop asset and archive is present and checksummed", () => {
    const dir = mkdtempSync(join(tmpdir(), "cadence-manifest-"));
    try {
      const assets = allDesktopAssets(VERSION) as string[];
      factory(dir, assets, "SHA256SUMS-desktop.txt");
      const desktop = verifyDesktopManifest(dir, VERSION);
      expect(desktop.errors).toEqual([]);
      expect(desktop.passed).toHaveLength(1);

      const archiveDir = mkdtempSync(join(tmpdir(), "cadence-archives-"));
      try {
        factory(archiveDir, [`Cadence-v${VERSION}-source.zip`, `Cadence-v${VERSION}-web.zip`], "SHA256SUMS.txt");
        const archives = verifyArchiveManifest(archiveDir, VERSION);
        expect(archives.errors).toEqual([]);
      } finally {
        rmSync(archiveDir, { recursive: true, force: true });
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when a required installer (for example Intel macOS) is missing, empty or unexpected", () => {
    const dir = mkdtempSync(join(tmpdir(), "cadence-manifest-"));
    try {
      const assets = (allDesktopAssets(VERSION) as string[]).filter((name) => !name.includes("macOS-x64"));
      factory(dir, assets, "SHA256SUMS-desktop.txt");
      writeFileSync(join(dir, `Cadence-${VERSION}-macOS-x64.dmg`), "");
      writeFileSync(join(dir, "Cadence-0.0.0-Windows-Setup.exe"), "unexpected");
      const result = verifyDesktopManifest(dir, VERSION);
      expect(result.errors.some((error: string) => error.includes("does not cover"))).toBe(true);
      expect(result.errors.some((error: string) => error.includes("unexpected installer Cadence-0.0.0"))).toBe(true);
      expect(result.errors.some((error: string) => error.includes("empty"))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("checks each platform build for exactly its required installers before upload", () => {
    const dir = mkdtempSync(join(tmpdir(), "cadence-build-"));
    try {
      // An arm64-only macOS build (the v0.1.0 regression) must fail the macOS check.
      writeFileSync(join(dir, `Cadence-${VERSION}-macOS-arm64.dmg`), Buffer.alloc(150_000, 1));
      const partial = verifyDesktopBuild("macos", VERSION, dir);
      expect(partial.errors.some((error: string) => error.includes("macOS-x64.dmg"))).toBe(true);
      expect(partial.errors.some((error: string) => error.includes("macOS-x64.zip"))).toBe(true);

      // Complete Windows output passes; a tiny installer or stray version fails.
      const winDir = mkdtempSync(join(tmpdir(), "cadence-build-win-"));
      try {
        writeFileSync(join(winDir, `Cadence-${VERSION}-Windows-Setup.exe`), Buffer.alloc(150_000, 1));
        writeFileSync(join(winDir, `Cadence-${VERSION}-Windows-Portable.exe`), Buffer.alloc(150_000, 1));
        expect(verifyDesktopBuild("windows", VERSION, winDir).errors).toEqual([]);
        writeFileSync(join(winDir, `Cadence-${VERSION}-Windows-Portable.exe`), "too small");
        writeFileSync(join(winDir, "Cadence-0.0.0-Linux-x86_64.AppImage"), "stray");
        const broken = verifyDesktopBuild("windows", VERSION, winDir);
        expect(broken.errors.some((error: string) => error.includes("unexpectedly small"))).toBe(true);
        expect(broken.errors.some((error: string) => error.includes("Unexpected installer"))).toBe(true);
      } finally {
        rmSync(winDir, { recursive: true, force: true });
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when a checksum is wrong or an expected file is omitted from the manifest", () => {
    const dir = mkdtempSync(join(tmpdir(), "cadence-manifest-"));
    try {
      const assets = allDesktopAssets(VERSION) as string[];
      factory(dir, assets, "SHA256SUMS-desktop.txt", { badHash: assets[0], omitChecksumEntry: assets[1] });
      const result = verifyDesktopManifest(dir, VERSION);
      expect(result.errors.some((error: string) => error.includes("SHA-256 mismatch"))).toBe(true);
      expect(result.errors.some((error: string) => error.includes("does not cover"))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
