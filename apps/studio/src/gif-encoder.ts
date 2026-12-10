/**
 * Zero-dependency pure TypeScript GIF89a encoder with:
 * - Adaptive 255-color median-cut global palette (5-bit/channel histogram)
 * - Dedicated transparent background index (255) + disposal method 2 (restore to background)
 * - Temporally stable subtle 4x4 Bayer ordered dithering (no frame-to-frame shimmer)
 * - Tight per-frame opaque bounding-box cropping + NETSCAPE2.0 infinite loop
 */

export interface GifFrameInput {
  rgba: Uint8ClampedArray;
  delayMs: number;
}

const TRANSPARENT_INDEX = 255;
const ALPHA_THRESHOLD = 104;

// Subtle 4x4 Bayer matrix normalized to [-1, +1] for gentle, shimmer-free dithering
const BAYER_4X4 = [
  -0.9375, 0.0625, -0.6875, 0.3125,
  0.5625, -0.4375, 0.8125, -0.1875,
  -0.5625, 0.4375, -0.8125, 0.1875,
  0.9375, -0.0625, 0.6875, -0.3125,
];

interface ColorBin {
  idx: number;
  count: number;
  r: number;
  g: number;
  b: number;
}

interface ColorBox {
  bins: ColorBin[];
  total: number;
  rMin: number;
  rMax: number;
  gMin: number;
  gMax: number;
  bMin: number;
  bMax: number;
}

function makeBox(bins: ColorBin[]): ColorBox {
  let rMin = 255,
    rMax = 0,
    gMin = 255,
    gMax = 0,
    bMin = 255,
    bMax = 0,
    total = 0;
  for (const bin of bins) {
    total += bin.count;
    if (bin.r < rMin) rMin = bin.r;
    if (bin.r > rMax) rMax = bin.r;
    if (bin.g < gMin) gMin = bin.g;
    if (bin.g > gMax) gMax = bin.g;
    if (bin.b < bMin) bMin = bin.b;
    if (bin.b > bMax) bMax = bin.b;
  }
  return { bins, total, rMin, rMax, gMin, gMax, bMin, bMax };
}

function buildAdaptivePalette(frames: readonly GifFrameInput[]) {
  const counts = new Uint32Array(32768);
  const sumR = new Float64Array(32768);
  const sumG = new Float64Array(32768);
  const sumB = new Float64Array(32768);

  for (const frame of frames) {
    const d = frame.rgba;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3]! < ALPHA_THRESHOLD) continue;
      const r = d[i]!;
      const g = d[i + 1]!;
      const b = d[i + 2]!;
      const idx = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      counts[idx] = counts[idx]! + 1;
      sumR[idx] = sumR[idx]! + r;
      sumG[idx] = sumG[idx]! + g;
      sumB[idx] = sumB[idx]! + b;
    }
  }

  const bins: ColorBin[] = [];
  for (let i = 0; i < 32768; i++) {
    const c = counts[i]!;
    if (!c) continue;
    bins.push({
      idx: i,
      count: c,
      r: sumR[i]! / c,
      g: sumG[i]! / c,
      b: sumB[i]! / c,
    });
  }

  const palette = new Uint8Array(256 * 3);
  const lut = new Uint8Array(32768);
  if (!bins.length) {
    // Empty transparent animation fallback
    return { palette, lookup: () => 0 };
  }

  const boxes: ColorBox[] = [makeBox(bins)];
  while (boxes.length < 255) {
    let bestIdx = -1;
    let bestScore = -1;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i]!;
      if (box.bins.length < 2) continue;
      const range = Math.max(
        box.rMax - box.rMin,
        box.gMax - box.gMin,
        box.bMax - box.bMin,
      );
      if (range <= 1) continue;
      // Favor splitting boxes with both high visual spread and significant pixel weight
      const score = range * Math.sqrt(box.total);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;

    const target = boxes[bestIdx]!;
    const dr = target.rMax - target.rMin;
    const dg = target.gMax - target.gMin;
    const db = target.bMax - target.bMin;
    const channel: "r" | "g" | "b" =
      dr >= dg && dr >= db ? "r" : dg >= db ? "g" : "b";

    target.bins.sort((a, b) => a[channel] - b[channel]);
    const half = target.total / 2;
    let acc = 0;
    let split = 1;
    for (let i = 0; i < target.bins.length - 1; i++) {
      acc += target.bins[i]!.count;
      if (acc >= half) {
        split = i + 1;
        break;
      }
    }
    const left = makeBox(target.bins.slice(0, split));
    const right = makeBox(target.bins.slice(split));
    boxes.splice(bestIdx, 1, left, right);
  }

  const palCount = Math.min(255, boxes.length);
  for (let i = 0; i < palCount; i++) {
    const box = boxes[i]!;
    let wr = 0,
      wg = 0,
      wb = 0;
    for (const bin of box.bins) {
      wr += bin.r * bin.count;
      wg += bin.g * bin.count;
      wb += bin.b * bin.count;
    }
    const denom = Math.max(1, box.total);
    palette[i * 3] = Math.max(0, Math.min(255, Math.round(wr / denom)));
    palette[i * 3 + 1] = Math.max(0, Math.min(255, Math.round(wg / denom)));
    palette[i * 3 + 2] = Math.max(0, Math.min(255, Math.round(wb / denom)));
  }

  // Fill exact nearest-color LUT for every non-empty histogram bucket (plus adjacent dither buckets lazily)
  const lutComputed = new Uint8Array(32768);
  const mapRgb = (r: number, g: number, b: number) => {
    let best = 0;
    let bestDist = Infinity;
    for (let p = 0; p < palCount; p++) {
      const dr = r - palette[p * 3]!;
      const dg = g - palette[p * 3 + 1]!;
      const db = b - palette[p * 3 + 2]!;
      // Perceptual weighted Euclidean distance
      const dist = dr * dr * 2 + dg * dg * 4 + db * db * 3;
      if (dist < bestDist) {
        bestDist = dist;
        best = p;
        if (dist === 0) break;
      }
    }
    return best;
  };

  for (const bin of bins) {
    lut[bin.idx] = mapRgb(bin.r, bin.g, bin.b);
    lutComputed[bin.idx] = 1;
  }

  return {
    palette,
    lookup(r: number, g: number, b: number) {
      const idx = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      if (!lutComputed[idx]) {
        lut[idx] = mapRgb((r & 0xf8) + 4, (g & 0xf8) + 4, (b & 0xf8) + 4);
        lutComputed[idx] = 1;
      }
      return lut[idx]!;
    },
  };
}

class ByteWriter {
  private buf: Uint8Array;
  private len = 0;

  constructor(initial = 65536) {
    this.buf = new Uint8Array(initial);
  }

  private ensure(extra: number) {
    if (this.len + extra <= this.buf.length) return;
    let next = this.buf.length * 2;
    while (next < this.len + extra) next *= 2;
    const grown = new Uint8Array(next);
    grown.set(this.buf.subarray(0, this.len));
    this.buf = grown;
  }

  byte(v: number) {
    this.ensure(1);
    this.buf[this.len++] = v & 0xff;
  }

  u16(v: number) {
    this.ensure(2);
    this.buf[this.len++] = v & 0xff;
    this.buf[this.len++] = (v >> 8) & 0xff;
  }

  bytes(data: ArrayLike<number>) {
    this.ensure(data.length);
    for (let i = 0; i < data.length; i++) {
      this.buf[this.len++] = data[i]! & 0xff;
    }
  }

  ascii(text: string) {
    this.ensure(text.length);
    for (let i = 0; i < text.length; i++) {
      this.buf[this.len++] = text.charCodeAt(i) & 0xff;
    }
  }

  finish(): Uint8Array<ArrayBuffer> {
    const out = new Uint8Array(new ArrayBuffer(this.len));
    out.set(this.buf.subarray(0, this.len));
    return out;
  }
}

const HASH_SIZE = 8192;
const HASH_MASK = HASH_SIZE - 1;

function writeLzwData(writer: ByteWriter, indices: Uint8Array) {
  const minCodeSize = 8;
  const clearCode = 1 << minCodeSize; // 256
  const eoiCode = clearCode + 1; // 257
  writer.byte(minCodeSize);

  const hashKeys = new Int32Array(HASH_SIZE);
  const hashVals = new Int16Array(HASH_SIZE);
  hashKeys.fill(-1);

  let nextCode = eoiCode + 1;
  let codeSize = minCodeSize + 1;

  const subBlock = new Uint8Array(255);
  let subLen = 0;
  let bitBuf = 0;
  let bitCount = 0;

  const flushSubBlock = () => {
    if (!subLen) return;
    writer.byte(subLen);
    writer.bytes(subBlock.subarray(0, subLen));
    subLen = 0;
  };

  const emitCode = (code: number) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      subBlock[subLen++] = bitBuf & 0xff;
      bitBuf >>= 8;
      bitCount -= 8;
      if (subLen === 255) flushSubBlock();
    }
  };

  emitCode(clearCode);
  let prefix = indices[0] ?? 0;

  for (let i = 1; i < indices.length; i++) {
    const suffix = indices[i]!;
    const key = (prefix << 8) | suffix;
    let slot = ((key * 2654435761) >>> 19) & HASH_MASK;
    let found = -1;
    while (true) {
      const k = hashKeys[slot]!;
      if (k === key) {
        found = hashVals[slot]!;
        break;
      }
      if (k === -1) break;
      slot = (slot + 1) & HASH_MASK;
    }

    if (found >= 0) {
      prefix = found;
    } else {
      emitCode(prefix);
      if (nextCode < 4096) {
        hashKeys[slot] = key;
        hashVals[slot] = nextCode++;
        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize++;
        }
      } else {
        emitCode(clearCode);
        hashKeys.fill(-1);
        nextCode = eoiCode + 1;
        codeSize = minCodeSize + 1;
      }
      prefix = suffix;
    }
  }

  emitCode(prefix);
  emitCode(eoiCode);
  if (bitCount > 0) {
    subBlock[subLen++] = bitBuf & 0xff;
  }
  flushSubBlock();
  writer.byte(0); // block terminator
}

/** Encode RGBA frames into a transparent looping GIF89a binary. */
export function encodeAnimatedGif(
  width: number,
  height: number,
  frames: readonly GifFrameInput[],
): Uint8Array<ArrayBuffer> {
  if (!frames.length) throw new Error("GIF requires at least one frame");
  const { palette, lookup } = buildAdaptivePalette(frames);
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const writer = new ByteWriter(Math.max(65536, frames.length * w * h * 0.25));

  // Header + Logical Screen Descriptor (Global Color Table: 256 colors, bg = 255 transparent)
  writer.ascii("GIF89a");
  writer.u16(w);
  writer.u16(h);
  writer.byte(0xf7);
  writer.byte(TRANSPARENT_INDEX);
  writer.byte(0);
  writer.bytes(palette);

  // NETSCAPE2.0 looping extension (infinite loop = 0)
  writer.bytes([0x21, 0xff, 0x0b]);
  writer.ascii("NETSCAPE2.0");
  writer.bytes([0x03, 0x01, 0x00, 0x00, 0x00]);

  for (const frame of frames) {
    const rgba = frame.rgba;
    // Measure tight opaque bounding box to keep GIF compact
    let minX = w,
      minY = h,
      maxX = -1,
      maxY = -1;
    for (let y = 0; y < h; y++) {
      const row = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (rgba[row + x * 4 + 3]! >= ALPHA_THRESHOLD) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const empty = maxX < minX || maxY < minY;
    const fx = empty ? 0 : minX;
    const fy = empty ? 0 : minY;
    const fw = empty ? 1 : maxX - minX + 1;
    const fh = empty ? 1 : maxY - minY + 1;

    const indices = new Uint8Array(fw * fh);
    if (empty) {
      indices[0] = TRANSPARENT_INDEX;
    } else {
      let out = 0;
      for (let y = fy; y < fy + fh; y++) {
        const bayerRow = (y & 3) * 4;
        const row = y * w * 4;
        for (let x = fx; x < fx + fw; x++) {
          const p = row + x * 4;
          if (rgba[p + 3]! < ALPHA_THRESHOLD) {
            indices[out++] = TRANSPARENT_INDEX;
            continue;
          }
          // Gentle +/-3 ordered Bayer dither for silky gradients & plush fur with zero flicker
          const d = BAYER_4X4[bayerRow + (x & 3)]! * 3.5;
          const r = Math.max(0, Math.min(255, Math.round(rgba[p]! + d)));
          const g = Math.max(0, Math.min(255, Math.round(rgba[p + 1]! + d)));
          const b = Math.max(0, Math.min(255, Math.round(rgba[p + 2]! + d)));
          indices[out++] = lookup!(r, g, b);
        }
      }
    }

    // Graphic Control Extension: disposal = 2 (restore to background), transparent flag = 1
    const delayCs = Math.max(2, Math.round(frame.delayMs / 10));
    writer.bytes([0x21, 0xf9, 0x04, 0x09]);
    writer.u16(delayCs);
    writer.byte(TRANSPARENT_INDEX);
    writer.byte(0x00);

    // Image Descriptor
    writer.byte(0x2c);
    writer.u16(fx);
    writer.u16(fy);
    writer.u16(fw);
    writer.u16(fh);
    writer.byte(0x00);

    writeLzwData(writer, indices);
  }

  writer.byte(0x3b); // GIF trailer
  return writer.finish();
}
