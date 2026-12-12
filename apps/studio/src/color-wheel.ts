import type { SurfaceGradient, SurfaceGradientStop } from "@mofli/core";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const v = clamp(c, 0, 1);
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

export function hexToOklch(hex: string): { L: number; C: number; H: number } {
  const clean = hex.replace(/^#/, "");
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  const r = srgbToLinear(((n >> 16) & 255) / 255);
  const g = srgbToLinear(((n >> 8) & 255) / 255);
  const b = srgbToLinear((n & 255) / 255);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const kb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(a, kb);
  const H = ((Math.atan2(kb, a) * 180) / Math.PI + 360) % 360;
  return { L, C, H };
}

export function oklchToHex(L: number, C: number, Hdeg: number): string {
  const h = (Hdeg * Math.PI) / 180;
  const toLinRgb = (cTry: number) => {
    const a = cTry * Math.cos(h);
    const b = cTry * Math.sin(h);
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.291485548 * b;
    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ] as const;
  };
  const inGamut = (rgb: readonly [number, number, number]) =>
    rgb[0] >= -0.001 &&
    rgb[0] <= 1.001 &&
    rgb[1] >= -0.001 &&
    rgb[1] <= 1.001 &&
    rgb[2] >= -0.001 &&
    rgb[2] <= 1.001;

  let rgb = toLinRgb(C);
  if (!inGamut(rgb) && C > 0) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5;
      if (inGamut(toLinRgb(mid))) lo = mid;
      else hi = mid;
    }
    rgb = toLinRgb(lo);
  }
  const hex = (x: number) =>
    Math.round(linearToSrgb(x) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(rgb[0])}${hex(rgb[1])}${hex(rgb[2])}`;
}

/**
 * Generates a natural analogous OKLCH color-wheel gradient seeded from `baseHex`.
 * Walks monotonically around the color wheel (+26deg per step) with smooth lightness progression
 * so custom gradients never cut across muddy RGB gray dead-zones.
 */
export function buildColorWheelGradient(
  baseHex: string,
  stopCount = 3,
  kind: "linear" | "radial" = "linear",
  angle = 72,
): SurfaceGradient {
  const count = clamp(Math.round(stopCount), 2, 4);
  const { L, C, H } = hexToOklch(baseHex);

  // Near-achromatic charcoal/black -> tasteful cool slate-indigo twilight arc
  if (C < 0.025 && L < 0.36) {
    const stops: SurfaceGradientStop[] = Array.from({ length: count }, (_, i) => {
      const t = i / (count - 1);
      return {
        offset: Math.round(t * 100) / 100,
        color: oklchToHex(0.52 - t * 0.26, 0.045 - t * 0.02, 245 + t * 28),
      };
    });
    return kind === "radial"
      ? { kind: "radial", center: { x: -0.1, y: -0.14 }, radius: 1.15, stops }
      : { kind: "linear", angle, stops };
  }

  // Near-achromatic white/cream -> gentle warm pearl-sand arc
  if (C < 0.025 && L > 0.84) {
    const stops: SurfaceGradientStop[] = Array.from({ length: count }, (_, i) => {
      const t = i / (count - 1);
      return {
        offset: Math.round(t * 100) / 100,
        color: oklchToHex(0.9 - t * 0.14, 0.022 + t * 0.028, 88 - t * 24),
      };
    });
    return kind === "radial"
      ? { kind: "radial", center: { x: -0.1, y: -0.14 }, radius: 1.15, stops }
      : { kind: "linear", angle, stops };
  }

  // Walk smoothly along the color wheel from the user's chosen base color!
  // Warm hues (0..100deg) step subtly toward cooler rose/amber (-26deg);
  // Cool/botanical hues step smoothly forward (+26deg).
  const dir = H < 105 ? -1 : 1;
  const totalHueSpan = count === 2 ? 34 : count === 3 ? 52 : 64;
  const startL = clamp(L + 0.06, 0.56, 0.83);
  const endL = clamp(startL - 0.21, 0.36, 0.68);
  const baseC = clamp(C, 0.065, 0.155);

  const stops: SurfaceGradientStop[] = Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const lVal = startL + (endL - startL) * t;
    const cVal = baseC * (0.92 + 0.16 * Math.sin(t * Math.PI));
    const hVal = (H + dir * totalHueSpan * t + 360) % 360;
    return {
      offset: Math.round(t * 100) / 100,
      color: i === 0 && L >= 0.5 && L <= 0.85 ? baseHex.toLowerCase() : oklchToHex(lVal, cVal, hVal),
    };
  });

  return kind === "radial"
    ? { kind: "radial", center: { x: -0.1, y: -0.14 }, radius: 1.15, stops }
    : { kind: "linear", angle, stops };
}

/** Interpolates a midpoint color along the shorter OKLCH color-wheel arc between two stops. */
export function interpolateOklchHex(hexA: string, hexB: string, t = 0.5): string {
  const a = hexToOklch(hexA);
  const b = hexToOklch(hexB);
  let dh = ((b.H - a.H + 540) % 360) - 180;
  if (Math.abs(dh) < 0.01) dh = 0;
  const L = a.L + (b.L - a.L) * t;
  const C = a.C + (b.C - a.C) * t;
  const H = (a.H + dh * t + 360) % 360;
  return oklchToHex(L, C, H);
}

/** Re-spaces stops evenly across [0, 1] after adding or removing a stop. */
export function redistributeStopOffsets(
  colors: readonly string[],
): SurfaceGradientStop[] {
  const n = colors.length;
  return colors.map((color, i) => ({
    offset: n <= 1 ? 0 : Math.round((i / (n - 1)) * 100) / 100,
    color,
  }));
}
