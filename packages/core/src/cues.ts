import type { Affine2D, Frame, Shape } from "./index.js";

export const CUE_KINDS = [
  "sparkle",
  "heart",
  "star",
  "note",
  "sweat",
  "alert",
  "check",
  "burst",
  "badge",
] as const;

export type CueKind = (typeof CUE_KINDS)[number];

/** Pure declarative transient VFX cue signal emitted by downstream hosts or sequences. */
export interface CueSignal {
  kind: CueKind;
  /** Optional target mount ID (defaults to "head.crown"). */
  mount?: string;
  /** Optional semantic color ("ink" | "paper") or #RRGGBB hex override. */
  color?: string;
  /** Optional short label for "badge" cue (max 6 printable ASCII/symbol chars, e.g. "+10", "OK"). */
  text?: string;
  /** Particle/glyph count in [1, 6]. */
  count?: number;
  /** Scale multiplier in [0.4, 2.0] (default 1). */
  scale?: number;
  /** Lifetime in seconds in [0.35, 3.0] (default 1.05). */
  duration?: number;
  /** Horizontal spread multiplier in [0.2, 2.0] (default 1). */
  spread?: number;
}

interface RecordedCue {
  id: number;
  at: number;
  kind: CueKind;
  mount: string;
  color?: string;
  text: string;
  count: number;
  scale: number;
  duration: number;
  spread: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_ACTIVE_CUES = 24;

/** Deterministic pseudo-random in [0, 1) from integer salt. */
function hash01(n: number): number {
  let x = (Math.imul(n | 0, 1597334677) ^ 0x9e3779b9) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

/** Build a non-singular 2D affine matrix: translate(cx, cy) * rotate(rot) * scale(sx, sy). */
function affineTRSS(
  cx: number,
  cy: number,
  rot: number,
  sx: number,
  sy: number,
): Affine2D {
  const safeSx = Math.abs(sx) < 0.02 ? (sx < 0 ? -0.02 : 0.02) : sx;
  const safeSy = Math.abs(sy) < 0.02 ? (sy < 0 ? -0.02 : 0.02) : sy;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [
    r3(c * safeSx),
    r3(s * safeSx),
    r3(-s * safeSy),
    r3(c * safeSy),
    r2(cx),
    r2(cy),
  ];
}

const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -9 * clamp(t, 0, 1)));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInQuad = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c;
};
function easeOutBack(t: number, overshoot = 2.0): number {
  const c = clamp(t, 0, 1) - 1;
  return 1 + (overshoot + 1) * c * c * c + overshoot * c * c;
}

/** Closed-form under-damped spring scale: snaps from 0 -> overshoot -> crisp settle at 1. */
function springScale(p: number, freq = 16, decay = 6.2): number {
  const t = clamp(p, 0, 1);
  const s = 1 - Math.exp(-decay * t * 1.45) * Math.cos(freq * t);
  return Math.max(0.04, s);
}

/** Volume-preserving launch squash & stretch (stretches along motion, rebounds plump, settles smoothly). */
function launchSquash(p: number, amp = 0.28): { sx: number; sy: number } {
  const t = clamp(p, 0, 1);
  const wave = -Math.cos(t * 21) * Math.exp(-t * 6.8) * amp;
  const sy = clamp(1 + wave, 0.7, 1.45);
  return { sx: 1 / Math.sqrt(sy), sy };
}

/** Staggered local lifecycle [0, 1] per particle so bursts ripple in and fade out organically. */
function particleWindow(
  u: number,
  idx: number,
  count: number,
  maxDelay: number,
  reducedMotion: boolean,
): number {
  if (reducedMotion) return clamp(0.32 + idx * 0.05, 0.2, 0.52);
  if (count <= 1) return clamp(u, 0, 1);
  const delay = (idx / (count - 1)) * maxDelay;
  const span = Math.max(0.45, 1 - delay);
  return (u - delay) / span;
}

/** Smooth pop-in / hold / crisp pop-out opacity & exit scale envelope. */
function lifeEnvelope(
  p: number,
  fadeIn = 0.1,
  fadeOutStart = 0.66,
): { alpha: number; exitScale: number } {
  if (p <= 0 || p >= 1) return { alpha: 0, exitScale: 0 };
  const alpha =
    p < fadeIn
      ? easeOutCubic(p / fadeIn)
      : p < fadeOutStart
        ? 1
        : Math.pow(1 - (p - fadeOutStart) / (1 - fadeOutStart), 1.45);
  const exitScale =
    p < fadeOutStart
      ? 1
      : 1 - 0.58 * easeInQuad((p - fadeOutStart) / (1 - fadeOutStart));
  return { alpha, exitScale };
}

function defaultCueCount(kind: CueKind): number {
  if (kind === "sparkle" || kind === "star") return 3;
  if (kind === "heart" || kind === "note") return 2;
  return 1;
}

function defaultCueColor(kind: CueKind, ink: string): string {
  if (kind === "heart") return "#e85d75";
  if (kind === "star") return "#f5a623";
  if (kind === "burst") return "#f97316";
  if (kind === "sweat") return "#60a5fa";
  if (kind === "check") return "#24b463";
  return ink;
}

function sanitizeBadgeText(raw: string | undefined): string {
  const cleaned = String(raw ?? "+1")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9+\-!?./%]/g, "")
    .slice(0, 6);
  return cleaned || "+1";
}

function resolveCueOrigin(
  frame: Frame,
  mountId: string,
): { x: number; y: number } {
  const m = frame.mounts?.[mountId] ?? frame.mounts?.["head.crown"];
  if (m?.volume) return m.volume.origin;
  if (m?.matrix) return { x: m.matrix[4], y: m.matrix[5] };
  return { x: 0, y: -88 };
}

/** Local-origin 4-point diamond sparkle with dynamic inner pinch ratio for living twinkle gleam. */
function sparklePath(rOut: number, pinch = 0.24): string {
  const rIn = rOut * pinch;
  const cmds: string[] = [];
  for (let i = 0; i < 4; i++) {
    const a0 = (i * Math.PI) / 2;
    const aMid = a0 + Math.PI / 4;
    const a1 = ((i + 1) * Math.PI) / 2;
    const ox0 = r2(Math.cos(a0) * rOut);
    const oy0 = r2(Math.sin(a0) * rOut);
    const ix = r2(Math.cos(aMid) * rIn);
    const iy = r2(Math.sin(aMid) * rIn);
    const ox1 = r2(Math.cos(a1) * rOut);
    const oy1 = r2(Math.sin(a1) * rOut);
    if (i === 0) cmds.push(`M ${ox0} ${oy0}`);
    cmds.push(`Q ${ix} ${iy} ${ox1} ${oy1}`);
  }
  return `${cmds.join(" ")} Z`;
}

/** Local-origin plump 5-point cartoon star with gently rounded star points. */
function starPath(rOut: number): string {
  const rIn = rOut * 0.45;
  const cmds: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? rOut : rIn;
    cmds.push(`${i === 0 ? "M" : "L"} ${r2(Math.cos(a) * rad)} ${r2(Math.sin(a) * rad)}`);
  }
  return `${cmds.join(" ")} Z`;
}

/** Local-origin warm plump heart centered around (0, 0). */
function heartPath(s: number): string {
  return [
    `M 0 ${r2(s * 0.72)}`,
    `C ${r2(-s * 1.16)} ${r2(s * 0.04)} ${r2(-s * 1.12)} ${r2(-s * 0.86)} ${r2(-s * 0.46)} ${r2(-s * 0.86)}`,
    `C ${r2(-s * 0.14)} ${r2(-s * 0.86)} 0 ${r2(-s * 0.52)} 0 ${r2(-s * 0.34)}`,
    `C 0 ${r2(-s * 0.52)} ${r2(s * 0.14)} ${r2(-s * 0.86)} ${r2(s * 0.46)} ${r2(-s * 0.86)}`,
    `C ${r2(s * 1.12)} ${r2(-s * 0.86)} ${r2(s * 1.16)} ${r2(s * 0.04)} 0 ${r2(s * 0.72)} Z`,
  ].join(" ");
}

/** Local-origin eighth note ♪. */
function singleNotePath(s: number): string {
  const hx = -s * 0.24;
  const hy = s * 0.42;
  const rx = s * 0.36;
  const ry = s * 0.25;
  const head = `M ${r2(hx - rx)} ${r2(hy)} A ${r2(rx)} ${r2(ry)} -20 1 0 ${r2(hx + rx)} ${r2(hy)} A ${r2(rx)} ${r2(ry)} -20 1 0 ${r2(hx - rx)} ${r2(hy)} Z`;
  const stem = [
    `M ${r2(s * 0.04)} ${r2(hy)}`,
    `L ${r2(s * 0.04)} ${r2(-s * 0.78)}`,
    `L ${r2(s * 0.18)} ${r2(-s * 0.78)}`,
    `C ${r2(s * 0.68)} ${r2(-s * 0.52)} ${r2(s * 0.64)} ${r2(-s * 0.04)} ${r2(s * 0.36)} ${r2(s * 0.15)}`,
    `C ${r2(s * 0.48)} ${r2(-s * 0.12)} ${r2(s * 0.4)} ${r2(-s * 0.36)} ${r2(s * 0.18)} ${r2(-s * 0.42)}`,
    `L ${r2(s * 0.18)} ${r2(hy)} Z`,
  ].join(" ");
  return `${head} ${stem}`;
}

/** Local-origin beamed double note ♫ for musical variety. */
function doubleNotePath(s: number): string {
  const rx = s * 0.29;
  const ry = s * 0.21;
  const lHx = -s * 0.46;
  const lHy = s * 0.48;
  const rHx = s * 0.34;
  const rHy = s * 0.34;
  const h1 = `M ${r2(lHx - rx)} ${r2(lHy)} A ${r2(rx)} ${r2(ry)} -18 1 0 ${r2(lHx + rx)} ${r2(lHy)} A ${r2(rx)} ${r2(ry)} -18 1 0 ${r2(lHx - rx)} ${r2(lHy)} Z`;
  const h2 = `M ${r2(rHx - rx)} ${r2(rHy)} A ${r2(rx)} ${r2(ry)} -18 1 0 ${r2(rHx + rx)} ${r2(rHy)} A ${r2(rx)} ${r2(ry)} -18 1 0 ${r2(rHx - rx)} ${r2(rHy)} Z`;
  const beam = [
    `M ${r2(lHx + rx * 0.78)} ${r2(lHy)}`,
    `L ${r2(lHx + rx * 0.78)} ${r2(-s * 0.54)}`,
    `L ${r2(rHx + rx * 0.85)} ${r2(-s * 0.72)}`,
    `L ${r2(rHx + rx * 0.85)} ${r2(rHy)}`,
    `L ${r2(rHx + rx * 0.42)} ${r2(rHy)}`,
    `L ${r2(rHx + rx * 0.42)} ${r2(-s * 0.46)}`,
    `L ${r2(lHx + rx * 1.2)} ${r2(-s * 0.28)}`,
    `L ${r2(lHx + rx * 1.2)} ${r2(lHy)} Z`,
  ].join(" ");
  return `${h1} ${h2} ${beam}`;
}

/** Sculpted tapered comic firework petal pointing along +X: sleek tail -> plump rounded head. */
function burstPetalPath(len: number, halfW: number): string {
  const bulgeX = len * 0.68;
  return [
    `M 0 0`,
    `Q ${r2(bulgeX)} ${r2(-halfW * 1.18)} ${r2(len)} 0`,
    `Q ${r2(bulgeX)} ${r2(halfW * 1.18)} 0 0 Z`,
  ].join(" ");
}

/** Soft chubby rounded flat droplet matching Mofli's minimalist kawaii sticker language. */
function sweatPath(s: number): string {
  return [
    `M 0 ${r2(-s * 0.86)}`,
    `C ${r2(s * 0.18)} ${r2(-s * 0.86)} ${r2(s * 0.74)} ${r2(-s * 0.12)} ${r2(s * 0.74)} ${r2(s * 0.28)}`,
    `C ${r2(s * 0.74)} ${r2(s * 0.74)} ${r2(s * 0.4)} ${r2(s * 0.92)} 0 ${r2(s * 0.92)}`,
    `C ${r2(-s * 0.4)} ${r2(s * 0.92)} ${r2(-s * 0.74)} ${r2(s * 0.74)} ${r2(-s * 0.74)} ${r2(s * 0.28)}`,
    `C ${r2(-s * 0.74)} ${r2(-s * 0.12)} ${r2(-s * 0.18)} ${r2(-s * 0.86)} 0 ${r2(-s * 0.86)} Z`,
  ].join(" ");
}

function roundedPillPath(
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  rad: number,
): string {
  const r = Math.min(rad, hw, hh);
  return [
    `M ${r2(cx - hw + r)} ${r2(cy - hh)}`,
    `L ${r2(cx + hw - r)} ${r2(cy - hh)}`,
    `Q ${r2(cx + hw)} ${r2(cy - hh)} ${r2(cx + hw)} ${r2(cy - hh + r)}`,
    `L ${r2(cx + hw)} ${r2(cy + hh - r)}`,
    `Q ${r2(cx + hw)} ${r2(cy + hh)} ${r2(cx + hw - r)} ${r2(cy + hh)}`,
    `L ${r2(cx - hw + r)} ${r2(cy + hh)}`,
    `Q ${r2(cx - hw)} ${r2(cy + hh)} ${r2(cx - hw)} ${r2(cy + hh - r)}`,
    `L ${r2(cx - hw)} ${r2(cy - hh + r)}`,
    `Q ${r2(cx - hw)} ${r2(cy - hh)} ${r2(cx - hw + r)} ${r2(cy - hh)} Z`,
  ].join(" ");
}

/** Progressively draw a 3-point checkmark polyline from progress t in (0, 1]. */
function progressiveCheckPath(r: number, progress: number): string {
  const p0 = { x: -r * 0.46, y: r * 0.04 };
  const p1 = { x: -r * 0.1, y: r * 0.4 };
  const p2 = { x: r * 0.52, y: -r * 0.36 };
  const l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  const l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const total = l1 + l2;
  const dist = clamp(progress, 0.02, 1) * total;
  if (dist <= l1) {
    const k = dist / l1;
    const x = p0.x + (p1.x - p0.x) * k;
    const y = p0.y + (p1.y - p0.y) * k;
    return `M ${r2(p0.x)} ${r2(p0.y)} L ${r2(x)} ${r2(y)}`;
  }
  const k = (dist - l1) / l2;
  const x = p1.x + (p2.x - p1.x) * k;
  const y = p1.y + (p2.y - p1.y) * k;
  return `M ${r2(p0.x)} ${r2(p0.y)} L ${r2(p1.x)} ${r2(p1.y)} L ${r2(x)} ${r2(y)}`;
}

/** Minimal geometric vector stroke font in normalized [-0.45..0.45] x [-0.5..0.5] box. */
const GLYPH_STROKES: Record<string, readonly string[]> = {
  "0": ["M -0.32 -0.45 L 0.32 -0.45 L 0.32 0.45 L -0.32 0.45 Z"],
  "1": ["M -0.18 -0.25 L 0.08 -0.46 L 0.08 0.46", "M -0.22 0.46 L 0.32 0.46"],
  "2": ["M -0.32 -0.28 C -0.32 -0.5 0.32 -0.5 0.32 -0.2 C 0.32 0.05 -0.32 0.25 -0.32 0.46 L 0.34 0.46"],
  "3": ["M -0.3 -0.42 L 0.3 -0.42 L 0.02 -0.02 C 0.38 -0.02 0.38 0.46 -0.3 0.46"],
  "4": ["M 0.2 0.46 L 0.2 -0.46 L -0.34 0.14 L 0.36 0.14"],
  "5": ["M 0.3 -0.44 L -0.28 -0.44 L -0.28 -0.04 C 0.36 -0.08 0.38 0.46 -0.3 0.44"],
  "6": ["M 0.26 -0.44 C -0.3 -0.46 -0.34 0.05 -0.32 0.32 C -0.26 0.5 0.32 0.5 0.32 0.16 C 0.32 -0.12 -0.28 -0.12 -0.32 0.14"],
  "7": ["M -0.34 -0.44 L 0.34 -0.44 L -0.1 0.46"],
  "8": [
    "M -0.26 -0.22 C -0.26 -0.48 0.26 -0.48 0.26 -0.22 C 0.26 0 -0.26 0 -0.26 -0.22 Z",
    "M -0.3 0.22 C -0.3 -0.02 0.3 -0.02 0.3 0.22 C 0.3 0.48 -0.3 0.48 -0.3 0.22 Z",
  ],
  "9": ["M 0.32 -0.16 C 0.28 -0.48 -0.32 -0.48 -0.32 -0.16 C -0.32 0.12 0.28 0.12 0.32 -0.14 L 0.22 0.46 L -0.24 0.46"],
  "+": ["M -0.32 0 L 0.32 0", "M 0 -0.32 L 0 0.32"],
  "-": ["M -0.32 0 L 0.32 0"],
  "!": ["M 0 -0.46 L 0 0.14", "M 0 0.38 L 0 0.46"],
  "?": ["M -0.28 -0.28 C -0.28 -0.5 0.3 -0.5 0.3 -0.22 C 0.3 -0.02 0 0.02 0 0.18", "M 0 0.38 L 0 0.46"],
  ".": ["M 0 0.38 L 0 0.46"],
  "/": ["M -0.28 0.46 L 0.28 -0.46"],
  "%": ["M -0.3 0.44 L 0.3 -0.44", "M -0.24 -0.32 L -0.24 -0.24", "M 0.24 0.24 L 0.24 0.32"],
  A: ["M -0.34 0.46 L 0 -0.46 L 0.34 0.46", "M -0.22 0.14 L 0.22 0.14"],
  B: ["M -0.3 -0.46 L -0.3 0.46 L 0.16 0.46 C 0.38 0.46 0.38 0.02 0.1 0 L -0.3 0", "M -0.3 -0.46 L 0.12 -0.46 C 0.34 -0.46 0.34 0 0.1 0"],
  C: ["M 0.32 -0.32 C -0.1 -0.56 -0.36 -0.22 -0.36 0 C -0.36 0.24 -0.1 0.56 0.32 0.32"],
  D: ["M -0.3 -0.46 L -0.3 0.46 L 0.06 0.46 C 0.42 0.46 0.42 -0.46 0.06 -0.46 Z"],
  E: ["M 0.3 -0.46 L -0.3 -0.46 L -0.3 0.46 L 0.3 0.46", "M -0.3 0 L 0.2 0"],
  F: ["M 0.3 -0.46 L -0.3 -0.46 L -0.3 0.46", "M -0.3 0 L 0.2 0"],
  G: ["M 0.32 -0.32 C -0.12 -0.54 -0.36 -0.22 -0.36 0 C -0.36 0.24 -0.1 0.54 0.32 0.34 L 0.32 0.06 L 0.04 0.06"],
  H: ["M -0.3 -0.46 L -0.3 0.46", "M 0.3 -0.46 L 0.3 0.46", "M -0.3 0 L 0.3 0"],
  I: ["M -0.2 -0.46 L 0.2 -0.46", "M 0 -0.46 L 0 0.46", "M -0.2 0.46 L 0.2 0.46"],
  J: ["M 0.22 -0.46 L 0.22 0.22 C 0.22 0.48 -0.28 0.5 -0.32 0.22"],
  K: ["M -0.3 -0.46 L -0.3 0.46", "M 0.3 -0.46 L -0.28 0.02 L 0.32 0.46"],
  L: ["M -0.28 -0.46 L -0.28 0.46 L 0.3 0.46"],
  M: ["M -0.36 0.46 L -0.36 -0.46 L 0 0.08 L 0.36 -0.46 L 0.36 0.46"],
  N: ["M -0.32 0.46 L -0.32 -0.46 L 0.32 0.46 L 0.32 -0.46"],
  O: ["M 0 -0.46 C 0.44 -0.46 0.44 0.46 0 0.46 C -0.44 0.46 -0.44 -0.46 0 -0.46 Z"],
  P: ["M -0.3 0.46 L -0.3 -0.46 L 0.14 -0.46 C 0.38 -0.46 0.38 0.04 0.14 0.04 L -0.3 0.04"],
  Q: ["M 0 -0.46 C 0.44 -0.46 0.44 0.46 0 0.46 C -0.44 0.46 -0.44 -0.46 0 -0.46 Z", "M 0.12 0.2 L 0.38 0.48"],
  R: ["M -0.3 0.46 L -0.3 -0.46 L 0.14 -0.46 C 0.38 -0.46 0.38 0.02 0.14 0.02 L -0.3 0.02", "M 0.04 0.02 L 0.34 0.46"],
  S: ["M 0.3 -0.32 C 0.22 -0.52 -0.3 -0.5 -0.3 -0.24 C -0.3 0.04 0.32 -0.02 0.32 0.24 C 0.32 0.5 -0.24 0.52 -0.32 0.3"],
  T: ["M -0.34 -0.46 L 0.34 -0.46", "M 0 -0.46 L 0 0.46"],
  U: ["M -0.32 -0.46 L -0.32 0.18 C -0.32 0.52 0.32 0.52 0.32 0.18 L 0.32 -0.46"],
  V: ["M -0.34 -0.46 L 0 0.46 L 0.34 -0.46"],
  W: ["M -0.38 -0.46 L -0.2 0.46 L 0 0 L 0.2 0.46 L 0.38 -0.46"],
  X: ["M -0.32 -0.46 L 0.32 0.46", "M 0.32 -0.46 L -0.32 0.46"],
  Y: ["M -0.34 -0.46 L 0 0 L 0.34 -0.46", "M 0 0 L 0 0.46"],
  Z: ["M -0.32 -0.46 L 0.32 -0.46 L -0.32 0.46 L 0.32 0.46"],
};

function transformMiniPath(d: string, ox: number, oy: number, s: number): string {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+/g) ?? [];
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i++]!;
    if (/^[A-Za-z]$/.test(tok)) {
      out.push(tok);
      continue;
    }
    const x = Number(tok);
    const y = Number(tokens[i++] ?? 0);
    out.push(String(r2(ox + x * s)), String(r2(oy + y * s)));
  }
  return out.join(" ");
}

function buildBadgeGlyphPath(text: string, cx: number, cy: number, glyphH: number): string {
  const chars = [...text];
  const step = glyphH * 0.86;
  const startX = cx - ((chars.length - 1) * step) / 2;
  const parts: string[] = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    const strokes = GLYPH_STROKES[ch] ?? GLYPH_STROKES["+"]!;
    for (const st of strokes) {
      parts.push(transformMiniPath(st, startX + i * step, cy, glyphH));
    }
  }
  return parts.join(" ");
}

/**
 * Pure analytical, clock-free transient cue emitter.
 * Emits lively, physics-driven vector sparkles, hearts, stars, notes, sweat drops,
 * alerts, checks, comic bursts, and arcade badges anchored to any live rig mount —
 * zero DOM overlays, exported automatically in SVG/PNG/GIF.
 */
export class CueTracker {
  private cues: RecordedCue[] = [];
  private serial = 0;

  emit(signal: CueSignal, time: number): number {
    if (!Number.isFinite(time) || time < 0) {
      throw new Error("Time must be finite and non-negative");
    }
    if (!CUE_KINDS.includes(signal.kind)) {
      throw new Error(`Unsupported cue kind: ${String(signal.kind)}`);
    }
    if (
      signal.color !== undefined &&
      signal.color !== "ink" &&
      signal.color !== "paper" &&
      !HEX_RE.test(signal.color)
    ) {
      throw new Error(`Invalid cue color: ${signal.color}`);
    }
    const count = Math.round(clamp(signal.count ?? defaultCueCount(signal.kind), 1, 6));
    const scale = clamp(signal.scale ?? 1, 0.4, 2.0);
    const duration = clamp(signal.duration ?? 1.05, 0.35, 3.0);
    const spread = clamp(signal.spread ?? 1, 0.2, 2.0);
    if (![count, scale, duration, spread].every(Number.isFinite)) {
      throw new Error("Cue numeric parameters must be finite");
    }

    // Prune settled cues deterministically on emit
    this.cues = this.cues.filter(
      (c) => time >= c.at && time - c.at < c.duration,
    );
    const id = ++this.serial;
    this.cues.push({
      id,
      at: time,
      kind: signal.kind,
      mount: signal.mount?.trim() || "head.crown",
      color: signal.color,
      text: sanitizeBadgeText(signal.text),
      count,
      scale,
      duration,
      spread,
    });
    if (this.cues.length > MAX_ACTIVE_CUES) {
      this.cues.splice(0, this.cues.length - MAX_ACTIVE_CUES);
    }
    return id;
  }

  clear() {
    this.cues = [];
  }

  hasActive(time: number): boolean {
    return this.cues.some((c) => time >= c.at && time - c.at < c.duration);
  }

  /** Render all active cues at `time` and insert cleanly into the foreground of `frame`. */
  apply(frame: Frame, time: number, reducedMotion = false): Frame {
    const active = this.cues.filter(
      (c) => time >= c.at && time - c.at < c.duration,
    );
    if (!active.length) return frame;

    const ink = frame.palette?.ink ?? "#181a17";
    const paper = frame.palette?.paper ?? "#f9f9f6";
    const emitted: Shape[] = [];

    const pushOutlineAndFill = (
      idBase: string,
      d: string,
      transform: Affine2D,
      color: string,
      haloWidth: number,
      alpha: number,
    ) => {
      emitted.push(
        {
          id: `${idBase}-h`,
          kind: "path",
          surface: "none",
          transform,
          attrs: {
            d,
            fill: paper,
            stroke: paper,
            "stroke-width": r2(haloWidth),
            "stroke-linejoin": "round",
            opacity: r2(alpha * 0.94),
          },
        },
        {
          id: `${idBase}-m`,
          kind: "path",
          surface: "none",
          transform,
          attrs: {
            d,
            fill: color,
            opacity: r2(alpha),
          },
        },
      );
    };

    for (const cue of active) {
      const origin = resolveCueOrigin(frame, cue.mount);
      const uRaw = clamp((time - cue.at) / cue.duration, 0, 1);
      const u = reducedMotion ? 0.34 : uRaw;
      const color =
        cue.color === "ink"
          ? ink
          : cue.color === "paper"
            ? paper
            : (cue.color ?? defaultCueColor(cue.kind, ink));

      // ─── 1. BURST: Crisp floating 360° comic firework pop (shockwave ring + sculpted petals + flash core) ───
      if (cue.kind === "burst") {
        const s = cue.scale;
        const cx = origin.x + (hash01(cue.id * 17) - 0.5) * 10 * cue.spread * s;
        const cy = origin.y - 36 * s - easeOutCubic(u) * 8 * s;
        const customColor = cue.color !== undefined;
        const secondaryColor = customColor ? color : "#fbbf24";
        const env = lifeEnvelope(u, 0.05, 0.72);
        if (env.alpha <= 0.02) continue;

        // 1a. Crisp expanding shockwave pop ring (rapidly expands & thins out in first half)
        if (u < 0.58) {
          const rp = u / 0.58;
          const ringR = (6 + easeOutExpo(rp) * 26) * s;
          const ringW = Math.max(0.9, (4.4 * (1 - easeOutCubic(rp)) + 0.7) * s);
          const ringAlpha = (rp < 0.14 ? rp / 0.14 : Math.pow(1 - (rp - 0.14) / 0.86, 1.4)) * 0.9;
          if (ringAlpha > 0.03) {
            emitted.push(
              {
                id: `cue-${cue.id}-bring-h`,
                kind: "ellipse",
                surface: "none",
                attrs: {
                  cx: r2(cx),
                  cy: r2(cy),
                  rx: r2(ringR),
                  ry: r2(ringR),
                  fill: "none",
                  stroke: paper,
                  "stroke-width": r2(ringW + 3.2 * s),
                  opacity: r2(ringAlpha * 0.9),
                },
              },
              {
                id: `cue-${cue.id}-bring`,
                kind: "ellipse",
                surface: "none",
                attrs: {
                  cx: r2(cx),
                  cy: r2(cy),
                  rx: r2(ringR),
                  ry: r2(ringR),
                  fill: "none",
                  stroke: secondaryColor,
                  "stroke-width": r2(ringW),
                  opacity: r2(ringAlpha),
                },
              },
            );
          }
        }

        // 1b. Snappy rotating 4-point center flash star at ignition!
        if (u < 0.46) {
          const fp = u / 0.46;
          const fScale = fp < 0.3 ? easeOutBack(fp / 0.3, 1.9) : Math.max(0.05, 1 - easeInQuad((fp - 0.3) / 0.7));
          const fAlpha = fp < 0.14 ? fp / 0.14 : 1 - easeInQuad((fp - 0.14) / 0.86);
          if (fAlpha > 0.03 && fScale > 0.06) {
            const fRot = reducedMotion ? 0 : fp * 0.95;
            const tfCore = affineTRSS(cx, cy, fRot, fScale, fScale);
            pushOutlineAndFill(
              `cue-${cue.id}-bcore`,
              sparklePath(15.5 * s, 0.27),
              tfCore,
              secondaryColor,
              3.8 * s,
              fAlpha,
            );
          }
        }

        // 1c. 6–8 sculpted plump teardrop firework petals radiating cleanly in 360°!
        const petals = clamp(cue.count + 5, 6, 8);
        const baseRot = (hash01(cue.id * 41) - 0.5) * 0.5 + 0.25;
        for (let i = 0; i < petals; i++) {
          const isMajor = i % 2 === 0;
          const p = particleWindow(u, isMajor ? 0 : 1, 2, 0.08, reducedMotion);
          const pEnv = lifeEnvelope(p, 0.07, 0.65);
          if (pEnv.alpha <= 0.02) continue;

          const ang = baseRot + (i / petals) * Math.PI * 2 + (hash01(cue.id * 29 + i * 11) - 0.5) * 0.12;
          const travel = (isMajor ? 24 : 18) * s * (0.9 + hash01(cue.id * 53 + i) * 0.2);
          const dist = (6 + easeOutExpo(p) * travel) * (isMajor ? 1 : 0.92);
          const px = cx + Math.cos(ang) * dist * cue.spread;
          const py = cy + Math.sin(ang) * dist;

          // Stretch bold on whip-launch, then pinch cleanly into a crisp teardrop as it fades!
          const len = (isMajor ? 17.5 : 12.6) * s * (0.48 + 0.72 * Math.sin(clamp(p * 1.15, 0, 1) * Math.PI * 0.88)) * pEnv.exitScale;
          const hw = (isMajor ? 4.6 : 3.4) * s * (0.72 + 0.35 * pEnv.exitScale);
          if (len < 1.2) continue;

          const pColor = isMajor ? color : secondaryColor;
          const tf = affineTRSS(px, py, ang, 1, 1);
          pushOutlineAndFill(
            `cue-${cue.id}-bpet-${i}`,
            burstPetalPath(len, hw),
            tf,
            pColor,
            3.4 * s,
            pEnv.alpha,
          );
        }

        // 1d. 3 lingering twinkling outer mini-sparkles after the shockwave pops!
        const afterSparks = 3;
        for (let k = 0; k < afterSparks; k++) {
          const pa = particleWindow(u, k + 1, afterSparks + 1, 0.32, reducedMotion);
          const aEnv = lifeEnvelope(pa, 0.14, 0.56);
          if (aEnv.alpha <= 0.02) continue;
          const ang = baseRot + 0.45 + (k / afterSparks) * Math.PI * 2;
          const dist = (28 + easeOutCubic(pa) * 10) * s;
          const sx = cx + Math.cos(ang) * dist * cue.spread;
          const sy = cy + Math.sin(ang) * dist;
          const scSpark = springScale(pa, 17, 6.5) * aEnv.exitScale;
          const tfSp = affineTRSS(sx, sy, pa * 0.9, scSpark, scSpark);
          pushOutlineAndFill(
            `cue-${cue.id}-bsp-${k}`,
            sparklePath(6.6 * s, 0.24),
            tfSp,
            k % 2 === 0 ? secondaryColor : color,
            2.8 * s,
            aEnv.alpha,
          );
        }
        continue;
      }

      // ─── 2. SPARKLE: Staggered twinkling diamond crown + breathing pinch + glints ───
      if (cue.kind === "sparkle") {
        for (let i = 0; i < cue.count; i++) {
          const p = particleWindow(u, i, cue.count, 0.26, reducedMotion);
          const env = lifeEnvelope(p, 0.09, 0.62);
          if (env.alpha <= 0.02) continue;

          // Distribute around a gentle organic crown arc with hero/medium/tiny size hierarchy
          const h1 = hash01(cue.id * 19 + i * 37);
          const h2 = hash01(cue.id * 53 + i * 29);
          const frac = cue.count === 1 ? 0 : i / (cue.count - 1) - 0.5;
          const tier = i === 0 ? 1.24 : i === 1 ? 0.92 : 0.72 + h1 * 0.22;
          const arcAng = frac * 1.65 + (h1 - 0.5) * 0.34;
          const baseRad = (23 + h2 * 14) * cue.scale;
          const drift = easeOutCubic(p) * (24 + h1 * 15) * cue.scale;
          const px = origin.x + Math.sin(arcAng) * (baseRad * 1.42 + drift * 0.68) * cue.spread;
          const py = origin.y - 14 - Math.cos(arcAng) * baseRad * 0.7 - drift;

          // Crisp 45° twist-in on pop, twinkle shimmer pulse, twist-out on vanish!
          const twinkle = reducedMotion ? 1 : 1 + 0.16 * Math.sin(p * Math.PI * 4.5 + i);
          const sp = springScale(p, 15, 5.8) * env.exitScale * twinkle;
          const rot = reducedMotion
            ? 0
            : (1 - easeOutExpo(Math.min(1, p * 2.4))) * 0.85 * (i % 2 === 0 ? 1 : -1) +
              easeInQuad(clamp((p - 0.62) / 0.38, 0, 1)) * 0.7;
          const pinch = reducedMotion ? 0.24 : 0.19 + 0.09 * Math.sin(p * Math.PI * 5 + i * 1.7);
          const sz = 12.2 * cue.scale * tier;
          const d = sparklePath(sz, pinch);
          const tf = affineTRSS(px, py, rot, sp, sp);
          pushOutlineAndFill(`cue-${cue.id}-sp-${i}`, d, tf, color, 4.0 * cue.scale * tier, env.alpha);
        }

        // Secondary pinprick glint dust twinkling between the main diamonds
        const glints = Math.min(3, cue.count + 1);
        for (let g = 0; g < glints; g++) {
          const pg = particleWindow(u, g + 1, glints + 1, 0.34, reducedMotion);
          const gEnv = lifeEnvelope(pg, 0.12, 0.54);
          if (gEnv.alpha <= 0.02) continue;
          const gx = origin.x + (hash01(cue.id * 89 + g * 17) - 0.5) * 68 * cue.spread * cue.scale;
          const gy = origin.y - 14 - hash01(cue.id * 97 + g * 23) * 34 * cue.scale - easeOutCubic(pg) * 14;
          const gr = 2.4 * cue.scale * springScale(pg, 18, 7) * gEnv.exitScale;
          emitted.push(
            {
              id: `cue-${cue.id}-spg-h-${g}`,
              kind: "ellipse",
              surface: "none",
              attrs: { cx: r2(gx), cy: r2(gy), rx: r2(gr + 1.3), ry: r2(gr + 1.3), fill: paper, opacity: r2(gEnv.alpha * 0.9) },
            },
            {
              id: `cue-${cue.id}-spg-${g}`,
              kind: "ellipse",
              surface: "none",
              attrs: { cx: r2(gx), cy: r2(gy), rx: r2(gr), ry: r2(gr), fill: color, opacity: r2(gEnv.alpha) },
            },
          );
        }
        continue;
      }

      // ─── 3. STAR: Ballistic fountain arcs (velocity + gravity!) + spin decel + twinkle ───
      if (cue.kind === "star") {
        for (let i = 0; i < cue.count; i++) {
          const p = particleWindow(u, i, cue.count, 0.22, reducedMotion);
          const env = lifeEnvelope(p, 0.08, 0.66);
          if (env.alpha <= 0.02) continue;

          const h1 = hash01(cue.id * 23 + i * 41);
          const h2 = hash01(cue.id * 61 + i * 19);
          const frac = cue.count === 1 ? (h1 - 0.5) * 0.4 : i / (cue.count - 1) - 0.5;
          const tier = i === 0 ? 1.24 : i === 1 ? 0.94 : 0.74 + h1 * 0.16;

          // True ballistic fountain: launches cleanly apart on wide parabolic arcs, hangs at apex, floats down!
          const startX = (frac * 22 + (h1 - 0.5) * 8) * cue.spread * cue.scale;
          const vx = (frac * 108 + (h1 - 0.5) * 24) * cue.spread * cue.scale;
          const vy = -(112 + (1 - Math.abs(frac)) * 38 + h2 * 18) * cue.scale;
          const gravity = 162 * cue.scale;
          const px = origin.x + startX + vx * easeOutCubic(p) * 0.82;
          const py = origin.y - 14 + vy * p + 0.5 * gravity * p * p;

          const spinDir = frac >= 0 ? 1 : -1;
          const rot = reducedMotion
            ? 0
            : spinDir * (0.45 + easeOutExpo(p) * (1.85 + h2 * 0.95));
          const sq = reducedMotion ? { sx: 1, sy: 1 } : launchSquash(p, 0.26);
          const pop = springScale(p, 16, 6.0) * env.exitScale;
          const shimmer = reducedMotion ? 1 : 1 + 0.1 * Math.sin(p * 18 + i * 2);
          const sz = 11.4 * cue.scale * tier;
          const tf = affineTRSS(px, py, rot, pop * sq.sx * shimmer, pop * sq.sy * shimmer);
          pushOutlineAndFill(`cue-${cue.id}-st-${i}`, starPath(sz), tf, color, 4.0 * cue.scale * tier, env.alpha);

          // Tiny sparkling comet dot trailing behind the star's arc!
          const pTrail = p - 0.1;
          if (!reducedMotion && pTrail > 0.04 && pTrail < 0.72) {
            const tx = origin.x + startX + vx * easeOutCubic(pTrail) * 0.82;
            const ty = origin.y - 14 + vy * pTrail + 0.5 * gravity * pTrail * pTrail;
            const tAlpha = env.alpha * 0.72 * (1 - pTrail / 0.72);
            const tr = 2.1 * cue.scale * tier;
            emitted.push(
              {
                id: `cue-${cue.id}-stt-h-${i}`,
                kind: "ellipse",
                surface: "none",
                attrs: { cx: r2(tx), cy: r2(ty), rx: r2(tr + 1.2), ry: r2(tr + 1.2), fill: paper, opacity: r2(tAlpha * 0.9) },
              },
              {
                id: `cue-${cue.id}-stt-${i}`,
                kind: "ellipse",
                surface: "none",
                attrs: { cx: r2(tx), cy: r2(ty), rx: r2(tr), ry: r2(tr), fill: color, opacity: r2(tAlpha) },
              },
            );
          }
        }
        continue;
      }

      // ─── 4. HEART: Buoyant S-curve helium drift + tilt synced to sway + jelly heartbeat ───
      if (cue.kind === "heart") {
        for (let i = 0; i < cue.count; i++) {
          const p = particleWindow(u, i, cue.count, 0.28, reducedMotion);
          const env = lifeEnvelope(p, 0.1, 0.66);
          if (env.alpha <= 0.02) continue;

          const h1 = hash01(cue.id * 29 + i * 43);
          const frac = cue.count === 1 ? 0 : i / (cue.count - 1) - 0.5;
          const tier = i === 0 ? 1.22 : i === 1 ? 0.9 : 0.72 + h1 * 0.15;
          const swayDir = i % 2 === 0 ? 1 : -1;
          const wavePhase = p * Math.PI * 2.15 + h1 * 1.4;
          const swayAmp = (14 + h1 * 6) * cue.spread * cue.scale;
          const swayX = reducedMotion ? 0 : Math.sin(wavePhase) * swayAmp * swayDir * Math.min(1, p * 2.5);
          const px = origin.x + (frac * 48 + (h1 - 0.5) * 10) * cue.spread * (0.42 + 0.58 * easeOutCubic(p)) + swayX;
          const py = origin.y - 14 - easeOutCubic(p) * (50 + h1 * 14) * cue.scale;

          // Tilts gracefully in the direction of horizontal flutter!
          const rot = reducedMotion
            ? 0
            : Math.cos(wavePhase) * 0.36 * swayDir * Math.min(1, p * 2.4);
          const sq = reducedMotion ? { sx: 1, sy: 1 } : launchSquash(p, 0.3);
          const beat = reducedMotion ? 1 : 1 + 0.09 * Math.sin(p * 19) * Math.exp(-p * 2.2);
          const pop = springScale(p, 15, 5.6) * env.exitScale * beat;
          const sz = 10.0 * cue.scale * tier;
          const tf = affineTRSS(px, py, rot, pop * sq.sx, pop * sq.sy);
          pushOutlineAndFill(`cue-${cue.id}-ht-${i}`, heartPath(sz), tf, color, 4.1 * cue.scale * tier, env.alpha);
        }
        continue;
      }

      // ─── 5. NOTE: Rhythmic melodic hops + head-nod tilt + alternating ♪ / ♫ ───
      if (cue.kind === "note") {
        for (let i = 0; i < cue.count; i++) {
          const p = particleWindow(u, i, cue.count, 0.28, reducedMotion);
          const env = lifeEnvelope(p, 0.09, 0.65);
          if (env.alpha <= 0.02) continue;

          const h1 = hash01(cue.id * 37 + i * 53);
          const side = i % 2 === 0 ? 1 : -1;
          const tier = i === 0 ? 1.2 : 0.94;
          const outX = side * (18 + easeOutExpo(p) * (28 + i * 7)) * cue.spread * cue.scale;
          const hop = reducedMotion ? 0 : Math.abs(Math.sin(p * Math.PI * 2.2)) * -8.5 * cue.scale;
          const px = origin.x + outX + (reducedMotion ? 0 : Math.sin(p * Math.PI * 2.5) * 5.5 * side);
          const py = origin.y - 14 - easeOutCubic(p) * (44 + h1 * 12) * cue.scale + hop;

          const rot = reducedMotion ? 0 : Math.sin(p * Math.PI * 3.4 + i) * 0.28 + side * 0.12;
          const sq = reducedMotion ? { sx: 1, sy: 1 } : launchSquash(p, 0.26);
          const pop = springScale(p, 16, 6.0) * env.exitScale;
          const sz = 11.8 * cue.scale * tier;
          const d = (cue.id + i) % 2 === 0 ? singleNotePath(sz) : doubleNotePath(sz);
          const tf = affineTRSS(px, py, rot, pop * sq.sx, pop * sq.sy);
          pushOutlineAndFill(`cue-${cue.id}-nt-${i}`, d, tf, color, 3.9 * cue.scale * tier, env.alpha);
        }
        continue;
      }

      // ─── 6. SWEAT: Chubby flat kawaii droplet matching heart/star sticker grammar ───
      if (cue.kind === "sweat") {
        const customColor = cue.color !== undefined;
        const babyColor = customColor ? color : "#93c5fd";

        for (let i = 0; i < cue.count; i++) {
          const p = particleWindow(u, i, cue.count, 0.24, reducedMotion);
          const env = lifeEnvelope(p, 0.11, 0.74);
          if (env.alpha <= 0.02) continue;

          const s = cue.scale;
          const tier = i === 0 ? 1.0 : 0.68;
          // Soft pop-in at upper-right temple, gentle plump glide down the outer rim
          const fallP = clamp((p - 0.18) / 0.82, 0, 1);
          const dropY = easeInQuad(fallP) * 30 * s;
          const swayX = Math.sin(fallP * Math.PI * 0.8) * 7 * s;
          const px = origin.x + (68 + i * 14) * cue.spread * s + swayX;
          const py = origin.y + (8 + i * 10) * s + dropY;

          const pop = springScale(p, 15, 6.0) * env.exitScale;
          const sq = reducedMotion
            ? { sx: 1, sy: 1 }
            : p < 0.24
              ? launchSquash(p, 0.22)
              : {
                  sx: 1 / Math.sqrt(1 + 0.16 * Math.sin(fallP * Math.PI)),
                  sy: 1 + 0.16 * Math.sin(fallP * Math.PI),
                };
          const tilt = -0.15 + fallP * 0.1 + (reducedMotion ? 0 : Math.sin(p * 11) * 0.05);
          const sz = 10.6 * s * tier;
          const tf = affineTRSS(px, py, tilt, pop * sq.sx, pop * sq.sy);

          pushOutlineAndFill(
            `cue-${cue.id}-sw-${i}`,
            sweatPath(sz),
            tf,
            color,
            4.2 * s * tier,
            env.alpha,
          );

          // Cute chubby mini companion drop popping gently beside the main drop
          if (!reducedMotion && i === 0 && p > 0.1 && p < 0.74) {
            const mp = (p - 0.1) / 0.64;
            const mEnv = lifeEnvelope(mp, 0.14, 0.56);
            if (mEnv.alpha > 0.04) {
              const mx = px + (15 + easeOutCubic(mp) * 5) * s;
              const my = py - (10 - easeInQuad(mp) * 12) * s;
              const mSc = springScale(mp, 16, 6.2) * mEnv.exitScale;
              const mTf = affineTRSS(mx, my, -0.24, mSc, mSc);
              pushOutlineAndFill(
                `cue-${cue.id}-swm`,
                sweatPath(5.2 * s),
                mTf,
                babyColor,
                3.2 * s,
                mEnv.alpha,
              );
            }
          }
        }
        continue;
      }

      // ─── 7. ALERT (!): Elastic comic snap-pop + shiver wobble + flash ticks ───
      if (cue.kind === "alert") {
        for (let i = 0; i < cue.count; i++) {
          const p = particleWindow(u, i, cue.count, 0.16, reducedMotion);
          const env = lifeEnvelope(p, 0.06, 0.74);
          if (env.alpha <= 0.02) continue;

          const frac = cue.count === 1 ? 0 : i / (cue.count - 1) - 0.5;
          const snapY = easeOutBack(Math.min(1, p / 0.22), 2.3) * 26 * cue.scale;
          const exitFlick = p > 0.74 ? easeInQuad((p - 0.74) / 0.26) * 14 * cue.scale : 0;
          const px = origin.x + frac * 24 * cue.spread * cue.scale;
          const py = origin.y - 10 - snapY - exitFlick;

          const shiver = reducedMotion
            ? 0
            : Math.sin(p * 44) * 0.22 * Math.exp(-Math.max(0, p - 0.08) * 5.2);
          const sq = reducedMotion ? { sx: 1, sy: 1 } : launchSquash(p, 0.36);
          const pop = springScale(p, 19, 6.8) * env.exitScale;
          const tf = affineTRSS(px, py, shiver, pop * sq.sx, pop * sq.sy);
          const s = cue.scale;
          const barD = `M 0 ${r2(-12 * s)} L 0 ${r2(1.4 * s)}`;
          emitted.push(
            {
              id: `cue-${cue.id}-al-hb-${i}`,
              kind: "path",
              surface: "none",
              transform: tf,
              attrs: { d: barD, fill: "none", stroke: paper, "stroke-width": r2(8.8 * s), "stroke-linecap": "round", opacity: r2(env.alpha * 0.94) },
            },
            {
              id: `cue-${cue.id}-al-hd-${i}`,
              kind: "ellipse",
              surface: "none",
              transform: tf,
              attrs: { cx: 0, cy: r2(9.4 * s), rx: r2(4.7 * s), ry: r2(4.7 * s), fill: paper, opacity: r2(env.alpha * 0.94) },
            },
            {
              id: `cue-${cue.id}-al-b-${i}`,
              kind: "path",
              surface: "none",
              transform: tf,
              attrs: { d: barD, fill: "none", stroke: color, "stroke-width": r2(4.4 * s), "stroke-linecap": "round", opacity: r2(env.alpha) },
            },
            {
              id: `cue-${cue.id}-al-d-${i}`,
              kind: "ellipse",
              surface: "none",
              transform: tf,
              attrs: { cx: 0, cy: r2(9.4 * s), rx: r2(2.5 * s), ry: r2(2.5 * s), fill: color, opacity: r2(env.alpha) },
            },
          );

          // Twin comic flash ticks popping beside the top of the `!` on snap-in
          if (!reducedMotion && p > 0.05 && p < 0.56) {
            const tp = (p - 0.05) / 0.51;
            const tAlpha = (tp < 0.3 ? tp / 0.3 : 1 - (tp - 0.3) / 0.7) * env.alpha;
            const spreadTick = (10 + easeOutExpo(tp) * 8) * s;
            for (const side of [-1, 1]) {
              const td = `M ${r2(side * spreadTick)} ${r2(-14 * s)} L ${r2(side * (spreadTick + 5.5 * s))} ${r2(-18.5 * s)}`;
              emitted.push(
                {
                  id: `cue-${cue.id}-alt-h-${i}-${side > 0 ? 1 : 0}`,
                  kind: "path",
                  surface: "none",
                  transform: tf,
                  attrs: { d: td, fill: "none", stroke: paper, "stroke-width": r2(4.2 * s), "stroke-linecap": "round", opacity: r2(tAlpha * 0.9) },
                },
                {
                  id: `cue-${cue.id}-alt-${i}-${side > 0 ? 1 : 0}`,
                  kind: "path",
                  surface: "none",
                  transform: tf,
                  attrs: { d: td, fill: "none", stroke: color, "stroke-width": r2(2.1 * s), "stroke-linecap": "round", opacity: r2(tAlpha) },
                },
              );
            }
          }
        }
        continue;
      }

      // ─── 8. CHECK (✓): Elastic circle stamp + progressive self-drawing checkmark + rim glints ───
      if (cue.kind === "check") {
        for (let i = 0; i < cue.count; i++) {
          const p = particleWindow(u, i, cue.count, 0.18, reducedMotion);
          const env = lifeEnvelope(p, 0.08, 0.72);
          if (env.alpha <= 0.02) continue;

          const frac = cue.count === 1 ? 0 : i / (cue.count - 1) - 0.5;
          const lift = easeOutBack(Math.min(1, p / 0.28), 1.9) * 28 * cue.scale;
          const hoverBob = reducedMotion ? 0 : Math.sin(p * Math.PI * 2.5) * 2.2 * cue.scale;
          const px = origin.x + frac * 34 * cue.spread * cue.scale;
          const py = origin.y - 12 - lift + hoverBob;

          const sq = reducedMotion ? { sx: 1, sy: 1 } : launchSquash(p, 0.24);
          const pop = springScale(p, 16, 6.2) * env.exitScale;
          const tilt = reducedMotion ? 0 : Math.sin(p * 14) * 0.08 * Math.exp(-p * 4.5);
          const tf = affineTRSS(px, py, tilt, pop * sq.sx, pop * sq.sy);
          const r = 13.5 * cue.scale;
          const drawP = reducedMotion ? 1 : easeOutCubic(clamp((p - 0.08) / 0.3, 0, 1));
          const ckD = progressiveCheckPath(r, drawP);

          emitted.push(
            {
              id: `cue-${cue.id}-ck-bg-${i}`,
              kind: "ellipse",
              surface: "none",
              transform: tf,
              attrs: {
                cx: 0,
                cy: 0,
                rx: r2(r),
                ry: r2(r),
                fill: paper,
                stroke: color,
                "stroke-width": r2(2.6 * cue.scale),
                opacity: r2(env.alpha),
              },
            },
            {
              id: `cue-${cue.id}-ck-m-${i}`,
              kind: "path",
              surface: "none",
              transform: tf,
              attrs: {
                d: ckD,
                fill: "none",
                stroke: color,
                "stroke-width": r2(2.9 * cue.scale),
                "stroke-linecap": "round",
                "stroke-linejoin": "round",
                opacity: r2(env.alpha),
              },
            },
          );

          // Tiny celebratory glints popping around the rim right as the checkmark finishes!
          if (!reducedMotion && p > 0.26 && p < 0.78) {
            const gp = (p - 0.26) / 0.52;
            const gAlpha = (gp < 0.25 ? gp / 0.25 : 1 - (gp - 0.25) / 0.75) * env.alpha;
            for (let k = 0; k < 3; k++) {
              const ang = -Math.PI * 0.8 + k * 0.85;
              const rad0 = r + (3 + easeInQuad(gp) * 8) * cue.scale;
              const rad1 = r + (6 + easeOutExpo(gp) * 11) * cue.scale;
              if (rad1 - rad0 < 0.8) continue;
              const gd = `M ${r2(px + Math.cos(ang) * rad0)} ${r2(py + Math.sin(ang) * rad0)} L ${r2(px + Math.cos(ang) * rad1)} ${r2(py + Math.sin(ang) * rad1)}`;
              emitted.push({
                id: `cue-${cue.id}-ckg-${i}-${k}`,
                kind: "path",
                surface: "none",
                attrs: {
                  d: gd,
                  fill: "none",
                  stroke: color,
                  "stroke-width": r2(2.1 * cue.scale),
                  "stroke-linecap": "round",
                  opacity: r2(gAlpha),
                },
              });
            }
          }
        }
        continue;
      }

      // ─── 9. BADGE (+10 / SNAP): Elastic arcade launch + lively damped tilt + corner glints ───
      for (let i = 0; i < cue.count; i++) {
        const p = particleWindow(u, i, cue.count, 0.2, reducedMotion);
        const env = lifeEnvelope(p, 0.08, 0.72);
        if (env.alpha <= 0.02) continue;

        const frac = cue.count === 1 ? 0 : i / (cue.count - 1) - 0.5;
        const lift = easeOutBack(Math.min(1, p / 0.3), 1.85) * 34 * cue.scale;
        const hover = reducedMotion ? 0 : Math.sin(p * Math.PI * 2.4) * 2.5 * cue.scale;
        const exitLift = p > 0.72 ? easeInQuad((p - 0.72) / 0.28) * 10 * cue.scale : 0;
        const px = origin.x + frac * 42 * cue.spread * cue.scale;
        const py = origin.y - 12 - lift - exitLift + hover;

        const tiltDir = cue.id % 2 === 0 ? 1 : -1;
        const rot = reducedMotion
          ? 0
          : Math.sin(p * 17) * 0.14 * Math.exp(-p * 4.4) * tiltDir;
        const sq = reducedMotion ? { sx: 1, sy: 1 } : launchSquash(p, 0.24);
        const pop = springScale(p, 16, 6.0) * env.exitScale;
        const tf = affineTRSS(px, py, rot, pop * sq.sx, pop * sq.sy);

        const s = cue.scale;
        const glyphH = 10.5 * s;
        const hw = Math.max(15 * s, (cue.text.length * 4.8 + 8) * s);
        const hh = 11.2 * s;
        emitted.push(
          {
            id: `cue-${cue.id}-b-sk-${i}`,
            kind: "path",
            surface: "none",
            transform: tf,
            attrs: {
              d: roundedPillPath(0, 2.8 * s, hw, hh, hh),
              fill: color,
              opacity: r2(Math.pow(env.alpha, 3) * 0.85),
            },
          },
          {
            id: `cue-${cue.id}-b-bg-${i}`,
            kind: "path",
            surface: "none",
            transform: tf,
            attrs: {
              d: roundedPillPath(0, 0, hw, hh, hh),
              fill: paper,
              stroke: color,
              "stroke-width": r2(2.3 * s),
              opacity: r2(env.alpha),
            },
          },
          {
            id: `cue-${cue.id}-b-tx-${i}`,
            kind: "path",
            surface: "none",
            transform: tf,
            attrs: {
              d: buildBadgeGlyphPath(cue.text, 0, 0, glyphH),
              fill: "none",
              stroke: color,
              "stroke-width": r2(2.1 * s),
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
              opacity: r2(env.alpha),
            },
          },
        );

        // Two crisp mini corner sparkles twinkling beside the badge!
        if (!reducedMotion && p > 0.14 && p < 0.78) {
          const gp = (p - 0.14) / 0.64;
          const gScale = Math.sin(gp * Math.PI) * 1.15;
          if (gScale > 0.08) {
            const c1 = affineTRSS(px + hw + 5 * s, py - hh + 1 * s, gp * 0.8, gScale, gScale);
            const c2 = affineTRSS(px - hw - 4 * s, py + hh * 0.5, -gp * 0.8, gScale * 0.75, gScale * 0.75);
            pushOutlineAndFill(`cue-${cue.id}-bg1-${i}`, sparklePath(5.2 * s, 0.22), c1, color, 2.4 * s, env.alpha);
            pushOutlineAndFill(`cue-${cue.id}-bg2-${i}`, sparklePath(4.2 * s, 0.22), c2, color, 2.2 * s, env.alpha);
          }
        }
      }
    }

    if (!emitted.length) return frame;
    return {
      ...frame,
      shapes: [...frame.shapes, ...emitted],
    };
  }

  snapshot() {
    return structuredClone({
      cues: this.cues,
      serial: this.serial,
    });
  }

  restore(data: ReturnType<CueTracker["snapshot"]>) {
    const clean = structuredClone(data);
    this.cues = clean.cues ?? [];
    this.serial = clean.serial ?? 0;
  }
}
