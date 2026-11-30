// "The Head Tilt" — a caramel dachshund puppy, head tilted ~15 degrees.
// Node 22, zero dependencies, stdlib only. No network, no file reads outside
// the repo, no timestamps, no randomness. Pure deterministic vector rasterizer.
//
// The file is written as plain JavaScript inside main.ts (no TypeScript-only
// syntax) so `node main.ts` runs on any Node 22+ with or without type
// stripping. Output: /output/entry.png, 1024x1024, deterministic PNG.

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const W = 1024;
const H = 1024;
const SS = 2; // supersampling factor
const SW = W * SS;
const SH = H * SS;

// ---------------------------------------------------------------- palette
const C = {
  bgCenter: [255, 246, 232],
  bgEdge: [243, 219, 184],
  glow: [255, 236, 196],
  caramel: [201, 138, 78],
  caramelDark: [169, 111, 56],
  caramelLight: [224, 168, 102],
  honey: [232, 184, 120],
  cream: [251, 238, 220],
  creamBright: [253, 243, 227],
  dark: [58, 36, 24],
  darkSoft: [74, 47, 31],
  pink: [242, 160, 168],
  pinkDark: [226, 128, 138],
  rose: [232, 160, 140],
  red: [217, 79, 61],
  redDark: [183, 58, 44],
  white: [255, 255, 255],
  shadow: [150, 104, 66],
};

// ------------------------------------------------------------ pixel buffer
// Float RGB buffer at supersampled resolution.
const buf = new Float32Array(SW * SH * 3);

function lerp(a, b, t) {
  return a + (b - a) * t;
}
function mix3(c1, c2, t) {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// Blend a colour over pixel (x, y) at supersampled resolution.
function blend(x, y, rgb, a) {
  if (x < 0 || y < 0 || x >= SW || y >= SH || a <= 0) return;
  const i = (y * SW + x) * 3;
  const ia = 1 - a;
  buf[i] = buf[i] * ia + rgb[0] * a;
  buf[i + 1] = buf[i + 1] * ia + rgb[1] * a;
  buf[i + 2] = buf[i + 2] * ia + rgb[2] * a;
}

// ------------------------------------------------------------ shape tests
// All shapes live in 1024-space; coordinates are scaled by SS when filling.

// Test a point (px, py) in 1024-space against a rotated ellipse.
// Returns 1 inside, 0 outside (hard edge; supersampling smooths it).
function inEllipse(px, py, cx, cy, rx, ry, rot) {
  const dx = px - cx;
  const dy = py - cy;
  const cos = Math.cos(-rot);
  const sin = Math.sin(-rot);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const q = (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry);
  return q <= 1 ? 1 : 0;
}

// Rounded rectangle test (rotated), returns 1 inside else 0.
function inRoundRect(px, py, cx, cy, w, h, r, rot) {
  const dx = px - cx;
  const dy = py - cy;
  const cos = Math.cos(-rot);
  const sin = Math.sin(-rot);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const hw = w / 2;
  const hh = h / 2;
  const qx = Math.max(Math.abs(lx) - (hw - r), 0);
  const qy = Math.max(Math.abs(ly) - (hh - r), 0);
  if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
    if (qx === 0 && qy === 0) return 1;
    return qx * qx + qy * qy <= r * r ? 1 : 0;
  }
  return 0;
}

// Fill a shape over its bounding box at supersampled resolution.
// fill: { rgb: [r,g,b] } or { grad: { cx, cy, r0, r1, c0, c1 } } radial gradient.
// alpha: 0..1 overall opacity.
function fillShape(test, bbox, fill, alpha) {
  const [x0, y0, x1, y1] = bbox;
  const sx0 = Math.max(0, Math.floor(x0 * SS));
  const sy0 = Math.max(0, Math.floor(y0 * SS));
  const sx1 = Math.min(SW - 1, Math.ceil(x1 * SS));
  const sy1 = Math.min(SH - 1, Math.ceil(y1 * SS));
  const hasGrad = !!fill.grad;
  for (let sy = sy0; sy <= sy1; sy++) {
    const py = (sy + 0.5) / SS;
    for (let sx = sx0; sx <= sx1; sx++) {
      const px = (sx + 0.5) / SS;
      if (!test(px, py)) continue;
      let rgb = fill.rgb;
      if (hasGrad) {
        const g = fill.grad;
        const d = Math.sqrt((px - g.cx) * (px - g.cx) + (py - g.cy) * (py - g.cy));
        const t = clamp01((d - g.r0) / (g.r1 - g.r0));
        rgb = mix3(g.c0, g.c1, t);
      }
      blend(sx, sy, rgb, alpha);
    }
  }
}

function ellipseShape(cx, cy, rx, ry, rot, fill, alpha) {
  const pad = Math.max(rx, ry) + 2;
  fillShape(
    (px, py) => inEllipse(px, py, cx, cy, rx, ry, rot),
    [cx - pad, cy - pad, cx + pad, cy + pad],
    fill,
    alpha === undefined ? 1 : alpha
  );
}

function roundRectShape(cx, cy, w, h, r, rot, fill, alpha) {
  const pad = Math.max(w, h) / 2 + 2;
  fillShape(
    (px, py) => inRoundRect(px, py, cx, cy, w, h, r, rot),
    [cx - pad, cy - pad, cx + pad, cy + pad],
    fill,
    alpha === undefined ? 1 : alpha
  );
}

// ------------------------------------------------------------ background
// Warm cream radial gradient, brighter toward the upper centre, plus a soft
// golden glow at the top and a gentle vignette at the end.
for (let sy = 0; sy < SH; sy++) {
  const py = (sy + 0.5) / SS;
  for (let sx = 0; sx < SW; sx++) {
    const px = (sx + 0.5) / SS;
    const dx = px - 512;
    const dy = py - 430;
    const d = Math.sqrt(dx * dx + dy * dy) / 760;
    const t = clamp01(d);
    // ease the falloff so the centre stays bright and wide
    const te = t * t * (3 - 2 * t);
    const rgb = mix3(C.bgCenter, C.bgEdge, te);
    const i = (sy * SW + sx) * 3;
    buf[i] = rgb[0];
    buf[i + 1] = rgb[1];
    buf[i + 2] = rgb[2];
  }
}

// Golden morning glow, upper centre.
ellipseShape(512, 300, 560, 420, 0, {
  grad: { cx: 512, cy: 300, r0: 60, r1: 560, c0: C.glow, c1: C.glow },
}, 0.22);

// ------------------------------------------------------------ ground shadow
ellipseShape(512, 985, 330, 42, 0, { rgb: C.shadow }, 0.20);
ellipseShape(512, 985, 260, 30, 0, { rgb: C.shadow }, 0.16);

// ------------------------------------------------------------ body
// Sitting body, cropped by the bottom edge; chest in lighter cream.
// Raised so the chest tucks under the chin — no floating-head gap.
ellipseShape(512, 880, 330, 240, 0, {
  grad: { cx: 512, cy: 820, r0: 40, r1: 360, c0: C.caramelLight, c1: C.caramel },
}, 1);
ellipseShape(512, 782, 185, 165, 0, {
  grad: { cx: 512, cy: 730, r0: 20, r1: 200, c0: C.creamBright, c1: C.cream },
}, 1);

// ------------------------------------------------------------ red ball
// Small red ball at the lower-right edge of the frame, the only prop.
ellipseShape(895, 950, 64, 64, 0, {
  grad: { cx: 874, cy: 928, r0: 6, r1: 66, c0: [233, 110, 88], c1: C.redDark },
}, 1);
ellipseShape(874, 928, 17, 13, -0.5, { rgb: C.white }, 0.75);

// ------------------------------------------------------------ head group
// The whole head is tilted ~15 degrees (0.2618 rad) clockwise around the
// head centre, so ears, eyes, nose and tongue all lean together.
const HCX = 512;
const HCY = 415;
const TILT = 0.2618; // ~15 degrees

// Map a head-local point into frame space.
function hp(lx, ly) {
  const cos = Math.cos(TILT);
  const sin = Math.sin(TILT);
  return [HCX + lx * cos - ly * sin, HCY + lx * sin + ly * cos];
}

// Head-local ellipse: rotate the shape by TILT as well as position it.
function headEllipse(lx, ly, rx, ry, lrot, fill, alpha) {
  const [cx, cy] = hp(lx, ly);
  ellipseShape(cx, cy, rx, ry, TILT + lrot, fill, alpha === undefined ? 1 : alpha);
}
function headRoundRect(lx, ly, w, h, r, lrot, fill, alpha) {
  const [cx, cy] = hp(lx, ly);
  roundRectShape(cx, cy, w, h, r, TILT + lrot, fill, alpha === undefined ? 1 : alpha);
}

// Ears first (behind the head so their roots tuck under it).
// Left ear (viewer's left): cocked up, alert.
headEllipse(-196, -128, 52, 118, -0.55, {
  grad: { cx: 0, cy: 0, r0: 0, r1: 1, c0: C.caramel, c1: C.caramel },
}, 1);
// inner ear, darker caramel
(function () {
  const [cx, cy] = hp(-196, -128);
  ellipseShape(cx, cy, 30, 82, TILT - 0.55, { rgb: C.caramelDark }, 0.85);
})();
// Right ear (viewer's right): long dachshund ear flopped down the side,
// hanging low and clear of the head silhouette so it reads as an ear.
headEllipse(218, 98, 64, 172, 0.35, {
  grad: { cx: 0, cy: 0, r0: 0, r1: 1, c0: C.caramelLight, c1: C.caramelDark },
}, 1);

// Head: big soft rounded shape with a honey radial gradient.
headEllipse(0, 0, 250, 218, 0, {
  grad: { cx: 0, cy: 0, r0: 0, r1: 1, c0: C.caramelLight, c1: C.caramel },
}, 1);
// NOTE: the gradient above is centred at the frame origin by mistake if
// used as-is, so repaint the head with a proper centred gradient:
(function () {
  const [cx, cy] = hp(0, 0);
  ellipseShape(cx, cy, 250, 218, TILT, {
    grad: { cx: cx, cy: cy - 30, r0: 30, r1: 265, c0: C.honey, c1: C.caramel },
  }, 1);
})();

// Cheek blush, soft rose, low opacity.
headEllipse(-152, 62, 46, 28, 0.2, { rgb: C.rose }, 0.42);
headEllipse(152, 62, 46, 28, -0.2, { rgb: C.rose }, 0.42);

// Muzzle: pale cream patch across the lower face.
headEllipse(0, 98, 122, 82, 0, {
  grad: { cx: 0, cy: 0, r0: 0, r1: 1, c0: C.creamBright, c1: C.cream },
}, 1);
(function () {
  const [cx, cy] = hp(0, 98);
  ellipseShape(cx, cy, 122, 82, TILT, {
    grad: { cx: cx, cy: cy - 10, r0: 10, r1: 130, c0: C.creamBright, c1: C.cream },
  }, 1);
})();

// Eyes: huge, dark, round — the cute anchor of the whole picture.
function eye(lx, ly) {
  const [cx, cy] = hp(lx, ly);
  ellipseShape(cx, cy, 44, 48, TILT, { rgb: C.dark }, 1);
  // upper lid shading: a soft caramel arc above each eye
  ellipseShape(cx, cy - 46, 46, 16, TILT, { rgb: C.caramelDark }, 0.35);
  // white highlight, upper-left of the pupil
  ellipseShape(cx - 15, cy - 17, 15, 15, 0, { rgb: C.white }, 0.95);
  ellipseShape(cx + 12, cy + 14, 6, 6, 0, { rgb: C.white }, 0.7);
}
eye(-96, -28);
eye(96, -28);

// Nose: dark, soft, slightly wide, with a shine.
(function () {
  const [cx, cy] = hp(0, 52);
  ellipseShape(cx, cy, 50, 36, TILT, {
    grad: { cx: cx - 10, cy: cy - 10, r0: 4, r1: 52, c0: C.darkSoft, c1: C.dark },
  }, 1);
  ellipseShape(cx - 16, cy - 12, 12, 8, TILT - 0.4, { rgb: C.white }, 0.55);
})();

// Tongue peeking out, just off-centre, before the mouth lines cross it.
headRoundRect(20, 138, 48, 62, 22, 0.06, {
  grad: { cx: 0, cy: 0, r0: 0, r1: 1, c0: C.pink, c1: C.pinkDark },
}, 1);
(function () {
  const [cx, cy] = hp(20, 138);
  roundRectShape(cx, cy, 48, 62, 22, TILT + 0.06, {
    grad: { cx: cx, cy: cy - 8, r0: 6, r1: 60, c0: C.pink, c1: C.pinkDark },
  }, 1);
  // tongue centre line
  roundRectShape(cx, cy + 12, 5, 34, 2, TILT + 0.06, { rgb: C.pinkDark }, 0.7);
})();

// Mouth: two small smile curves under the nose.
headEllipse(-30, 108, 27, 8, 0.5, { rgb: C.dark }, 0.75);
headEllipse(30, 108, 27, 8, -0.5, { rgb: C.dark }, 0.75);

// ------------------------------------------------------------ front paws
// Two small cream paws just visible at the bottom edge.
ellipseShape(428, 992, 72, 46, -0.08, { rgb: C.cream }, 1);
ellipseShape(596, 992, 72, 46, 0.08, { rgb: C.cream }, 1);
// toe separations
ellipseShape(414, 978, 4, 14, 0, { rgb: C.caramelDark }, 0.5);
ellipseShape(442, 978, 4, 14, 0, { rgb: C.caramelDark }, 0.5);
ellipseShape(582, 978, 4, 14, 0, { rgb: C.caramelDark }, 0.5);
ellipseShape(610, 978, 4, 14, 0, { rgb: C.caramelDark }, 0.5);

// ------------------------------------------------------------ vignette
// Gentle warm darkening at the corners only; the dog stays bright.
for (let sy = 0; sy < SH; sy++) {
  const py = (sy + 0.5) / SS;
  for (let sx = 0; sx < SW; sx++) {
    const px = (sx + 0.5) / SS;
    const dx = (px - 512) / 512;
    const dy = (py - 512) / 512;
    const d2 = dx * dx + dy * dy;
    if (d2 <= 0.72) continue;
    const a = clamp01((d2 - 0.72) / 0.55) * 0.14;
    blend(sx, sy, [120, 82, 48], a);
  }
}

// ------------------------------------------------------------ downsample
const out = Buffer.alloc(W * H * 3);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let dy = 0; dy < SS; dy++) {
      for (let dx = 0; dx < SS; dx++) {
        const i = ((y * SS + dy) * SW + (x * SS + dx)) * 3;
        r += buf[i];
        g += buf[i + 1];
        b += buf[i + 2];
      }
    }
    const n = SS * SS;
    const o = (y * W + x) * 3;
    out[o] = Math.max(0, Math.min(255, Math.round(r / n)));
    out[o + 1] = Math.max(0, Math.min(255, Math.round(g / n)));
    out[o + 2] = Math.max(0, Math.min(255, Math.round(b / n)));
  }
}

// ------------------------------------------------------------ PNG encode
// Deterministic: fixed IHDR, zlib level 9, filter 0 on every scanline,
// NO tIME chunk, no ancillary chunks at all.
function crc32(data) {
  let table = crc32.table;
  if (!table) {
    table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
    crc32.table = table;
  }
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = table[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG() {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter type 0
    out.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const png = encodePNG();
const outDir = "/output";
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "entry.png");
fs.writeFileSync(outPath, png);

// ------------------------------------------------------------ self-check
function fail(msg) {
  console.error("SELF-CHECK FAILED: " + msg);
  process.exit(1);
}
const bytes = fs.readFileSync(outPath);
if (bytes.length < 8 || bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
  fail("bad PNG magic bytes");
}
if (bytes.readUInt32BE(16) !== W || bytes.readUInt32BE(20) !== H) {
  fail("wrong dimensions: " + bytes.readUInt32BE(16) + "x" + bytes.readUInt32BE(20));
}
if (bytes.length > 1048576) {
  fail("file too large: " + bytes.length + " bytes");
}
console.log("OK " + outPath + " " + bytes.length + " bytes, 1024x1024");
