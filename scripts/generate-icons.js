/**
 * Generates crisp PNG (256x256, 32x32) and ICO app/tray icons for SignalDeck
 * using pure Node.js (built-in zlib) — zero native dependencies.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ASSETS_DIR = path.join(__dirname, '..', 'assets');
fs.mkdirSync(ASSETS_DIR, { recursive: true });

// CRC32 table for PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function blendPixel(buf, width, height, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= width || y >= height || a <= 0) return;
  const idx = (y * width + x) * 4;
  const sa = a / 255;
  const da = buf[idx + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * sa + buf[idx] * da * (1 - sa)) / outA);
  buf[idx + 1] = Math.round((g * sa + buf[idx + 1] * da * (1 - sa)) / outA);
  buf[idx + 2] = Math.round((b * sa + buf[idx + 2] * da * (1 - sa)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function renderSignalDeckIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size;
  const cx = (s - 1) / 2;
  const cy = (s - 1) / 2;
  const rad = s * 0.44;
  const corner = s * 0.22;

  // Rounded-square obsidian badge with luminous amber/cyan border + radar pulse glyph
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = Math.abs(x - cx) - (rad - corner);
      const dy = Math.abs(y - cy) - (rad - corner);
      const dist = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - corner;

      if (dist > 1.2) continue;
      const edgeAlpha = 1 - smoothstep(-0.8, 1.0, dist);

      // Subtle diagonal obsidian gradient
      const t = (x + y) / (2 * s);
      let r = Math.round(9 + t * 14);
      let g = Math.round(13 + t * 16);
      let b = Math.round(24 + t * 24);

      // Subtle inner cyan glow top-right
      const g1 = Math.max(0, 1 - Math.hypot(x - s * 0.72, y - s * 0.28) / (s * 0.55));
      r += Math.round(g1 * 12);
      g += Math.round(g1 * 65);
      b += Math.round(g1 * 90);

      // Subtle inner amber glow bottom-left
      const g2 = Math.max(0, 1 - Math.hypot(x - s * 0.28, y - s * 0.72) / (s * 0.5));
      r += Math.round(g2 * 70);
      g += Math.round(g2 * 40);
      b += Math.round(g2 * 8);

      // Crisp luminous border ring
      if (dist > -s * 0.055 && dist <= 0.8) {
        const bt = x / s;
        r = Math.round(245 * (1 - bt) + 34 * bt);
        g = Math.round(158 * (1 - bt) + 211 * bt);
        b = Math.round(11 * (1 - bt) + 238 * bt);
      }

      blendPixel(buf, s, s, x, y, Math.min(255, r), Math.min(255, g), Math.min(255, b), Math.round(edgeAlpha * 255));
    }
  }

  // Draw crisp signal bars + pulse node (amber -> cyan)
  const bars = [
    { x: 0.25, h: 0.22, color: [245, 158, 11] },
    { x: 0.41, h: 0.36, color: [251, 191, 36] },
    { x: 0.57, h: 0.50, color: [34, 211, 238] },
    { x: 0.73, h: 0.30, color: [16, 185, 129] }
  ];
  const barW = Math.max(2, s * 0.095);
  const baseY = s * 0.72;

  for (const bar of bars) {
    const bx0 = bar.x * s - barW / 2;
    const bx1 = bar.x * s + barW / 2;
    const by0 = baseY - bar.h * s;
    const by1 = baseY;
    const br = barW * 0.42;

    for (let y = Math.floor(by0 - 2); y <= Math.ceil(by1 + 2); y++) {
      for (let x = Math.floor(bx0 - 2); x <= Math.ceil(bx1 + 2); x++) {
        const rx = (bx0 + bx1) / 2;
        const ry = (by0 + by1) / 2;
        const dx = Math.abs(x - rx) - (barW / 2 - br);
        const dy = Math.abs(y - ry) - ((by1 - by0) / 2 - br);
        const d = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - br;
        if (d < 1.0) {
          const a = (1 - smoothstep(-0.7, 0.9, d)) * 255;
          blendPixel(buf, s, s, x, y, bar.color[0], bar.color[1], bar.color[2], a);
        }
      }
    }
  }

  // Signal dot above tallest bar
  const dotX = 0.57 * s;
  const dotY = s * 0.16;
  const dotR = Math.max(1.5, s * 0.055);
  for (let y = Math.floor(dotY - dotR - 2); y <= Math.ceil(dotY + dotR + 2); y++) {
    for (let x = Math.floor(dotX - dotR - 2); x <= Math.ceil(dotX + dotR + 2); x++) {
      const d = Math.hypot(x - dotX, y - dotY) - dotR;
      if (d < 1.2) {
        const a = (1 - smoothstep(-0.6, 0.8, d)) * 255;
        blendPixel(buf, s, s, x, y, 255, 255, 255, a);
      }
    }
  }

  return encodePNG(s, s, buf);
}

function buildIcoFromPngs(entries) {
  // Modern ICO format embedding PNG images directly
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;
  for (const e of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = e.size >= 256 ? 0 : e.size;
    dir[1] = e.size >= 256 ? 0 : e.size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4); // planes
    dir.writeUInt16LE(32, 6); // bpp
    dir.writeUInt32LE(e.png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    offset += e.png.length;
  }
  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)]);
}

const png256 = renderSignalDeckIcon(256);
const png64 = renderSignalDeckIcon(64);
const png32 = renderSignalDeckIcon(32);
const png16 = renderSignalDeckIcon(16);

fs.writeFileSync(path.join(ASSETS_DIR, 'icon.png'), png256);
fs.writeFileSync(path.join(ASSETS_DIR, 'tray.png'), png32);
fs.writeFileSync(path.join(ASSETS_DIR, 'icon.ico'), buildIcoFromPngs([
  { size: 16, png: png16 },
  { size: 32, png: png32 },
  { size: 64, png: png64 },
  { size: 256, png: png256 }
]));

console.log('Generated icons in', ASSETS_DIR, {
  'icon.png': png256.length,
  'tray.png': png32.length,
  'icon.ico': fs.statSync(path.join(ASSETS_DIR, 'icon.ico')).size
});
