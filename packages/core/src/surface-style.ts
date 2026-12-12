import type { Point } from "./index.js";

const HEX6_RE = /^#[0-9a-fA-F]{6}$/;
const HEX3_RE = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/;

export type SurfaceGradientKind = "linear" | "radial";

export interface SurfaceGradientStop {
  /** Normalized stop position along the gradient axis or radius in [0, 1]. */
  offset: number;
  /** Hex color (#RRGGBB). */
  color: string;
}

export interface SurfaceGradient {
  kind: SurfaceGradientKind;
  /** Angle in degrees for linear gradients (0 = left->right, 90 = top->bottom; default 90). */
  angle?: number;
  /** Focal center offset in normalized body radii [-0.7, 0.7] for radial gradients (default 0, -0.1). */
  center?: Point;
  /** Normalized radius multiplier for radial gradients [0.35, 2.0] (default 1.05). */
  radius?: number;
  /** 2 to 4 color stops sorted by offset. */
  stops: SurfaceGradientStop[];
}

export interface SurfaceParams {
  /** Procedural surface texture/grain detail amplitude [0, 2] (default 1). */
  detail?: number;
  /** Plush/felt fur halo fluffiness scale [0, 2] (default 1). */
  fluff?: number;
  /** Rim light, velvet bloom, and satin sheen intensity [0, 2] (default 1). */
  sheen?: number;
  /** 3D wrap shadow depth and contrast [0, 2] (default 1). */
  shading?: number;
  /** Optional body silhouette graphic outline width in viewBox px [0, 6] (default 0). */
  outlineWidth?: number;
  /** Optional outline hex color (#RRGGBB; defaults to darkened body ink when outlineWidth > 0). */
  outlineColor?: string;
}

/** Pure-JSON declarative body gradient & parametric surface material tuning stored on Skin. */
export interface SkinSurfaceStyle {
  gradient?: SurfaceGradient;
  params?: SurfaceParams;
}

export interface ResolvedSurfaceParams {
  detail: number;
  fluff: number;
  sheen: number;
  shading: number;
  outlineWidth: number;
  outlineColor?: string;
}

export const DEFAULT_SURFACE_PARAMS: Readonly<Omit<ResolvedSurfaceParams, "outlineColor">> = {
  detail: 1,
  fluff: 1,
  sheen: 1,
  shading: 1,
  outlineWidth: 0,
};

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);

function normalizeHexStrict(v: unknown, label: string): string {
  if (typeof v !== "string" || !HEX6_RE.test(v)) {
    throw new Error(`Invalid hex color for ${label}`);
  }
  return v.toLowerCase();
}

function normalizeHexLenient(
  v: unknown,
  fallback: string,
): { hex: string; changed: boolean } {
  if (typeof v !== "string") return { hex: fallback, changed: true };
  const s = v.trim();
  if (HEX6_RE.test(s)) return { hex: s.toLowerCase(), changed: s !== v };
  const m = HEX3_RE.exec(s);
  if (m) {
    return {
      hex: `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`.toLowerCase(),
      changed: true,
    };
  }
  return { hex: fallback, changed: true };
}

export function resolveSurfaceParams(
  params?: SurfaceParams,
): ResolvedSurfaceParams {
  return {
    detail: clamp(params?.detail ?? DEFAULT_SURFACE_PARAMS.detail, 0, 2),
    fluff: clamp(params?.fluff ?? DEFAULT_SURFACE_PARAMS.fluff, 0, 2),
    sheen: clamp(params?.sheen ?? DEFAULT_SURFACE_PARAMS.sheen, 0, 2),
    shading: clamp(params?.shading ?? DEFAULT_SURFACE_PARAMS.shading, 0, 2),
    outlineWidth: clamp(
      params?.outlineWidth ?? DEFAULT_SURFACE_PARAMS.outlineWidth,
      0,
      6,
    ),
    ...(params?.outlineColor ? { outlineColor: params.outlineColor } : {}),
  };
}

/** Sample a SurfaceGradient at normalized body coordinates (nx, ny) in roughly [-1, 1] -> #rrggbb. */
export function sampleSurfaceGradientColor(
  gradient: SurfaceGradient,
  nx: number,
  ny: number,
): string {
  const stops = gradient.stops;
  if (!stops.length) return "#181a17";
  if (stops.length === 1) return stops[0]!.color;
  let t: number;
  if (gradient.kind === "radial") {
    const cx = gradient.center?.x ?? 0;
    const cy = gradient.center?.y ?? -0.1;
    const r = Math.max(0.15, gradient.radius ?? 1.05);
    t = clamp(Math.hypot(nx - cx, ny - cy) / r, 0, 1);
  } else {
    const rad = ((gradient.angle ?? 90) * Math.PI) / 180;
    t = clamp((nx * Math.cos(rad) + ny * Math.sin(rad)) * 0.5 + 0.5, 0, 1);
  }
  let a = stops[0]!;
  let b = stops[stops.length - 1]!;
  for (let i = 0; i < stops.length - 1; i++) {
    const s0 = stops[i]!;
    const s1 = stops[i + 1]!;
    if (t <= s1.offset || i === stops.length - 2) {
      a = s0;
      b = s1;
      break;
    }
  }
  const u = clamp((t - a.offset) / Math.max(1e-4, b.offset - a.offset), 0, 1);
  const parse = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
  };
  const ca = parse(a.color);
  const cb = parse(b.color);
  const hex = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0");
  return `#${hex(ca[0] + (cb[0] - ca[0]) * u)}${hex(ca[1] + (cb[1] - ca[1]) * u)}${hex(ca[2] + (cb[2] - ca[2]) * u)}`;
}

/** Strictly validate a declarative SkinSurfaceStyle (throws on malformed fields or out-of-range numbers). */
export function validateSkinSurfaceStyle(value: unknown): SkinSurfaceStyle {
  if (!isRecord(value)) throw new Error("Skin surface style must be an object");
  const allowedTop = ["gradient", "params"];
  for (const k of Object.keys(value)) {
    if (!allowedTop.includes(k)) throw new Error(`Unknown surface field: ${k}`);
  }
  const out: SkinSurfaceStyle = {};

  if (value.gradient !== undefined) {
    const g = value.gradient;
    if (!isRecord(g)) throw new Error("Surface gradient must be an object");
    const allowedG = ["kind", "angle", "center", "radius", "stops"];
    for (const k of Object.keys(g)) {
      if (!allowedG.includes(k)) {
        throw new Error(`Unknown surface gradient field: ${k}`);
      }
    }
    if (g.kind !== "linear" && g.kind !== "radial") {
      throw new Error("Surface gradient kind must be 'linear' or 'radial'");
    }
    if (!Array.isArray(g.stops) || g.stops.length < 2 || g.stops.length > 4) {
      throw new Error("Surface gradient must have 2 to 4 stops");
    }
    const stops: SurfaceGradientStop[] = g.stops.map((st, idx) => {
      if (!isRecord(st)) throw new Error(`Invalid gradient stop at ${idx}`);
      for (const k of Object.keys(st)) {
        if (k !== "offset" && k !== "color") {
          throw new Error(`Unknown gradient stop field: ${k}`);
        }
      }
      if (
        typeof st.offset !== "number" ||
        !Number.isFinite(st.offset) ||
        st.offset < 0 ||
        st.offset > 1
      ) {
        throw new Error(`Invalid gradient stop offset at ${idx}`);
      }
      return {
        offset: st.offset,
        color: normalizeHexStrict(st.color, `gradient.stops[${idx}].color`),
      };
    });
    stops.sort((a, b) => a.offset - b.offset);

    const grad: SurfaceGradient = { kind: g.kind, stops };
    if (g.angle !== undefined) {
      if (
        typeof g.angle !== "number" ||
        !Number.isFinite(g.angle) ||
        g.angle < -360 ||
        g.angle > 360
      ) {
        throw new Error("Surface gradient angle must be in [-360, 360]");
      }
      grad.angle = g.angle;
    }
    if (g.center !== undefined) {
      if (
        !isRecord(g.center) ||
        typeof g.center.x !== "number" ||
        typeof g.center.y !== "number" ||
        !Number.isFinite(g.center.x) ||
        !Number.isFinite(g.center.y) ||
        g.center.x < -0.7 ||
        g.center.x > 0.7 ||
        g.center.y < -0.7 ||
        g.center.y > 0.7
      ) {
        throw new Error("Surface gradient center must have x,y in [-0.7, 0.7]");
      }
      grad.center = { x: g.center.x, y: g.center.y };
    }
    if (g.radius !== undefined) {
      if (
        typeof g.radius !== "number" ||
        !Number.isFinite(g.radius) ||
        g.radius < 0.35 ||
        g.radius > 2
      ) {
        throw new Error("Surface gradient radius must be in [0.35, 2]");
      }
      grad.radius = g.radius;
    }
    out.gradient = grad;
  }

  if (value.params !== undefined) {
    const p = value.params;
    if (!isRecord(p)) throw new Error("Surface params must be an object");
    const allowedP = [
      "detail",
      "fluff",
      "sheen",
      "shading",
      "outlineWidth",
      "outlineColor",
    ];
    for (const k of Object.keys(p)) {
      if (!allowedP.includes(k)) {
        throw new Error(`Unknown surface param: ${k}`);
      }
    }
    const params: SurfaceParams = {};
    const numKeys: Array<["detail" | "fluff" | "sheen" | "shading" | "outlineWidth", number, number]> = [
      ["detail", 0, 2],
      ["fluff", 0, 2],
      ["sheen", 0, 2],
      ["shading", 0, 2],
      ["outlineWidth", 0, 6],
    ];
    for (const [key, min, max] of numKeys) {
      const val = p[key];
      if (val === undefined) continue;
      if (typeof val !== "number" || !Number.isFinite(val) || val < min || val > max) {
        throw new Error(`Surface param ${key} must be in [${min}, ${max}]`);
      }
      params[key] = val;
    }
    if (p.outlineColor !== undefined) {
      params.outlineColor = normalizeHexStrict(
        p.outlineColor,
        "surface.params.outlineColor",
      );
    }
    if (Object.keys(params).length > 0) out.params = params;
  }

  return out;
}

/** Lenient AI-friendly sanitizer for SkinSurfaceStyle (clamps ranges, normalizes hexes, repairs minor issues). */
export function sanitizeSkinSurfaceStyle(
  raw: unknown,
  fallbackColor = "#181a17",
): { surface: SkinSurfaceStyle | undefined; warnings: string[] } {
  const warnings: string[] = [];
  if (!isRecord(raw)) {
    if (raw !== undefined && raw !== null) {
      warnings.push("Ignored non-object skin.surface");
    }
    return { surface: undefined, warnings };
  }
  const out: SkinSurfaceStyle = {};

  if (raw.gradient !== undefined && raw.gradient !== null) {
    if (!isRecord(raw.gradient)) {
      warnings.push("Ignored non-object skin.surface.gradient");
    } else {
      const g = raw.gradient;
      const kind: SurfaceGradientKind = g.kind === "radial" ? "radial" : "linear";
      if (g.kind !== "linear" && g.kind !== "radial") {
        warnings.push(`Normalized surface.gradient.kind to '${kind}'`);
      }
      const rawStops = Array.isArray(g.stops) ? g.stops : [];
      const stops: SurfaceGradientStop[] = [];
      for (let i = 0; i < rawStops.length && stops.length < 4; i++) {
        const st = rawStops[i];
        if (!isRecord(st)) continue;
        const off =
          typeof st.offset === "number" && Number.isFinite(st.offset)
            ? clamp(st.offset, 0, 1)
            : rawStops.length > 1
              ? i / (rawStops.length - 1)
              : 0;
        const norm = normalizeHexLenient(st.color, fallbackColor);
        if (norm.changed) {
          warnings.push(`Normalized surface.gradient.stops[${i}].color`);
        }
        stops.push({ offset: off, color: norm.hex });
      }
      if (stops.length >= 2) {
        stops.sort((a, b) => a.offset - b.offset);
        const grad: SurfaceGradient = { kind, stops };
        if (typeof g.angle === "number" && Number.isFinite(g.angle)) {
          grad.angle = clamp(g.angle, -360, 360);
        }
        if (
          isRecord(g.center) &&
          typeof g.center.x === "number" &&
          typeof g.center.y === "number" &&
          Number.isFinite(g.center.x) &&
          Number.isFinite(g.center.y)
        ) {
          grad.center = {
            x: clamp(g.center.x, -0.7, 0.7),
            y: clamp(g.center.y, -0.7, 0.7),
          };
        }
        if (typeof g.radius === "number" && Number.isFinite(g.radius)) {
          grad.radius = clamp(g.radius, 0.35, 2);
        }
        out.gradient = grad;
      } else {
        warnings.push("Dropped skin.surface.gradient with fewer than 2 valid stops");
      }
    }
  }

  if (raw.params !== undefined && raw.params !== null) {
    if (!isRecord(raw.params)) {
      warnings.push("Ignored non-object skin.surface.params");
    } else {
      const p = raw.params;
      const params: SurfaceParams = {};
      const clampField = (
        key: "detail" | "fluff" | "sheen" | "shading" | "outlineWidth",
        min: number,
        max: number,
      ) => {
        const val = p[key];
        if (typeof val !== "number" || !Number.isFinite(val)) return;
        const c = clamp(val, min, max);
        if (c !== val) warnings.push(`Clamped skin.surface.params.${key} to ${c}`);
        params[key] = c;
      };
      clampField("detail", 0, 2);
      clampField("fluff", 0, 2);
      clampField("sheen", 0, 2);
      clampField("shading", 0, 2);
      clampField("outlineWidth", 0, 6);
      if (p.outlineColor !== undefined && p.outlineColor !== null) {
        const norm = normalizeHexLenient(p.outlineColor, "#181a17");
        if (norm.changed) warnings.push("Normalized skin.surface.params.outlineColor");
        params.outlineColor = norm.hex;
      }
      if (Object.keys(params).length > 0) out.params = params;
    }
  }

  if (!out.gradient && !out.params) return { surface: undefined, warnings };
  return { surface: validateSkinSurfaceStyle(out), warnings };
}
