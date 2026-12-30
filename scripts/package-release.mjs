import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { createZip } from "./zip-lib.mjs";

const root = resolve(import.meta.dirname, "..");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const releaseDir = resolve(root, "release");
mkdirSync(releaseDir, { recursive: true });

function walk(dir, base = dir) {
  const files = [];
  for (const name of readdirSync(dir).sort()) {
    const full = resolve(dir, name);
    if (statSync(full).isDirectory()) files.push(...walk(full, base));
    else files.push(relative(base, full).split(sep).join("/"));
  }
  return files;
}

const SOURCE_EXCLUDES = new Set(["node_modules", "dist", "release", ".git", "test-results", "playwright-report", "artifacts", ".DS_Store", ".freecode-source-ready"]);
const sourceFiles = walk(root).filter((rel) => !rel.split("/").some((part) => SOURCE_EXCLUDES.has(part)));
const sourceEntries = sourceFiles.map((rel) => ({ name: rel, data: readFileSync(resolve(root, rel)) }));
const sourceZip = createZip(sourceEntries);

const distDir = resolve(root, "dist");
if (!existsSync(resolve(distDir, "index.html"))) {
  console.error("dist/index.html is missing. Run npm run build first (it also generates dist/sw.js).");
  process.exit(1);
}
if (!existsSync(resolve(distDir, "sw.js"))) {
  console.error("dist/sw.js is missing. Run npm run build first.");
  process.exit(1);
}
const webFiles = walk(distDir).filter((rel) => rel !== "CNAME" && rel !== ".DS_Store");
const webEntries = webFiles.map((rel) => ({ name: rel, data: readFileSync(resolve(distDir, rel)) }));
const webZip = createZip(webEntries);

const sourceName = `Cadence-v${pkg.version}-source.zip`;
const webName = `Cadence-v${pkg.version}-web.zip`;
writeFileSync(resolve(releaseDir, sourceName), sourceZip);
writeFileSync(resolve(releaseDir, webName), webZip);
const lines = [
  `${createHash("sha256").update(sourceZip).digest("hex")}  ${sourceName}`,
  `${createHash("sha256").update(webZip).digest("hex")}  ${webName}`,
];
writeFileSync(resolve(releaseDir, "SHA256SUMS.txt"), lines.join("\n") + "\n");
console.log(`Created ${sourceName}: ${sourceEntries.length} files, ${sourceZip.length} bytes`);
console.log(`Created ${webName}: ${webEntries.length} files, ${webZip.length} bytes`);
console.log("SHA-256 checksums written to release/SHA256SUMS.txt");
console.log(lines.join("\n"));
