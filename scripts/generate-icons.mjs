import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const outDir = resolve(root, "public/icons");
mkdirSync(outDir, { recursive: true });

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let k = 0; k < 8; k += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(size, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([signature, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

function render(size) {
  const SS = 3;
  const W = size * SS;
  const out = Buffer.alloc(size * size * 4);
  const bg = [23, 50, 58];
  const paper = [243, 239, 229];
  const coral = [217, 97, 62];
  const rounded = (x, y, cx, cy, hw, hh, r) => {
    const dx = Math.abs(x - cx) - (hw - r);
    const dy = Math.abs(y - cy) - (hh - r);
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
  };
  const waveY = (x) => 0.52 + 0.17 * Math.sin(((x - 0.16) / 0.68) * Math.PI * 2.25);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const x = (px + (sx + 0.5) / SS) / size;
          const y = (py + (sy + 0.5) / SS) / size;
          let color = [0, 0, 0, 0];
          if (rounded(x, y, 0.5, 0.5, 0.48, 0.48, 0.22) <= 0) {
            color = [...bg, 255];
            let near = Infinity;
            for (let i = 0; i <= 64; i += 1) {
              const wx = 0.16 + (0.68 * i) / 64;
              near = Math.min(near, Math.hypot(x - wx, y - waveY(wx)));
            }
            if (near <= 0.047) color = [...paper, 255];
            if (Math.hypot(x - 0.80, y - 0.52) <= 0.082) color = [...coral, 255];
          }
          r += color[0]; g += color[1]; b += color[2]; a += color[3];
        }
      }
      const n = SS * SS;
      const idx = (py * size + px) * 4;
      out[idx] = Math.round(r / n);
      out[idx + 1] = Math.round(g / n);
      out[idx + 2] = Math.round(b / n);
      out[idx + 3] = Math.round(a / n);
    }
  }
  return encodePng(size, out);
}

const rendered = new Map();
function pngFor(size) {
  if (!rendered.has(size)) rendered.set(size, render(size));
  return rendered.get(size);
}

for (const size of [192, 512]) {
  const file = resolve(outDir, `icon-${size}.png`);
  writeFileSync(file, pngFor(size));
  console.log(`Wrote ${file}`);
}

// Desktop launcher icons for electron-builder (ICO for Windows, ICNS for macOS, PNG set for Linux).
const buildDir = resolve(root, "desktop/build");
const desktopIconsDir = resolve(buildDir, "icons");
mkdirSync(desktopIconsDir, { recursive: true });
const desktopSizes = [16, 24, 32, 48, 64, 128, 256, 512];
for (const size of desktopSizes) {
  const file = resolve(desktopIconsDir, `${size}x${size}.png`);
  writeFileSync(file, pngFor(size));
}
writeFileSync(resolve(buildDir, "icon.png"), pngFor(512));

function buildIco(sizes) {
  const images = sizes.map((size) => ({ size, data: pngFor(size) }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + 16 * images.length;
  for (const image of images) {
    const entry = Buffer.alloc(16);
    entry[0] = image.size >= 256 ? 0 : image.size;
    entry[1] = image.size >= 256 ? 0 : image.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(image.data.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += image.data.length;
  }
  return Buffer.concat([header, ...entries, ...images.map((image) => image.data)]);
}

function buildIcns(entries) {
  const chunks = entries.map(([type, size]) => {
    const data = pngFor(size);
    const header = Buffer.alloc(8);
    header.write(type, 0, "ascii");
    header.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([header, data]);
  });
  const header = Buffer.alloc(8);
  header.write("icns", 0, "ascii");
  header.writeUInt32BE(8 + chunks.reduce((sum, chunk) => sum + chunk.length, 0), 4);
  return Buffer.concat([header, ...chunks]);
}

writeFileSync(resolve(buildDir, "icon.ico"), buildIco([16, 24, 32, 48, 64, 128, 256]));
writeFileSync(resolve(buildDir, "icon.icns"), buildIcns([
  ["icp4", 16], ["icp5", 32], ["icp6", 64], ["ic07", 128], ["ic08", 256], ["ic09", 512],
]));
console.log(`Wrote desktop icons in ${buildDir}`);
