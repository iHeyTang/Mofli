import type { EyeCfg } from "./vendor/states.js";

export const BLOUB_CONTOUR_BASES = [
  "circle",
  "squircle",
  "oval",
  "pear",
  "bean",
  "cloud",
  "onigiri",
  "toast",
  "ghost",
  "star",
] as const;

export type BloubContourBase = (typeof BLOUB_CONTOUR_BASES)[number];

export interface BloubContourFeature {
  /** Center polar angle in degrees (0=right, 90=bottom, 180=left, -90/270=top). */
  angle: number;
  /** Radial displacement (>0 outward ear/horn/puff, <0 inward pinch) in [-0.35, 0.55]. */
  height: number;
  /** Angular Gaussian half-width (sigma) in degrees [6, 70]. */
  width: number;
  /** Mirror symmetrically across the vertical axis (ideal for ears, horns, or cheek tufts). */
  mirror?: boolean;
}

export interface BloubContourLobes {
  /** Number of lobes around 360° (integer 2..12). */
  count: number;
  /** Wave amplitude in [0, 0.24]. */
  amplitude: number;
  /** Phase offset in degrees [-180, 180]. */
  phaseDeg?: number;
  /** Optional angular sector mask [startDeg, endDeg] (e.g. [35, 145] for bottom ghost hem). */
  rangeDeg?: readonly [number, number];
}

export interface BloubContourHarmonic {
  /** Integer harmonic order in [2, 6]. */
  order: number;
  /** Harmonic amplitude in [-0.22, 0.22]. */
  amp: number;
  /** Phase angle in degrees [-180, 180]. */
  phaseDeg?: number;
}

/**
 * Pure declarative, LLM-friendly base silhouette specification for Bloub rigs.
 * Compiles deterministically to a smooth 64-sample polar contour inheriting all
 * 66 poses, expressions, soft-body physics, markings, accessories, and materials.
 */
export interface BloubContourSpec {
  base?: BloubContourBase;
  /** Superellipse exponent in [1.6, 8] (2=ellipse, 3.4=squircle, 5=rounded box). */
  roundness?: number;
  /** Top-to-bottom width taper in [-0.32, 0.32] (>0 wider base like onigiri/pudding). */
  taper?: number;
  /** Bottom flattening in [0, 0.35] so plush/toast/pudding creatures sit gently flat. */
  flatBottom?: number;
  /** Optional perimeter scallop waves (cloud puffs, ghost hem, flower/star petals). */
  lobes?: BloubContourLobes;
  /** Up to 8 localized smooth Gaussian bumps or pinches (ears, horns, tufts, sprouts). */
  features?: readonly BloubContourFeature[];
  /** Up to 5 low-frequency Fourier harmonics for subtle organic silhouettes. */
  harmonics?: readonly BloubContourHarmonic[];
  /** Perimeter smoothing passes in [0, 3] (default 1). */
  smooth?: number;
}

export interface BloubDesign {
  version: 1;
  contour: number[];
  shapeSpec?: BloubContourSpec;
  expressions?: [EyeCfg, EyeCfg][];
  motion: "mellow" | "spry" | "steady" | "classic";
}

const SAMPLES = 64;
const DEG = Math.PI / 180;
const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

function wrapAngleDiff(a: number, b: number): number {
  let d = ((a - b + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function sectorWeight(deg: number, range: readonly [number, number]): number {
  const norm = (x: number) => ((x % 360) + 360) % 360;
  const a = norm(deg);
  const s = norm(range[0]);
  const e = norm(range[1]);
  const span = e >= s ? e - s : 360 - s + e;
  if (span <= 1) return 0;
  const rel = a >= s ? a - s : 360 - s + a;
  if (rel > span) return 0;
  const edge = Math.min(18, span * 0.25);
  const fadeIn = clamp(rel / edge, 0, 1);
  const fadeOut = clamp((span - rel) / edge, 0, 1);
  const u = Math.min(fadeIn, fadeOut);
  return u * u * (3 - 2 * u);
}

function superellipseR(theta: number, rx: number, ry: number, n: number): number {
  const c = Math.abs(Math.cos(theta)) / Math.max(0.2, rx);
  const s = Math.abs(Math.sin(theta)) / Math.max(0.2, ry);
  const denom = Math.pow(Math.pow(c, n) + Math.pow(s, n), 1 / n);
  return denom > 1e-4 ? 1 / denom : 1;
}

/** Validate a pure-JSON BloubContourSpec strictly against safe bounded ranges. */
export function validateBloubContourSpec(value: unknown): BloubContourSpec {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid shapeSpec");
  }
  const s = value as Record<string, unknown>;
  const allowedKeys = new Set([
    "base",
    "roundness",
    "taper",
    "flatBottom",
    "lobes",
    "features",
    "harmonics",
    "smooth",
  ]);
  for (const k of Object.keys(s)) {
    if (!allowedKeys.has(k)) throw new Error(`Unknown shapeSpec field: ${k}`);
  }
  const out: BloubContourSpec = {};
  if (s.base !== undefined) {
    if (
      typeof s.base !== "string" ||
      !(BLOUB_CONTOUR_BASES as readonly string[]).includes(s.base)
    ) {
      throw new Error(`Unsupported shapeSpec base: ${String(s.base)}`);
    }
    out.base = s.base as BloubContourBase;
  }
  const numIn = (key: string, min: number, max: number): number | undefined => {
    const v = s[key];
    if (v === undefined) return undefined;
    if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) {
      throw new Error(`Invalid shapeSpec.${key}`);
    }
    return v;
  };
  const roundness = numIn("roundness", 1.6, 8);
  if (roundness !== undefined) out.roundness = roundness;
  const taper = numIn("taper", -0.32, 0.32);
  if (taper !== undefined) out.taper = taper;
  const flatBottom = numIn("flatBottom", 0, 0.35);
  if (flatBottom !== undefined) out.flatBottom = flatBottom;
  const smooth = numIn("smooth", 0, 3);
  if (smooth !== undefined) out.smooth = Math.round(smooth);

  if (s.lobes !== undefined) {
    const l = s.lobes as Record<string, unknown>;
    if (!l || typeof l !== "object" || Array.isArray(l)) {
      throw new Error("Invalid shapeSpec.lobes");
    }
    for (const k of Object.keys(l)) {
      if (!["count", "amplitude", "phaseDeg", "rangeDeg"].includes(k)) {
        throw new Error(`Unknown shapeSpec.lobes field: ${k}`);
      }
    }
    if (
      typeof l.count !== "number" ||
      !Number.isInteger(l.count) ||
      l.count < 2 ||
      l.count > 12
    ) {
      throw new Error("shapeSpec.lobes.count must be integer 2..12");
    }
    if (
      typeof l.amplitude !== "number" ||
      !Number.isFinite(l.amplitude) ||
      l.amplitude < 0 ||
      l.amplitude > 0.24
    ) {
      throw new Error("shapeSpec.lobes.amplitude must be in [0, 0.24]");
    }
    const lobes: BloubContourLobes = { count: l.count, amplitude: l.amplitude };
    if (l.phaseDeg !== undefined) {
      if (
        typeof l.phaseDeg !== "number" ||
        !Number.isFinite(l.phaseDeg) ||
        l.phaseDeg < -360 ||
        l.phaseDeg > 360
      ) {
        throw new Error("Invalid shapeSpec.lobes.phaseDeg");
      }
      lobes.phaseDeg = l.phaseDeg;
    }
    if (l.rangeDeg !== undefined) {
      if (
        !Array.isArray(l.rangeDeg) ||
        l.rangeDeg.length !== 2 ||
        !l.rangeDeg.every(
          (n) => typeof n === "number" && Number.isFinite(n) && n >= -360 && n <= 360,
        )
      ) {
        throw new Error("Invalid shapeSpec.lobes.rangeDeg");
      }
      lobes.rangeDeg = [l.rangeDeg[0], l.rangeDeg[1]];
    }
    out.lobes = lobes;
  }

  if (s.features !== undefined) {
    if (!Array.isArray(s.features) || s.features.length > 8) {
      throw new Error("shapeSpec.features allows at most 8 items");
    }
    out.features = s.features.map((item) => {
      const f = item as Record<string, unknown>;
      if (!f || typeof f !== "object" || Array.isArray(f)) {
        throw new Error("Invalid shapeSpec feature");
      }
      for (const k of Object.keys(f)) {
        if (!["angle", "height", "width", "mirror"].includes(k)) {
          throw new Error(`Unknown shapeSpec feature field: ${k}`);
        }
      }
      if (
        typeof f.angle !== "number" ||
        !Number.isFinite(f.angle) ||
        f.angle < -360 ||
        f.angle > 360
      ) {
        throw new Error("Invalid shapeSpec feature angle");
      }
      if (
        typeof f.height !== "number" ||
        !Number.isFinite(f.height) ||
        f.height < -0.35 ||
        f.height > 0.55
      ) {
        throw new Error("Invalid shapeSpec feature height");
      }
      if (
        typeof f.width !== "number" ||
        !Number.isFinite(f.width) ||
        f.width < 6 ||
        f.width > 70
      ) {
        throw new Error("Invalid shapeSpec feature width");
      }
      if (f.mirror !== undefined && typeof f.mirror !== "boolean") {
        throw new Error("Invalid shapeSpec feature mirror");
      }
      return {
        angle: f.angle,
        height: f.height,
        width: f.width,
        ...(f.mirror ? { mirror: true } : {}),
      };
    });
  }

  if (s.harmonics !== undefined) {
    if (!Array.isArray(s.harmonics) || s.harmonics.length > 5) {
      throw new Error("shapeSpec.harmonics allows at most 5 items");
    }
    out.harmonics = s.harmonics.map((item) => {
      const h = item as Record<string, unknown>;
      if (!h || typeof h !== "object" || Array.isArray(h)) {
        throw new Error("Invalid shapeSpec harmonic");
      }
      for (const k of Object.keys(h)) {
        if (!["order", "amp", "phaseDeg"].includes(k)) {
          throw new Error(`Unknown shapeSpec harmonic field: ${k}`);
        }
      }
      if (
        typeof h.order !== "number" ||
        !Number.isInteger(h.order) ||
        h.order < 2 ||
        h.order > 6
      ) {
        throw new Error("shapeSpec harmonic order must be integer 2..6");
      }
      if (
        typeof h.amp !== "number" ||
        !Number.isFinite(h.amp) ||
        h.amp < -0.22 ||
        h.amp > 0.22
      ) {
        throw new Error("shapeSpec harmonic amp must be in [-0.22, 0.22]");
      }
      if (
        h.phaseDeg !== undefined &&
        (typeof h.phaseDeg !== "number" ||
          !Number.isFinite(h.phaseDeg) ||
          h.phaseDeg < -360 ||
          h.phaseDeg > 360)
      ) {
        throw new Error("Invalid shapeSpec harmonic phaseDeg");
      }
      return {
        order: h.order,
        amp: h.amp,
        ...(h.phaseDeg !== undefined ? { phaseDeg: h.phaseDeg } : {}),
      };
    });
  }

  return out;
}

/**
 * Compile a declarative `BloubContourSpec` into a smooth, bounded 64-point polar contour
 * directly consumable by `BotEngine.setShape()`.
 */
export function compileBloubContour(rawSpec: BloubContourSpec): number[] {
  const spec = validateBloubContourSpec(rawSpec);
  const base = spec.base ?? "squircle";

  // Base preset defaults before optional overrides
  let rx = 1.0;
  let ry = 1.0;
  let roundness = spec.roundness ?? 2.0;
  let taper = spec.taper ?? 0;
  let flatBottom = spec.flatBottom ?? 0;
  let defaultLobes: BloubContourLobes | undefined;
  const defaultFeatures: BloubContourFeature[] = [];
  const defaultHarmonics: BloubContourHarmonic[] = [];

  if (base === "squircle") {
    rx = 1.08;
    ry = 0.92;
    roundness = spec.roundness ?? 3.1;
    flatBottom = spec.flatBottom ?? 0.1;
  } else if (base === "oval") {
    rx = 1.14;
    ry = 0.88;
    roundness = spec.roundness ?? 2.15;
  } else if (base === "pear") {
    rx = 0.98;
    ry = 1.04;
    roundness = spec.roundness ?? 2.3;
    taper = spec.taper ?? 0.2;
    flatBottom = spec.flatBottom ?? 0.14;
  } else if (base === "bean") {
    rx = 0.94;
    ry = 1.06;
    roundness = spec.roundness ?? 2.25;
    defaultHarmonics.push({ order: 2, amp: 0.08, phaseDeg: 28 }, { order: 3, amp: 0.06, phaseDeg: -40 });
  } else if (base === "cloud") {
    rx = 1.13;
    ry = 0.85;
    roundness = spec.roundness ?? 2.4;
    flatBottom = spec.flatBottom ?? 0.18;
    defaultLobes = { count: 7, amplitude: 0.105, phaseDeg: -90 };
  } else if (base === "onigiri") {
    rx = 1.04;
    ry = 0.98;
    roundness = spec.roundness ?? 2.8;
    taper = spec.taper ?? 0.28;
    flatBottom = spec.flatBottom ?? 0.22;
    defaultFeatures.push({ angle: -90, height: 0.16, width: 26 });
  } else if (base === "toast") {
    rx = 0.96;
    ry = 1.02;
    roundness = spec.roundness ?? 5.0;
    flatBottom = spec.flatBottom ?? 0.06;
    defaultFeatures.push(
      { angle: -52, height: 0.17, width: 16, mirror: true },
      { angle: -90, height: 0.1, width: 28 },
      { angle: 12, height: -0.09, width: 18, mirror: true },
    );
  } else if (base === "ghost") {
    rx = 0.96;
    ry = 1.05;
    roundness = spec.roundness ?? 2.4;
    taper = spec.taper ?? 0.1;
    defaultLobes = { count: 10, amplitude: 0.11, phaseDeg: 90, rangeDeg: [34, 146] };
  } else if (base === "star") {
    rx = 1.02;
    ry = 1.02;
    roundness = spec.roundness ?? 2.0;
    defaultLobes = { count: 5, amplitude: 0.19, phaseDeg: -90 };
  }

  const lobes = spec.lobes ?? defaultLobes;
  const allFeatures = [...defaultFeatures, ...(spec.features ?? [])];
  const allHarmonics = [...defaultHarmonics, ...(spec.harmonics ?? [])];

  // Expand mirrored features symmetrically across the vertical axis
  const expandedFeatures: { rad: number; height: number; sigma: number }[] = [];
  for (const f of allFeatures) {
    expandedFeatures.push({
      rad: f.angle * DEG,
      height: f.height,
      sigma: f.width * DEG,
    });
    if (f.mirror) {
      expandedFeatures.push({
        rad: (180 - f.angle) * DEG,
        height: f.height,
        sigma: f.width * DEG,
      });
    }
  }

  const radii = new Array<number>(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    const theta = (i / SAMPLES) * Math.PI * 2;
    const deg = (i / SAMPLES) * 360;
    const sinT = Math.sin(theta);

    // Base superellipse
    let r = superellipseR(theta, rx, ry, roundness);

    // Vertical taper: widens bottom (+y, sinT > 0) when taper > 0, narrows top (-y, sinT < 0)
    if (taper !== 0) {
      r *= 1 + taper * sinT * (0.45 + 0.55 * Math.abs(Math.cos(theta)));
    }

    // Soft bottom flattening near +90° (bottom sit surface)
    if (flatBottom > 0 && sinT > 0.25) {
      const bottomFocus = Math.pow(clamp((sinT - 0.25) / 0.75, 0, 1), 1.8);
      r *= 1 - flatBottom * bottomFocus;
    }

    // Scalloped lobes
    if (lobes && lobes.amplitude > 0) {
      const w = lobes.rangeDeg ? sectorWeight(deg, lobes.rangeDeg) : 1;
      if (w > 0) {
        const phase = (lobes.phaseDeg ?? 0) * DEG;
        r += Math.cos(lobes.count * (theta - phase)) * lobes.amplitude * w;
      }
    }

    // Low-frequency harmonics
    for (const h of allHarmonics) {
      r += Math.cos(h.order * theta - (h.phaseDeg ?? 0) * DEG) * h.amp;
    }

    // Localized Gaussian bumps / pinches (ears, horns, tufts, sprouts)
    for (const f of expandedFeatures) {
      const d = wrapAngleDiff(theta, f.rad);
      const bump = Math.exp(-0.5 * (d / f.sigma) ** 2);
      r += f.height * bump;
    }

    radii[i] = clamp(r, 0.42, 1.68);
  }

  // Gentle circular smoothing passes so silhouette stays organic & prevents sharp kinks
  const smoothPasses = spec.smooth ?? 1;
  let cur = radii;
  for (let pass = 0; pass < smoothPasses; pass++) {
    const next = new Array<number>(SAMPLES);
    for (let i = 0; i < SAMPLES; i++) {
      const prev = cur[(i + SAMPLES - 1) % SAMPLES]!;
      const self = cur[i]!;
      const nxt = cur[(i + 1) % SAMPLES]!;
      next[i] = prev * 0.18 + self * 0.64 + nxt * 0.18;
    }
    cur = next;
  }

  // Enforce Bloub's max adjacent radial step <= 0.26 for smooth Catmull-Rom curves
  for (let iter = 0; iter < 4; iter++) {
    let adjusted = false;
    for (let i = 0; i < SAMPLES; i++) {
      const j = (i + 1) % SAMPLES;
      const diff = cur[j]! - cur[i]!;
      if (Math.abs(diff) > 0.25) {
        const excess = (Math.abs(diff) - 0.25) * 0.5 * Math.sign(diff);
        cur[i]! += excess;
        cur[j]! -= excess;
        adjusted = true;
      }
    }
    if (!adjusted) break;
  }

  // Normalize average radius gently near 1.0 so eyes, mounts, and accessories stay well-proportioned
  const mean = cur.reduce((s, v) => s + v, 0) / SAMPLES;
  const normScale = clamp(1.0 / Math.max(0.5, mean), 0.82, 1.22);
  return cur.map((r) => Math.round(clamp(r * normScale, 0.42, 1.65) * 10000) / 10000);
}

export function validateBloubDesign(value: unknown): BloubDesign {
  const d = value as Partial<BloubDesign> & Record<string, unknown>;
  if (
    !d ||
    typeof d !== "object" ||
    Array.isArray(d) ||
    Object.keys(d).some(
      (k) => !["version", "contour", "shapeSpec", "expressions", "motion"].includes(k),
    ) ||
    d.version !== 1
  ) {
    throw new Error("Invalid Bloub design");
  }

  const motion = (d.motion ?? (d.shapeSpec ? "mellow" : undefined)) as BloubDesign["motion"] | undefined;
  if (!motion || !["mellow", "spry", "steady", "classic"].includes(motion)) {
    throw new Error("Invalid Bloub design");
  }

  let shapeSpec: BloubContourSpec | undefined;
  if (d.shapeSpec !== undefined) {
    shapeSpec = validateBloubContourSpec(d.shapeSpec);
  }

  let contour: number[];
  if (d.contour !== undefined) {
    if (
      !Array.isArray(d.contour) ||
      d.contour.length !== SAMPLES ||
      d.contour.some((r) => typeof r !== "number" || !Number.isFinite(r) || r < 0.3 || r > 1.8)
    ) {
      throw new Error("Invalid character contour");
    }
    if (d.contour.some((r, i) => Math.abs(r - d.contour![(i + 1) % SAMPLES]!) > 0.3)) {
      throw new Error("Character contour is too sharp");
    }
    contour = [...d.contour];
  } else if (shapeSpec) {
    contour = compileBloubContour(shapeSpec);
  } else {
    throw new Error("Invalid character contour");
  }

  let expressions: [EyeCfg, EyeCfg][] | undefined;
  if (d.expressions !== undefined) {
    const rules: Record<string, [number, number]> = {
      w: [0.01, 1],
      h: [0.01, 1.5],
      open: [0, 1],
      tilt: [-90, 90],
      pupil: [0, 3],
      pupilX: [-3, 3],
      pupilY: [-3, 3],
      pupilAlpha: [0, 1],
      heart: [0, 1],
      eyeHeart: [0, 1],
      bend: [-0.4, 0.4],
      curveWeight: [0, 1],
    };
    if (!Array.isArray(d.expressions) || d.expressions.length !== 19) {
      throw new Error("Design requires 19 expression pairs");
    }
    for (const pair of d.expressions) {
      if (!Array.isArray(pair) || pair.length !== 2) throw new Error("Invalid eye pair");
      for (const eye of pair) {
        if (!eye || typeof eye !== "object" || !["w", "h", "open"].every((k) => Object.hasOwn(eye, k))) {
          throw new Error("Incomplete eye");
        }
        for (const [key, v] of Object.entries(eye)) {
          const rule = rules[key];
          if (!rule || typeof v !== "number" || !Number.isFinite(v) || v < rule[0] || v > rule[1]) {
            throw new Error(`Invalid eye parameter: ${key}`);
          }
        }
      }
    }
    expressions = structuredClone(d.expressions);
  }

  return {
    version: 1,
    contour,
    ...(shapeSpec ? { shapeSpec } : {}),
    ...(expressions ? { expressions } : {}),
    motion,
  };
}
