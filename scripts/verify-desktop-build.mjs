// Verifies that a desktop build job produced every required installer for its platform
// before anything is uploaded. Usage: node scripts/verify-desktop-build.mjs <windows|macos|linux>
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { DESKTOP_ASSET_EXTENSION, expectedDesktopAssets } from "./release-assets.mjs";

const root = resolve(import.meta.dirname, "..");
const MIN_INSTALLER_BYTES = 100_000;

export function verifyDesktopBuild(platform, version, outDir) {
  const errors = [];
  const notes = [];
  const expected = expectedDesktopAssets(version)[platform];
  if (!expected) return { errors: [`Unknown platform "${platform}" (expected windows, macos or linux).`], notes, assets: [] };

  if (!existsSync(outDir)) {
    return { errors: [`Build output directory is missing: ${outDir}`], notes, assets: [] };
  }
  const present = readdirSync(outDir).filter((name) => DESKTOP_ASSET_EXTENSION.test(name)).sort();
  for (const name of expected) {
    const file = resolve(outDir, name);
    if (!existsSync(file) || !statSync(file).isFile()) {
      errors.push(`Missing required installer ${name}`);
      continue;
    }
    const bytes = statSync(file).size;
    if (bytes < MIN_INSTALLER_BYTES) errors.push(`${name} is unexpectedly small (${bytes} bytes)`);
  }
  for (const name of present) {
    if (!expected.includes(name)) errors.push(`Unexpected installer in build output: ${name}`);
  }
  return { errors, notes, assets: expected.map((name) => resolve(outDir, name)) };
}

function macAppExecutables(outDir) {
  const found = [];
  function walk(dir) {
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir)) {
      const full = resolve(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else {
        const parts = full.split(/[\\/]/);
        if (name === "Cadence" && parts.at(-2) === "MacOS" && parts.at(-3) === "Contents") found.push(full);
      }
    }
  }
  walk(outDir);
  return found;
}

export function verifyMacArchitectures(outDir, platform = process.platform) {
  const errors = [];
  const notes = [];
  if (platform !== "darwin") {
    notes.push("macOS binary architecture check skipped: not running on macOS (no lipo).");
    return { errors, notes };
  }
  const executables = macAppExecutables(outDir);
  if (executables.length === 0) {
    errors.push("No packaged Cadence.app executable found for architecture verification.");
    return { errors, notes };
  }
  const seen = [];
  for (const executable of executables) {
    let output = "";
    try {
      output = execFileSync("lipo", ["-archs", executable], { encoding: "utf8" }).trim();
    } catch (error) {
      errors.push(`lipo failed for ${executable}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    seen.push(output);
    notes.push(`${executable}: ${output}`);
  }
  for (const required of ["x86_64", "arm64"]) {
    if (!seen.some((archs) => archs.split(/\s+/).includes(required))) {
      errors.push(`No packaged app contains the required ${required} architecture slice (found: ${seen.join("; ")}).`);
    }
  }
  return { errors, notes };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const platform = process.argv[2];
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
  const desktopPkg = JSON.parse(readFileSync(resolve(root, "desktop", "package.json"), "utf8"));
  const errors = [];
  const notes = [];
  if (pkg.version !== desktopPkg.version) errors.push(`Root version ${pkg.version} does not match desktop version ${desktopPkg.version}.`);
  const outDir = resolve(root, "release", "desktop");
  const result = verifyDesktopBuild(platform, desktopPkg.version, outDir);
  errors.push(...result.errors);
  notes.push(...result.notes);
  if (platform === "macos") {
    const archResult = verifyMacArchitectures(outDir);
    errors.push(...archResult.errors);
    notes.push(...archResult.notes);
  }
  for (const note of notes) console.log(`NOTE ${note}`);
  if (errors.length > 0) {
    for (const error of errors) console.error(`FAIL ${error}`);
    console.error(`Desktop build verification failed for ${platform}: ${errors.length} error(s).`);
    process.exit(1);
  }
  for (const file of result.assets) {
    const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
    console.log(`PASS ${file.slice(root.length + 1)} ${statSync(file).size} bytes sha256=${hash}`);
  }
  console.log(`Desktop build verification passed for ${platform} (${result.assets.length} required artifacts).`);
}
