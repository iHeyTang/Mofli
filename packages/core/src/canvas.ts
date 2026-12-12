import type { ClickHit, Frame, Point, Shape } from "./index.js";
import type { SvgResource } from "./resources.js";
import { resolveSurfaceParams, sampleSurfaceGradientColor } from "./surface-style.js";

/**
 * Minimal Canvas2D-compatible drawing context interface.
 * Intentionally DOM-free so it accepts CanvasRenderingContext2D,
 * OffscreenCanvasRenderingContext2D (Web Workers), or headless/mini-game polyfills.
 */
export interface Canvas2DLike {
  canvas?: { width: number; height: number };
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  globalAlpha: number;
  globalCompositeOperation: GlobalCompositeOperation;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  miterLimit: number;
  lineDashOffset?: number;
  setLineDash?(segments: number[]): void;
  save(): void;
  restore(): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): void;
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void;
  ellipse(
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
    counterclockwise?: boolean,
  ): void;
  rect(x: number, y: number, w: number, h: number): void;
  fill(pathOrRule?: Path2D | CanvasFillRule, fillRule?: CanvasFillRule): void;
  stroke(path?: Path2D): void;
  clip(pathOrRule?: Path2D | CanvasFillRule, fillRule?: CanvasFillRule): void;
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): CanvasGradient;
  createRadialGradient(
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
  ): CanvasGradient;
  createPattern?(image: CanvasImageSource, repetition: string | null): CanvasPattern | null;
  drawImage?(
    image: CanvasImageSource,
    dx: number,
    dy: number,
    dw?: number,
    dh?: number,
  ): void;
}

/** OffscreenCanvas or HTMLCanvasElement (or custom runtime canvas) structural type. */
export interface CanvasSurfaceLike {
  width: number;
  height: number;
  getContext(contextId: "2d"): Canvas2DLike | null;
  convertToBlob?(options?: { type?: string; quality?: number }): Promise<Blob>;
  toBlob?(callback: (blob: Blob | null) => void, type?: string, quality?: number): void;
}

export type CanvasSurfaceFactory = (width: number, height: number) => CanvasSurfaceLike | null;

export interface CanvasRenderOptions {
  /** Target rectangle in canvas pixel coordinates. Defaults to the entire canvas. */
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  /** How to fit frame.viewBox into the target rectangle (default "contain"). */
  fit?: "contain" | "cover" | "stretch";
  /** Device pixel ratio multiplier when width/height are omitted or logical. Default 1. */
  dpr?: number;
  /** Clear target rectangle before drawing (default true for createCanvasRenderer, false for renderFrameToCanvas). */
  clear?: boolean;
  /** Optional solid background fill inside the target rectangle. */
  background?: string;
  /** Render lightweight Canvas2D 3D shading pass when frame.surface is present (default true). */
  surfaceShading?: boolean;
  /** Custom offscreen canvas allocator for SVG mask/pattern compositing in non-browser runtimes. */
  createSurface?: CanvasSurfaceFactory;
  /** Internal reusable scratch pool (managed automatically by createCanvasRenderer). */
  pool?: CanvasScratchPool;
}

export interface CanvasScratchPool {
  layer: CanvasSurfaceLike | null;
  mask: CanvasSurfaceLike | null;
  pattern: CanvasSurfaceLike | null;
}

export interface CanvasRenderer {
  readonly surface: CanvasSurfaceLike;
  readonly ctx: Canvas2DLike;
  render(frame: Frame, overrides?: Partial<CanvasRenderOptions>): void;
  resize(width: number, height: number, dpr?: number): void;
  clear(): void;
  toBlob(type?: string, quality?: number): Promise<Blob>;
  destroy(): void;
}

export interface SpriteSheetOptions {
  /** Pixel width of each frame cell (default 256). */
  cellWidth?: number;
  /** Pixel height of each frame cell (default cellWidth). */
  cellHeight?: number;
  /** Columns in the grid (default min(frames.length, 8)). */
  columns?: number;
  /** Playback frame rate metadata recorded in atlas JSON (default 24). */
  fps?: number;
  /** Optional clip/sprite prefix for atlas frame names (default "mofli"). */
  name?: string;
  /** Optional per-frame duration overrides in milliseconds. */
  durationsMs?: readonly number[];
  /** Optional background color (default transparent). */
  background?: string;
  /** Enable lightweight Canvas2D surface shading (default true). */
  surfaceShading?: boolean;
  /** Custom canvas allocator (defaults to OffscreenCanvas when available). */
  createSurface?: CanvasSurfaceFactory;
}

export interface SpriteSheetAtlasMount {
  x: number;
  y: number;
  scale: number;
  visibility: number;
}

export interface SpriteSheetAtlasFrame {
  name: string;
  index: number;
  frame: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
  durationMs: number;
  viewBox: { x: number; y: number; width: number; height: number };
  mounts?: Record<string, SpriteSheetAtlasMount>;
}

/** Standard engine-neutral sprite-sheet atlas metadata (Phaser / Pixi / Unity / Godot friendly). */
export interface SpriteSheetAtlas {
  version: 1;
  meta: {
    app: "mofli";
    size: { w: number; h: number };
    cellSize: { w: number; h: number };
    columns: number;
    rows: number;
    frameCount: number;
    fps: number;
  };
  frames: SpriteSheetAtlasFrame[];
}

export interface SpriteSheetResult {
  surface: CanvasSurfaceLike;
  width: number;
  height: number;
  columns: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  frameCount: number;
  cells: Array<{ index: number; x: number; y: number; width: number; height: number }>;
  atlas: SpriteSheetAtlas;
}

const HEX6_RE = /^#[0-9a-fA-F]{6}$/;
const HEX3_RE = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/;
const NUM_RE = /[+-]?(?:\d*\.\d+|\d+\.?)(?:[eE][+-]?\d+)?/g;

type PathCmd =
  | ["M", number, number]
  | ["L", number, number]
  | ["C", number, number, number, number, number, number]
  | ["Q", number, number, number, number]
  | ["Z"];

const MAX_CACHE = 512;
const parsedPathCache = new Map<string, PathCmd[]>();
const nativePathCache = new Map<string, Path2D>();

function cacheSet<K, V>(map: Map<K, V>, k: K, v: V) {
  if (map.size >= MAX_CACHE) {
    const first = map.keys().next().value;
    if (first !== undefined) map.delete(first);
  }
  map.set(k, v);
}

/** Convert an SVG elliptical arc segment into equivalent cubic Bezier segments. */
function arcToCubics(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  angleDeg: number,
  largeArc: number,
  sweep: number,
  x2: number,
  y2: number,
  out: PathCmd[],
) {
  if (Math.hypot(x2 - x1, y2 - y1) < 1e-6) return;
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx < 1e-6 || ry < 1e-6) {
    out.push(["L", x2, y2]);
    return;
  }
  const phi = (angleDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const dx2 = (x1 - x2) * 0.5;
  const dy2 = (y1 - y2) * 0.5;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const lambda = x1p2 / rx2 + y1p2 / ry2;
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }
  const rxSq = rx * rx;
  const rySq = ry * ry;
  const num = Math.max(0, rxSq * rySq - rxSq * y1p2 - rySq * x1p2);
  const den = Math.max(1e-12, rxSq * y1p2 + rySq * x1p2);
  const coef = (largeArc === sweep ? -1 : 1) * Math.sqrt(num / den);
  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;
  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) * 0.5;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) * 0.5;

  const vecAngle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = ux * vx + uy * vy;
    const len = Math.max(1e-12, Math.hypot(ux, uy) * Math.hypot(vx, vy));
    const ang = Math.acos(Math.max(-1, Math.min(1, dot / len)));
    return ux * vy - uy * vx < 0 ? -ang : ang;
  };
  const theta1 = vecAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = vecAngle(
    (x1p - cxp) / rx,
    (y1p - cyp) / ry,
    (-x1p - cxp) / rx,
    (-y1p - cyp) / ry,
  );
  if (!sweep && dTheta > 0) dTheta -= Math.PI * 2;
  else if (sweep && dTheta < 0) dTheta += Math.PI * 2;

  const segs = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI * 0.5)));
  const delta = dTheta / segs;
  const alpha = (4 / 3) * Math.tan(delta / 4);
  for (let i = 0; i < segs; i++) {
    const a1 = theta1 + i * delta;
    const a2 = a1 + delta;
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const c2 = Math.cos(a2);
    const s2 = Math.sin(a2);
    const pt = (x: number, y: number): [number, number] => [
      cosPhi * x * rx - sinPhi * y * ry + cx,
      sinPhi * x * rx + cosPhi * y * ry + cy,
    ];
    const [p1x, p1y] = pt(c1 - alpha * s1, s1 + alpha * c1);
    const [p2x, p2y] = pt(c2 + alpha * s2, s2 - alpha * c2);
    const [ex, ey] = pt(c2, s2);
    out.push(["C", p1x, p1y, p2x, p2y, ex, ey]);
  }
}

/** Pure-JS SVG path compiler (supports M/L/H/V/C/S/Q/T/A/Z, relative & absolute). */
export function parseSvgPathCommands(d: string): PathCmd[] {
  const cached = parsedPathCache.get(d);
  if (cached) return cached;
  const out: PathCmd[] = [];
  const tokens = d.match(/[A-Za-z][^A-Za-z]*/g);
  if (!tokens) return out;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let prevCpx = 0;
  let prevCpy = 0;
  let prevCmd = "";

  for (const tok of tokens) {
    const cmd = tok[0]!;
    const upper = cmd.toUpperCase();
    const rel = cmd !== upper;
    const nums = tok.slice(1).match(NUM_RE)?.map(Number) ?? [];
    if (upper === "M") {
      for (let i = 0; i + 1 < nums.length; i += 2) {
        const nx = rel ? cx + nums[i]! : nums[i]!;
        const ny = rel ? cy + nums[i + 1]! : nums[i + 1]!;
        if (i === 0) {
          out.push(["M", nx, ny]);
          sx = nx;
          sy = ny;
        } else {
          out.push(["L", nx, ny]);
        }
        cx = nx;
        cy = ny;
      }
    } else if (upper === "L") {
      for (let i = 0; i + 1 < nums.length; i += 2) {
        cx = rel ? cx + nums[i]! : nums[i]!;
        cy = rel ? cy + nums[i + 1]! : nums[i + 1]!;
        out.push(["L", cx, cy]);
      }
    } else if (upper === "H") {
      for (const v of nums) {
        cx = rel ? cx + v : v;
        out.push(["L", cx, cy]);
      }
    } else if (upper === "V") {
      for (const v of nums) {
        cy = rel ? cy + v : v;
        out.push(["L", cx, cy]);
      }
    } else if (upper === "C") {
      for (let i = 0; i + 5 < nums.length; i += 6) {
        const x1 = rel ? cx + nums[i]! : nums[i]!;
        const y1 = rel ? cy + nums[i + 1]! : nums[i + 1]!;
        const x2 = rel ? cx + nums[i + 2]! : nums[i + 2]!;
        const y2 = rel ? cy + nums[i + 3]! : nums[i + 3]!;
        const x = rel ? cx + nums[i + 4]! : nums[i + 4]!;
        const y = rel ? cy + nums[i + 5]! : nums[i + 5]!;
        out.push(["C", x1, y1, x2, y2, x, y]);
        prevCpx = x2;
        prevCpy = y2;
        cx = x;
        cy = y;
      }
    } else if (upper === "S") {
      for (let i = 0; i + 3 < nums.length; i += 4) {
        const x1 = prevCmd === "C" || prevCmd === "S" ? 2 * cx - prevCpx : cx;
        const y1 = prevCmd === "C" || prevCmd === "S" ? 2 * cy - prevCpy : cy;
        const x2 = rel ? cx + nums[i]! : nums[i]!;
        const y2 = rel ? cy + nums[i + 1]! : nums[i + 1]!;
        const x = rel ? cx + nums[i + 2]! : nums[i + 2]!;
        const y = rel ? cy + nums[i + 3]! : nums[i + 3]!;
        out.push(["C", x1, y1, x2, y2, x, y]);
        prevCpx = x2;
        prevCpy = y2;
        cx = x;
        cy = y;
        prevCmd = "S";
      }
    } else if (upper === "Q") {
      for (let i = 0; i + 3 < nums.length; i += 4) {
        const x1 = rel ? cx + nums[i]! : nums[i]!;
        const y1 = rel ? cy + nums[i + 1]! : nums[i + 1]!;
        const x = rel ? cx + nums[i + 2]! : nums[i + 2]!;
        const y = rel ? cy + nums[i + 3]! : nums[i + 3]!;
        out.push(["Q", x1, y1, x, y]);
        prevCpx = x1;
        prevCpy = y1;
        cx = x;
        cy = y;
      }
    } else if (upper === "T") {
      for (let i = 0; i + 1 < nums.length; i += 2) {
        const x1 = prevCmd === "Q" || prevCmd === "T" ? 2 * cx - prevCpx : cx;
        const y1 = prevCmd === "Q" || prevCmd === "T" ? 2 * cy - prevCpy : cy;
        const x = rel ? cx + nums[i]! : nums[i]!;
        const y = rel ? cy + nums[i + 1]! : nums[i + 1]!;
        out.push(["Q", x1, y1, x, y]);
        prevCpx = x1;
        prevCpy = y1;
        cx = x;
        cy = y;
        prevCmd = "T";
      }
    } else if (upper === "A") {
      for (let i = 0; i + 6 < nums.length; i += 7) {
        const x2 = rel ? cx + nums[i + 5]! : nums[i + 5]!;
        const y2 = rel ? cy + nums[i + 6]! : nums[i + 6]!;
        arcToCubics(
          cx,
          cy,
          nums[i]!,
          nums[i + 1]!,
          nums[i + 2]!,
          nums[i + 3]!,
          nums[i + 4]!,
          x2,
          y2,
          out,
        );
        cx = x2;
        cy = y2;
      }
    } else if (upper === "Z") {
      out.push(["Z"]);
      cx = sx;
      cy = sy;
    }
    prevCmd = upper;
  }
  cacheSet(parsedPathCache, d, out);
  return out;
}

function parseHexToRgb(color: string): [number, number, number] | null {
  const s = color.trim();
  if (HEX6_RE.test(s)) {
    const n = parseInt(s.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = HEX3_RE.exec(s);
  if (m) {
    return [
      parseInt(m[1]! + m[1]!, 16),
      parseInt(m[2]! + m[2]!, 16),
      parseInt(m[3]! + m[3]!, 16),
    ];
  }
  return null;
}

function colorWithOpacity(color: string, opacity?: number): string {
  if (opacity === undefined || opacity >= 0.999) return color;
  const a = Math.max(0, Math.min(1, opacity));
  const rgb = parseHexToRgb(color);
  if (rgb) return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
  return color;
}

function colorLuminance(color: string): number {
  const rgb = parseHexToRgb(color);
  if (!rgb) {
    const lower = color.trim().toLowerCase();
    if (lower === "black" || lower === "none" || lower === "transparent") return 0;
    return 1;
  }
  return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
}

function defaultCreateSurface(width: number, height: number): CanvasSurfaceLike | null {
  if (typeof OffscreenCanvas === "function") {
    return new OffscreenCanvas(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
  }
  return null;
}

function ensureScratch(
  slot: CanvasSurfaceLike | null,
  width: number,
  height: number,
  factory: CanvasSurfaceFactory,
): CanvasSurfaceLike | null {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (slot) {
    if (slot.width !== w) slot.width = w;
    if (slot.height !== h) slot.height = h;
    return slot;
  }
  return factory(w, h);
}

function traceShape(ctx: Canvas2DLike, shape: Shape): Path2D | null {
  if (shape.kind === "path") {
    const d = String(shape.attrs.d ?? "");
    if (!d) return null;
    if (typeof Path2D === "function") {
      let p = nativePathCache.get(d);
      if (!p) {
        p = new Path2D(d);
        cacheSet(nativePathCache, d, p);
      }
      return p;
    }
    const cmds = parseSvgPathCommands(d);
    ctx.beginPath();
    for (const c of cmds) {
      if (c[0] === "M") ctx.moveTo(c[1], c[2]);
      else if (c[0] === "L") ctx.lineTo(c[1], c[2]);
      else if (c[0] === "C") ctx.bezierCurveTo(c[1], c[2], c[3], c[4], c[5], c[6]);
      else if (c[0] === "Q") ctx.quadraticCurveTo(c[1], c[2], c[3], c[4]);
      else ctx.closePath();
    }
    return null;
  }
  if (shape.kind === "ellipse") {
    const cx = Number(shape.attrs.cx ?? 0);
    const cy = Number(shape.attrs.cy ?? 0);
    const rx = Math.abs(Number(shape.attrs.rx ?? 0));
    const ry = Math.abs(Number(shape.attrs.ry ?? 0));
    if (rx <= 0 || ry <= 0) return null;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    return null;
  }
  if (shape.kind === "rect") {
    const x = Number(shape.attrs.x ?? 0);
    const y = Number(shape.attrs.y ?? 0);
    const w = Number(shape.attrs.width ?? 0);
    const h = Number(shape.attrs.height ?? 0);
    if (w <= 0 || h <= 0) return null;
    const rx = Math.min(w * 0.5, Math.abs(Number(shape.attrs.rx ?? shape.attrs.ry ?? 0)));
    const ry = Math.min(h * 0.5, Math.abs(Number(shape.attrs.ry ?? shape.attrs.rx ?? 0)));
    ctx.beginPath();
    if (rx > 0.01 || ry > 0.01) {
      const k = 0.55228475;
      ctx.moveTo(x + rx, y);
      ctx.lineTo(x + w - rx, y);
      ctx.bezierCurveTo(x + w - rx * (1 - k), y, x + w, y + ry * (1 - k), x + w, y + ry);
      ctx.lineTo(x + w, y + h - ry);
      ctx.bezierCurveTo(x + w, y + h - ry * (1 - k), x + w - rx * (1 - k), y + h, x + w - rx, y + h);
      ctx.lineTo(x + rx, y + h);
      ctx.bezierCurveTo(x + rx * (1 - k), y + h, x, y + h - ry * (1 - k), x, y + h - ry);
      ctx.lineTo(x, y + ry);
      ctx.bezierCurveTo(x, y + ry * (1 - k), x + rx * (1 - k), y, x + rx, y);
      ctx.closePath();
    } else {
      ctx.rect(x, y, w, h);
    }
    return null;
  }
  if (shape.kind === "line") {
    ctx.beginPath();
    ctx.moveTo(Number(shape.attrs.x1 ?? 0), Number(shape.attrs.y1 ?? 0));
    ctx.lineTo(Number(shape.attrs.x2 ?? 0), Number(shape.attrs.y2 ?? 0));
    return null;
  }
  return null;
}

function resolvePaintResource(
  ctx: Canvas2DLike,
  id: string | undefined,
  resources: Map<string, SvgResource>,
  factory: CanvasSurfaceFactory,
  pool: CanvasScratchPool,
): CanvasGradient | CanvasPattern | null {
  if (!id) return null;
  const res = resources.get(id);
  if (!res) return null;
  if (res.kind === "linearGradient") {
    const grad = ctx.createLinearGradient(res.x1, res.y1, res.x2, res.y2);
    for (const st of res.stops) {
      grad.addColorStop(
        Math.max(0, Math.min(1, st.offset)),
        colorWithOpacity(st.color, st.opacity),
      );
    }
    return grad;
  }
  if (res.kind === "radialGradient") {
    const grad = ctx.createRadialGradient(res.fx, res.fy, 0, res.cx, res.cy, res.r);
    for (const st of res.stops) {
      grad.addColorStop(
        Math.max(0, Math.min(1, st.offset)),
        colorWithOpacity(st.color, st.opacity),
      );
    }
    return grad;
  }
  if (res.kind === "pattern" && ctx.createPattern) {
    const pw = Math.max(2, Math.ceil(res.width));
    const ph = Math.max(2, Math.ceil(res.height));
    const tile = ensureScratch(pool.pattern, pw, ph, factory);
    pool.pattern = tile;
    const tCtx = tile?.getContext("2d");
    if (tile && tCtx) {
      tCtx.setTransform(1, 0, 0, 1, 0, 0);
      tCtx.clearRect(0, 0, pw, ph);
      for (const sh of res.shapes) {
        drawSingleShape(tCtx, sh, resources, factory, pool);
      }
      return ctx.createPattern(tile as unknown as CanvasImageSource, "repeat");
    }
  }
  return null;
}

function drawSingleShape(
  ctx: Canvas2DLike,
  shape: Shape,
  resources: Map<string, SvgResource>,
  factory: CanvasSurfaceFactory,
  pool: CanvasScratchPool,
) {
  const opacity = shape.attrs.opacity !== undefined ? Number(shape.attrs.opacity) : 1;
  if (!Number.isFinite(opacity) || opacity <= 0.001) return;

  ctx.save();
  ctx.globalAlpha *= Math.max(0, Math.min(1, opacity));

  if (shape.clipPath) {
    const res = resources.get(shape.clipPath);
    if (res && res.kind === "clipPath" && res.shapes.length > 0) {
      const clipShape = res.shapes[0]!;
      if (clipShape.transform) {
        ctx.save();
        const [a, b, c, d, e, f] = clipShape.transform;
        ctx.transform(a, b, c, d, e, f);
        const cp = traceShape(ctx, clipShape);
        ctx.restore();
        if (cp) {
          ctx.save();
          ctx.transform(a, b, c, d, e, f);
          ctx.clip(cp);
          // Invert transform back for shape space cleanly via parent transform
          const det = a * d - b * c;
          if (Math.abs(det) > 1e-10) {
            ctx.transform(
              d / det,
              -b / det,
              -c / det,
              a / det,
              (c * f - d * e) / det,
              (b * e - a * f) / det,
            );
          }
          // Pop outer save after drawing below
          drawShapeBody(ctx, shape, resources, factory, pool);
          ctx.restore();
          ctx.restore();
          return;
        }
      } else {
        const cp = traceShape(ctx, clipShape);
        if (cp) ctx.clip(cp);
        else ctx.clip();
      }
    }
  }

  drawShapeBody(ctx, shape, resources, factory, pool);
  ctx.restore();
}

function drawShapeBody(
  ctx: Canvas2DLike,
  shape: Shape,
  resources: Map<string, SvgResource>,
  factory: CanvasSurfaceFactory,
  pool: CanvasScratchPool,
) {
  if (shape.transform) {
    const [a, b, c, d, e, f] = shape.transform;
    ctx.transform(a, b, c, d, e, f);
  }

  const fillPaint = resolvePaintResource(ctx, shape.paint?.fill, resources, factory, pool);
  const strokePaint = resolvePaintResource(ctx, shape.paint?.stroke, resources, factory, pool);
  const rawFill = shape.attrs.fill !== undefined ? String(shape.attrs.fill) : undefined;
  const rawStroke = shape.attrs.stroke !== undefined ? String(shape.attrs.stroke) : undefined;

  const hasFill =
    Boolean(fillPaint) ||
    (rawFill !== "none" && (rawFill !== undefined || shape.kind !== "line"));
  const hasStroke = Boolean(strokePaint) || (rawStroke !== undefined && rawStroke !== "none");
  if (!hasFill && !hasStroke) return;

  const path = traceShape(ctx, shape);

  if (hasFill) {
    const fillOpacity =
      shape.attrs["fill-opacity"] !== undefined ? Number(shape.attrs["fill-opacity"]) : 1;
    const prevAlpha = ctx.globalAlpha;
    if (Number.isFinite(fillOpacity) && fillOpacity < 1) {
      ctx.globalAlpha = prevAlpha * Math.max(0, fillOpacity);
    }
    ctx.fillStyle = fillPaint ?? rawFill ?? "#000000";
    const rule = shape.attrs["fill-rule"] === "evenodd" ? "evenodd" : "nonzero";
    if (path) ctx.fill(path, rule);
    else ctx.fill(rule);
    ctx.globalAlpha = prevAlpha;
  }

  if (hasStroke) {
    const sw =
      shape.attrs["stroke-width"] !== undefined ? Number(shape.attrs["stroke-width"]) : 1;
    if (Number.isFinite(sw) && sw > 0) {
      const strokeOpacity =
        shape.attrs["stroke-opacity"] !== undefined ? Number(shape.attrs["stroke-opacity"]) : 1;
      const prevAlpha = ctx.globalAlpha;
      if (Number.isFinite(strokeOpacity) && strokeOpacity < 1) {
        ctx.globalAlpha = prevAlpha * Math.max(0, strokeOpacity);
      }
      ctx.strokeStyle = strokePaint ?? rawStroke ?? "#000000";
      ctx.lineWidth = sw;
      ctx.lineCap = (shape.attrs["stroke-linecap"] as CanvasLineCap) || "butt";
      ctx.lineJoin = (shape.attrs["stroke-linejoin"] as CanvasLineJoin) || "miter";
      if (shape.attrs["stroke-miterlimit"] !== undefined) {
        ctx.miterLimit = Number(shape.attrs["stroke-miterlimit"]);
      }
      if (typeof ctx.setLineDash === "function") {
        const rawDash = shape.attrs["stroke-dasharray"];
        if (rawDash !== undefined && rawDash !== "none") {
          const segs = String(rawDash)
            .split(/[\s,]+/)
            .map(Number)
            .filter((n) => Number.isFinite(n) && n >= 0);
          ctx.setLineDash(segs);
        } else {
          ctx.setLineDash([]);
        }
      }
      if (shape.attrs["stroke-dashoffset"] !== undefined) {
        const off = Number(shape.attrs["stroke-dashoffset"]);
        if (Number.isFinite(off)) ctx.lineDashOffset = off;
      } else if (ctx.lineDashOffset !== undefined) {
        ctx.lineDashOffset = 0;
      }
      if (path) ctx.stroke(path);
      else ctx.stroke();
      ctx.globalAlpha = prevAlpha;
    }
  }
}

/** Lightweight Canvas2D 3D shading pass matching SurfaceMaterial kind & params when WebGL2 is unavailable/bypassed. */
function drawCanvasSurfaceShading(
  ctx: Canvas2DLike,
  frame: Frame,
) {
  const s = frame.surface;
  if (!s || s.alpha <= 0.002) return;
  const sp = resolveSurfaceParams(s.params);
  const cx = s.center.x;
  const cy = s.center.y;
  const r = Math.max(s.radii.x, s.radii.y);
  if (r <= 1) return;

  ctx.save();
  ctx.globalAlpha *= s.alpha;

  // 1. Directional wrap shadow (skip heavy 3D shading on flat 2D "paper" print)
  if (s.kind !== "paper" && sp.shading > 0.02) {
    const shadowAlpha = Math.min(0.45, 0.22 * sp.shading);
    const shGrad = ctx.createRadialGradient(
      cx - r * 0.32,
      cy - r * 0.36,
      r * 0.12,
      cx,
      cy,
      r * 1.18,
    );
    shGrad.addColorStop(0, "rgba(0,0,0,0)");
    shGrad.addColorStop(0.62, `rgba(0,0,0,${(shadowAlpha * 0.32).toFixed(3)})`);
    shGrad.addColorStop(1, `rgba(0,0,0,${shadowAlpha.toFixed(3)})`);
    ctx.fillStyle = shGrad;
    ctx.fillRect(cx - r * 1.4, cy - r * 1.4, r * 2.8, r * 2.8);
  }

  // 2. Soft top-left key highlight & velvet/vinyl sheen
  if (sp.sheen > 0.02) {
    const baseSpec =
      s.kind === "vinyl"
        ? 0.24
        : s.kind === "velvet"
          ? 0.2
          : s.kind === "clay"
            ? 0.14
            : 0.16;
    const specAlpha = Math.min(0.42, baseSpec * sp.sheen);
    const hiGrad = ctx.createRadialGradient(
      cx - r * 0.34,
      cy - r * 0.42,
      r * 0.04,
      cx - r * 0.22,
      cy - r * 0.26,
      r * 0.85,
    );
    hiGrad.addColorStop(0, `rgba(255,255,255,${specAlpha.toFixed(3)})`);
    hiGrad.addColorStop(0.55, `rgba(255,255,255,${(specAlpha * 0.24).toFixed(3)})`);
    hiGrad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = hiGrad;
    ctx.fillRect(cx - r * 1.4, cy - r * 1.4, r * 2.8, r * 2.8);
  }

  ctx.restore();
}

function drawMaskedBatch(
  ctx: Canvas2DLike,
  shapes: readonly Shape[],
  maskId: string,
  resources: Map<string, SvgResource>,
  frame: Frame,
  includeSurfaceShading: boolean,
  scaleX: number,
  scaleY: number,
  offsetX: number,
  offsetY: number,
  destX: number,
  destY: number,
  destW: number,
  destH: number,
  factory: CanvasSurfaceFactory,
  pool: CanvasScratchPool,
) {
  const maskRes = resources.get(maskId);
  if (!maskRes || maskRes.kind !== "mask") {
    for (const sh of shapes) drawSingleShape(ctx, sh, resources, factory, pool);
    if (includeSurfaceShading) drawCanvasSurfaceShading(ctx, frame);
    return;
  }

  const rw = Math.max(1, Math.ceil(destW));
  const rh = Math.max(1, Math.ceil(destH));
  const layer = ensureScratch(pool.layer, rw, rh, factory);
  const maskSurf = ensureScratch(pool.mask, rw, rh, factory);
  pool.layer = layer;
  pool.mask = maskSurf;
  const layerCtx = layer?.getContext("2d");
  const maskCtx = maskSurf?.getContext("2d");

  if (!layer || !maskSurf || !layerCtx || !maskCtx || !ctx.drawImage || !layerCtx.drawImage) {
    // Graceful headless fallback (e.g. mock 2D context without OffscreenCanvas): clip by bright mask shapes
    ctx.save();
    for (const ms of maskRes.shapes) {
      const lum = colorLuminance(String(ms.attrs.fill ?? "#ffffff"));
      if (lum > 0.5) {
        if (ms.transform) {
          const [a, b, c, d, e, f] = ms.transform;
          ctx.transform(a, b, c, d, e, f);
        }
        const mp = traceShape(ctx, ms);
        if (mp) ctx.clip(mp);
        else ctx.clip();
        break;
      }
    }
    for (const sh of shapes) drawSingleShape(ctx, sh, resources, factory, pool);
    if (includeSurfaceShading) drawCanvasSurfaceShading(ctx, frame);
    ctx.restore();
    return;
  }

  // 1. Render masked shapes into scratch layer in local cell space
  layerCtx.save();
  layerCtx.setTransform(1, 0, 0, 1, 0, 0);
  layerCtx.clearRect(0, 0, rw, rh);
  layerCtx.globalCompositeOperation = "source-over";
  layerCtx.globalAlpha = 1;
  layerCtx.setTransform(scaleX, 0, 0, scaleY, offsetX - destX, offsetY - destY);
  for (const sh of shapes) {
    drawSingleShape(layerCtx, sh, resources, factory, pool);
  }
  if (includeSurfaceShading) {
    drawCanvasSurfaceShading(layerCtx, frame);
  }

  // 2. Render SVG luminance mask into scratch mask surface (white -> opaque, black -> destination-out hole!)
  maskCtx.save();
  maskCtx.setTransform(1, 0, 0, 1, 0, 0);
  maskCtx.clearRect(0, 0, rw, rh);
  maskCtx.setTransform(scaleX, 0, 0, scaleY, offsetX - destX, offsetY - destY);
  for (const ms of maskRes.shapes) {
    const mOpacity = ms.attrs.opacity !== undefined ? Number(ms.attrs.opacity) : 1;
    if (!Number.isFinite(mOpacity) || mOpacity <= 0.001) continue;
    const fillStr = String(ms.attrs.fill ?? "#ffffff");
    const lum = colorLuminance(fillStr);
    maskCtx.save();
    if (ms.transform) {
      const [a, b, c, d, e, f] = ms.transform;
      maskCtx.transform(a, b, c, d, e, f);
    }
    if (lum < 0.05) {
      maskCtx.globalCompositeOperation = "destination-out";
      maskCtx.globalAlpha = Math.max(0, Math.min(1, mOpacity));
      maskCtx.fillStyle = "#ffffff";
    } else {
      maskCtx.globalCompositeOperation = "source-over";
      maskCtx.globalAlpha = Math.max(0, Math.min(1, lum * mOpacity));
      maskCtx.fillStyle = "#ffffff";
    }
    const mp = traceShape(maskCtx, ms);
    if (mp) maskCtx.fill(mp);
    else maskCtx.fill();
    maskCtx.restore();
  }
  maskCtx.restore();

  // 3. Apply mask alpha to layer and blit into destination canvas
  layerCtx.setTransform(1, 0, 0, 1, 0, 0);
  layerCtx.globalCompositeOperation = "destination-in";
  layerCtx.globalAlpha = 1;
  layerCtx.drawImage(maskSurf as unknown as CanvasImageSource, 0, 0);
  layerCtx.restore();

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(layer as unknown as CanvasImageSource, destX, destY);
  ctx.restore();
}

/**
 * Pure, DOM-free Frame-to-Canvas2D renderer.
 * Draws any Mofli Frame (including gradients, masks, clipPaths, patterns, markings, custom eyes,
 * and optional lightweight 3D shading) into any Canvas2D or OffscreenCanvas2D context.
 */
export function renderFrameToCanvas(
  ctx: Canvas2DLike,
  frame: Frame,
  options: CanvasRenderOptions = {},
): void {
  const vb = frame.viewBox ?? frame.bounds;
  if (!vb || vb.width <= 0 || vb.height <= 0) return;

  const dpr = Math.max(0.25, options.dpr ?? 1);
  const destX = (options.x ?? 0) * dpr;
  const destY = (options.y ?? 0) * dpr;
  const destW =
    options.width !== undefined
      ? options.width * dpr
      : ctx.canvas?.width ?? vb.width * dpr;
  const destH =
    options.height !== undefined
      ? options.height * dpr
      : ctx.canvas?.height ?? vb.height * dpr;
  if (destW <= 0 || destH <= 0) return;

  const fit = options.fit ?? "contain";
  let scaleX = destW / vb.width;
  let scaleY = destH / vb.height;
  if (fit === "contain") {
    const s = Math.min(scaleX, scaleY);
    scaleX = s;
    scaleY = s;
  } else if (fit === "cover") {
    const s = Math.max(scaleX, scaleY);
    scaleX = s;
    scaleY = s;
  }
  const offsetX = destX + (destW - vb.width * scaleX) * 0.5 - vb.x * scaleX;
  const offsetY = destY + (destH - vb.height * scaleY) * 0.5 - vb.y * scaleY;

  const factory = options.createSurface ?? defaultCreateSurface;
  const pool: CanvasScratchPool = options.pool ?? {
    layer: null,
    mask: null,
    pattern: null,
  };
  const resources = new Map<string, SvgResource>();
  for (const res of frame.resources ?? []) resources.set(res.id, res);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (options.clear) {
    ctx.clearRect(destX, destY, destW, destH);
  }
  if (options.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(destX, destY, destW, destH);
  }

  // Clip cleanly to destination rect when drawing multiple pets onto a shared canvas
  ctx.beginPath();
  ctx.rect(destX, destY, destW, destH);
  ctx.clip();

  ctx.setTransform(scaleX, 0, 0, scaleY, offsetX, offsetY);

  const surfaceShading = options.surfaceShading !== false && Boolean(frame.surface);
  const surfaceMaskId = frame.surface?.decalMaskId ?? "face-mask";
  let surfaceShadingDrawn = false;

  const shapes = frame.shapes;
  for (let i = 0; i < shapes.length; ) {
    const sh = shapes[i]!;
    if (sh.mask) {
      const maskId = sh.mask;
      const batch: Shape[] = [sh];
      let j = i + 1;
      while (j < shapes.length && shapes[j]!.mask === maskId) {
        batch.push(shapes[j]!);
        j++;
      }
      const addShading =
        surfaceShading && !surfaceShadingDrawn && maskId === surfaceMaskId;
      if (addShading) surfaceShadingDrawn = true;
      drawMaskedBatch(
        ctx,
        batch,
        maskId,
        resources,
        frame,
        addShading,
        scaleX,
        scaleY,
        offsetX,
        offsetY,
        destX,
        destY,
        destW,
        destH,
        factory,
        pool,
      );
      i = j;
    } else {
      let drawSh = sh;
      // Match body-colored paws to the body gradient in pure Canvas2D mode (mirroring WebGL2 shader behavior)
      if (
        frame.surface?.gradient &&
        sh.id.startsWith("limb-") &&
        sh.id.endsWith("-paw") &&
        sh.transform &&
        String(sh.attrs.fill ?? "").toLowerCase() ===
          (frame.palette?.ink ?? "").toLowerCase()
      ) {
        const s = frame.surface;
        const nx = (sh.transform[4] - s.center.x) / Math.max(12, s.radii.x);
        const ny = (sh.transform[5] - s.center.y) / Math.max(12, s.radii.y);
        drawSh = {
          ...sh,
          attrs: { ...sh.attrs, fill: sampleSurfaceGradientColor(s.gradient!, nx, ny) },
        };
      }
      drawSingleShape(ctx, drawSh, resources, factory, pool);
      i++;
    }
  }

  ctx.restore();
}

/**
 * Create a stateful, DOM-free Canvas2D / OffscreenCanvas renderer with pooled scratch buffers.
 * Works identically on browser `<canvas>` elements and Web Worker `OffscreenCanvas`.
 */
export function createCanvasRenderer(
  surface: CanvasSurfaceLike,
  options: Omit<CanvasRenderOptions, "pool"> = {},
): CanvasRenderer {
  const ctx = surface.getContext("2d");
  if (!ctx) throw new Error("Failed to acquire 2D canvas rendering context");
  const pool: CanvasScratchPool = { layer: null, mask: null, pattern: null };
  let destroyed = false;

  return {
    surface,
    ctx,
    render(frame, overrides = {}) {
      if (destroyed) return;
      renderFrameToCanvas(ctx, frame, {
        clear: true,
        ...options,
        ...overrides,
        pool,
      });
    },
    resize(width, height, dpr = 1) {
      if (destroyed) return;
      surface.width = Math.max(1, Math.round(width * dpr));
      surface.height = Math.max(1, Math.round(height * dpr));
    },
    clear() {
      if (destroyed) return;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, surface.width, surface.height);
      ctx.restore();
    },
    toBlob(type = "image/png", quality?: number) {
      if (typeof surface.convertToBlob === "function") {
        return surface.convertToBlob({ type, quality });
      }
      if (typeof surface.toBlob === "function") {
        return new Promise<Blob>((resolve, reject) => {
          surface.toBlob!(
            (blob) => (blob ? resolve(blob) : reject(new Error("Canvas toBlob returned null"))),
            type,
            quality,
          );
        });
      }
      return Promise.reject(new Error("Canvas surface does not support blob export"));
    },
    destroy() {
      destroyed = true;
      pool.layer = null;
      pool.mask = null;
      pool.pattern = null;
    },
  };
}

/**
 * Render an array of sampled Mofli Frames into a single sprite-sheet canvas (ideal for
 * HTML5 game engines, animated sticker packs, or Worker-side offline rendering).
 */
export function renderSpriteSheet(
  frames: readonly Frame[],
  options: SpriteSheetOptions = {},
): SpriteSheetResult {
  if (!frames.length) throw new Error("renderSpriteSheet requires at least one frame");
  const cellWidth = Math.max(16, Math.round(options.cellWidth ?? 256));
  const cellHeight = Math.max(16, Math.round(options.cellHeight ?? cellWidth));
  const columns = Math.max(1, Math.min(frames.length, Math.round(options.columns ?? 8)));
  const rows = Math.ceil(frames.length / columns);
  const width = columns * cellWidth;
  const height = rows * cellHeight;
  const factory = options.createSurface ?? defaultCreateSurface;
  const surface = factory(width, height);
  if (!surface) {
    throw new Error(
      "No OffscreenCanvas available; pass options.createSurface to allocate a canvas in this runtime",
    );
  }
  const ctx = surface.getContext("2d");
  if (!ctx) throw new Error("Failed to acquire 2D context for sprite sheet");

  const pool: CanvasScratchPool = { layer: null, mask: null, pattern: null };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (options.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, width, height);
  }

  const fps = Math.max(1, Math.min(120, Math.round(options.fps ?? 24)));
  const defaultDurationMs = Math.round(1000 / fps);
  const clipName = (options.name ?? "mofli").trim() || "mofli";
  const cells: SpriteSheetResult["cells"] = [];
  const atlasFrames: SpriteSheetAtlasFrame[] = [];
  for (let i = 0; i < frames.length; i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const x = col * cellWidth;
    const y = row * cellHeight;
    const frame = frames[i]!;
    renderFrameToCanvas(ctx, frame, {
      x,
      y,
      width: cellWidth,
      height: cellHeight,
      clear: false,
      surfaceShading: options.surfaceShading ?? true,
      createSurface: factory,
      pool,
    });
    cells.push({ index: i, x, y, width: cellWidth, height: cellHeight });
    const vb = frame.viewBox ?? frame.bounds;
    const vp = computeCanvasViewport(vb, cellWidth, cellHeight, "contain");
    let mounts: Record<string, SpriteSheetAtlasMount> | undefined;
    if (frame.mounts) {
      mounts = {};
      for (const [mountId, m] of Object.entries(frame.mounts)) {
        const ox = m.volume ? m.volume.origin.x : m.matrix[4];
        const oy = m.volume ? m.volume.origin.y : m.matrix[5];
        const sc = m.volume ? m.volume.scale : Math.hypot(m.matrix[0], m.matrix[1]);
        mounts[mountId] = {
          x: Math.round((ox * vp.scaleX + vp.offsetX) * 100) / 100,
          y: Math.round((oy * vp.scaleY + vp.offsetY) * 100) / 100,
          scale: Math.round(sc * vp.scaleX * 1000) / 1000,
          visibility: Math.round(m.visibility * 1000) / 1000,
        };
      }
    }
    atlasFrames.push({
      name: `${clipName}_${String(i).padStart(4, "0")}`,
      index: i,
      frame: { x, y, w: cellWidth, h: cellHeight },
      sourceSize: { w: cellWidth, h: cellHeight },
      durationMs: Math.max(1, Math.round(options.durationsMs?.[i] ?? defaultDurationMs)),
      viewBox: { x: vb.x, y: vb.y, width: vb.width, height: vb.height },
      ...(mounts ? { mounts } : {}),
    });
  }

  return {
    surface,
    width,
    height,
    columns,
    rows,
    cellWidth,
    cellHeight,
    frameCount: frames.length,
    cells,
    atlas: {
      version: 1,
      meta: {
        app: "mofli",
        size: { w: width, h: height },
        cellSize: { w: cellWidth, h: cellHeight },
        columns,
        rows,
        frameCount: frames.length,
        fps,
      },
      frames: atlasFrames,
    },
  };
}

/** Compute scale & translation mapping frame.viewBox into a target rectangle [0..width] x [0..height]. */
export function computeCanvasViewport(
  viewBox: { x: number; y: number; width: number; height: number },
  width: number,
  height: number,
  fit: "contain" | "cover" | "stretch" = "contain",
): { scaleX: number; scaleY: number; offsetX: number; offsetY: number } {
  const vw = Math.max(1e-6, viewBox.width);
  const vh = Math.max(1e-6, viewBox.height);
  let scaleX = width / vw;
  let scaleY = height / vh;
  if (fit === "contain") {
    const s = Math.min(scaleX, scaleY);
    scaleX = s;
    scaleY = s;
  } else if (fit === "cover") {
    const s = Math.max(scaleX, scaleY);
    scaleX = s;
    scaleY = s;
  }
  const offsetX = (width - vw * scaleX) * 0.5 - viewBox.x * scaleX;
  const offsetY = (height - vh * scaleY) * 0.5 - viewBox.y * scaleY;
  return { scaleX, scaleY, offsetX, offsetY };
}

/** Map a local canvas coordinate [0..width] x [0..height] into frame viewBox coordinates. */
export function canvasPointToViewBox(
  frame: Frame,
  localX: number,
  localY: number,
  width: number,
  height: number,
  fit: "contain" | "cover" | "stretch" = "contain",
): Point | null {
  const vb = frame.viewBox ?? frame.bounds;
  if (!vb || vb.width <= 0 || vb.height <= 0 || width <= 0 || height <= 0) return null;
  const vp = computeCanvasViewport(vb, width, height, fit);
  return {
    x: (localX - vp.offsetX) / vp.scaleX,
    y: (localY - vp.offsetY) / vp.scaleY,
  };
}

/** Map a frame viewBox coordinate into local canvas coordinates [0..width] x [0..height]. */
export function viewBoxPointToCanvas(
  frame: Frame,
  viewX: number,
  viewY: number,
  width: number,
  height: number,
  fit: "contain" | "cover" | "stretch" = "contain",
): Point | null {
  const vb = frame.viewBox ?? frame.bounds;
  if (!vb || vb.width <= 0 || vb.height <= 0 || width <= 0 || height <= 0) return null;
  const vp = computeCanvasViewport(vb, width, height, fit);
  return {
    x: viewX * vp.scaleX + vp.offsetX,
    y: viewY * vp.scaleY + vp.offsetY,
  };
}

function sampleShapePolygon(shape: Shape): Point[] {
  const pts: Point[] = [];
  const push = (x: number, y: number) => {
    if (Number.isFinite(x) && Number.isFinite(y)) pts.push({ x, y });
  };
  if (shape.kind === "path") {
    const cmds = parseSvgPathCommands(String(shape.attrs.d ?? ""));
    let cx = 0;
    let cy = 0;
    for (const c of cmds) {
      if (c[0] === "M" || c[0] === "L") {
        cx = c[1];
        cy = c[2];
        push(cx, cy);
      } else if (c[0] === "C") {
        const x0 = cx;
        const y0 = cy;
        for (let s = 1; s <= 6; s++) {
          const t = s / 6;
          const u = 1 - t;
          push(
            u * u * u * x0 + 3 * u * u * t * c[1] + 3 * u * t * t * c[3] + t * t * t * c[5],
            u * u * u * y0 + 3 * u * u * t * c[2] + 3 * u * t * t * c[4] + t * t * t * c[6],
          );
        }
        cx = c[5];
        cy = c[6];
      } else if (c[0] === "Q") {
        const x0 = cx;
        const y0 = cy;
        for (let s = 1; s <= 4; s++) {
          const t = s / 4;
          const u = 1 - t;
          push(
            u * u * x0 + 2 * u * t * c[1] + t * t * c[3],
            u * u * y0 + 2 * u * t * c[2] + t * t * c[4],
          );
        }
        cx = c[3];
        cy = c[4];
      }
    }
  } else if (shape.kind === "ellipse") {
    const cx = Number(shape.attrs.cx ?? 0);
    const cy = Number(shape.attrs.cy ?? 0);
    const rx = Math.abs(Number(shape.attrs.rx ?? 0));
    const ry = Math.abs(Number(shape.attrs.ry ?? 0));
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
    }
  } else if (shape.kind === "rect") {
    const x = Number(shape.attrs.x ?? 0);
    const y = Number(shape.attrs.y ?? 0);
    const w = Number(shape.attrs.width ?? 0);
    const h = Number(shape.attrs.height ?? 0);
    push(x, y);
    push(x + w, y);
    push(x + w, y + h);
    push(x, y + h);
  }
  return pts;
}

function pointInPolygon(x: number, y: number, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]!.x;
    const yi = poly[i]!.y;
    const xj = poly[j]!.x;
    const yj = poly[j]!.y;
    const intersect =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Pure, DOM-free regional body hit-test in frame viewBox coordinates (mirrors SVG renderer hitTest). */
export function hitTestFrame(frame: Frame, viewX: number, viewY: number): ClickHit {
  const vb = frame.viewBox ?? frame.bounds;
  const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
  const outside: ClickHit = {
    region: "outside",
    point: {
      x: clamp1((2 * (viewX - vb.x)) / Math.max(1e-3, vb.width) - 1),
      y: clamp1((2 * (viewY - vb.y)) / Math.max(1e-3, vb.height) - 1),
    },
  };
  const area = frame.hitArea;
  if (!area) return outside;
  const shape = frame.shapes.find((s) => s.id === area.shape);
  if (!shape || Number(shape.attrs.opacity ?? 1) < 0.1) return outside;

  let lx = viewX;
  let ly = viewY;
  if (shape.transform) {
    const [a, b, c, d, e, f] = shape.transform;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-10) return outside;
    const dx = viewX - e;
    const dy = viewY - f;
    lx = (d * dx - c * dy) / det;
    ly = (-b * dx + a * dy) / det;
  }

  const poly = sampleShapePolygon(shape);
  if (poly.length < 3 || !pointInPolygon(lx, ly, poly)) return outside;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const nx = (lx - minX) / Math.max(1e-3, maxX - minX);
  const ny = (ly - minY) / Math.max(1e-3, maxY - minY);
  const region = area.regions.find(
    (r) => nx >= r.x && ny >= r.y && nx <= r.x + r.width && ny <= r.y + r.height,
  );
  return {
    region: region?.id ?? "body",
    point: { x: nx * 2 - 1, y: ny * 2 - 1 },
  };
}

/** Pure, DOM-free attachment/prop hit-test in frame viewBox coordinates (foreground first). */
export function hitTestFrameAttachment(
  frame: Frame,
  viewX: number,
  viewY: number,
): { id: string; type: string; mount: string; point: Point } | null {
  const hits = frame.attachmentHits;
  if (!hits || hits.length === 0) return null;
  for (let i = hits.length - 1; i >= 0; i--) {
    const target = hits[i]!;
    const nx = (viewX - target.cx) / Math.max(1, target.rx);
    const ny = (viewY - target.cy) / Math.max(1, target.ry);
    if (Math.abs(nx) <= 1 && Math.abs(ny) <= 1) {
      return {
        id: target.id,
        type: target.type,
        mount: target.mount,
        point: {
          x: Math.max(-1, Math.min(1, nx)),
          y: Math.max(-1, Math.min(1, ny)),
        },
      };
    }
  }
  return null;
}

/** Pure, DOM-free mount origin & scale lookup in frame viewBox coordinates. */
export function getFrameMountPoint(
  frame: Frame,
  mountId: string,
  member?: string,
): { x: number; y: number; scale: number; visibility: number } | null {
  const rootMount = frame.mounts?.[mountId];
  const m = member ? rootMount?.members?.[member] : rootMount;
  if (!m) return null;
  const x = m.volume ? m.volume.origin.x : m.matrix[4];
  const y = m.volume ? m.volume.origin.y : m.matrix[5];
  const scale = m.volume ? m.volume.scale : Math.hypot(m.matrix[0], m.matrix[1]);
  return { x, y, scale, visibility: m.visibility };
}
