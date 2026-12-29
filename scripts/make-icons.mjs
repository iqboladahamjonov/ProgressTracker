// Generates the original Progress Tracker icon at 16/32/48/128 px (no dependencies).
// Artwork: teal rounded square, white track, amber fill at ~62% with a round marker at its edge.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const OUT = new URL('../apps/extension/public/icons/', import.meta.url);
const SIZES = [16, 32, 48, 128];
const SS = 4; // supersampling per axis

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const TEAL = hex('#0f766e');
const TRACK = hex('#e6fffb');
const AMBER = hex('#f59e0b');
const WHITE = hex('#ffffff');

// Signed distance to a rounded rectangle (centre cx,cy; half-size hw,hh; radius r).
function sdRoundRect(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - hw + r;
  const qy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
const sdCircle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;

/** Colour at a point in unit space (0..1), or null when transparent. */
function shade(u, v, size) {
  // Thicker strokes at small sizes keep the bar legible at 16 px.
  const small = size <= 16;
  if (sdRoundRect(u, v, 0.5, 0.5, 0.5, 0.5, 0.2) > 0) return null;
  const barHalf = small ? 0.15 : 0.11;
  const left = 0.17;
  const right = 0.83;
  const fillEnd = left + (right - left) * 0.62;
  const cy = 0.55;
  const marker = sdCircle(u, v, fillEnd, cy, barHalf * (small ? 1.05 : 1.45));
  if (!small && marker <= 0) {
    return sdCircle(u, v, fillEnd, cy, barHalf * 0.75) <= 0 ? AMBER : WHITE;
  }
  const inTrack = sdRoundRect(u, v, (left + right) / 2, cy, (right - left) / 2, barHalf, barHalf) <= 0;
  if (inTrack) {
    const inFill = sdRoundRect(u, v, (left + fillEnd) / 2, cy, (fillEnd - left) / 2, barHalf, barHalf) <= 0;
    return inFill || u <= fillEnd ? AMBER : TRACK;
  }
  // Three small "tick" marks above the bar, suggesting a scale.
  if (!small) {
    for (const t of [0.17, 0.5, 0.83]) {
      if (sdRoundRect(u, v, t, 0.3, 0.025, 0.06, 0.02) <= 0) return TRACK;
    }
  }
  return TEAL;
}

function render(size) {
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = shade((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size, size);
          if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
        }
      }
      const i = (y * size + x) * 4;
      if (a) { px[i] = r / a; px[i + 1] = g / a; px[i + 2] = b / a; }
      px[i + 3] = Math.round((255 * a) / (SS * SS));
    }
  }
  return px;
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
for (const size of SIZES) {
  writeFileSync(new URL(`icon-${size}.png`, OUT), png(size, render(size)));
  console.log(`icons/icon-${size}.png`);
}

// Store logo for the Microsoft Edge Add-ons listing (300×300 recommended). Not part of the package.
const STORE = new URL('../store/promo/', import.meta.url);
mkdirSync(STORE, { recursive: true });
writeFileSync(new URL('store-logo-300x300.png', STORE), png(300, render(300)));
console.log('store/promo/store-logo-300x300.png');
