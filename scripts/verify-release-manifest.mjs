// Verifies the complete release manifest before publishing:
// every expected desktop installer for every platform is present exactly once, is non-empty,
// and is covered by SHA256SUMS-desktop.txt; the source/web ZIPs are covered by SHA256SUMS.txt.
// Usage: node scripts/verify-release-manifest.mjs [--desktop release-assets] [--release release] [--version x.y.z]
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { DESKTOP_ASSET_EXTENSION, allDesktopAssets, expectedArchiveAssets } from "./release-assets.mjs";

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

export function parseChecksums(text) {
  const entries = new Map();
  const errors = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = /^([a-f0-9]{64})  (.+)$/.exec(line);
    if (!match) {
      errors.push(`Malformed checksum line: ${raw}`);
      continue;
    }
    if (entries.has(match[2])) errors.push(`Duplicate checksum entry: ${match[2]}`);
    entries.set(match[2], match[1]);
  }
  return { entries, errors };
}

function verifyDirectory(dir, expectedNames, checksumFileName, label) {
  const errors = [];
  const passed = [];
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    return { errors: [`${label} directory is missing: ${dir}`], passed };
  }
  const expected = [...expectedNames].sort();
  for (const name of expected) {
    const file = resolve(dir, name);
    if (!existsSync(file) || !statSync(file).isFile()) {
      errors.push(`${label}: missing required asset ${name}`);
      continue;
    }
    if (statSync(file).size <= 0) errors.push(`${label}: ${name} is empty`);
  }
  if (label === "Desktop") {
    const present = readdirSync(dir).filter((name) => DESKTOP_ASSET_EXTENSION.test(name)).sort();
    for (const name of present) {
      if (!expected.includes(name)) errors.push(`Desktop: unexpected installer ${name}`);
    }
  }
  const checksumFile = resolve(dir, checksumFileName);
  if (!existsSync(checksumFile)) {
    errors.push(`${label}: missing ${checksumFileName}`);
    return { errors, passed };
  }
  const { entries, errors: parseErrors } = parseChecksums(readFileSync(checksumFile, "utf8"));
  errors.push(...parseErrors.map((error) => `${label}: ${error}`));
  for (const name of expected) {
    if (!entries.has(name)) errors.push(`${label}: ${checksumFileName} does not cover ${name}`);
    else if (existsSync(resolve(dir, name)) && entries.get(name) !== sha256(resolve(dir, name))) {
      errors.push(`${label}: SHA-256 mismatch for ${name}`);
    }
  }
  for (const name of entries.keys()) {
    if (!expected.includes(name)) errors.push(`${label}: ${checksumFileName} lists unexpected asset ${name}`);
  }
  if (errors.length === 0) passed.push(`${label}: ${expected.length} assets present, non-empty and verified by ${checksumFileName}`);
  return { errors, passed };
}

export function verifyDesktopManifest(dir, version) {
  return verifyDirectory(dir, allDesktopAssets(version), "SHA256SUMS-desktop.txt", "Desktop");
}

export function verifyArchiveManifest(dir, version) {
  return verifyDirectory(dir, expectedArchiveAssets(version), "SHA256SUMS.txt", "Archives");
}

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const root = resolve(import.meta.dirname, "..");
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
  const desktopPkg = JSON.parse(readFileSync(resolve(root, "desktop", "package.json"), "utf8"));
  const version = arg("version", pkg.version);
  const errors = [];
  const passed = [];
  if (version !== pkg.version || version !== desktopPkg.version) {
    errors.push(`Version mismatch: release ${version}, package ${pkg.version}, desktop ${desktopPkg.version}`);
  }
  const desktop = verifyDesktopManifest(arg("desktop", resolve(root, "release-assets")), version);
  const archives = verifyArchiveManifest(arg("release", resolve(root, "release")), version);
  errors.push(...desktop.errors, ...archives.errors);
  passed.push(...desktop.passed, ...archives.passed);
  if (errors.length > 0) {
    for (const error of errors) console.error(`FAIL ${error}`);
    console.error(`Release manifest verification failed: ${errors.length} error(s).`);
    process.exit(1);
  }
  for (const line of passed) console.log(`PASS ${line}`);
  console.log(`Release manifest verification passed for v${version}: ${allDesktopAssets(version).length} desktop assets and ${expectedArchiveAssets(version).length} archives.`);
}
