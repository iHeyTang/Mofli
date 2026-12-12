import {
  FACE_MOODS,
  NEUTRAL_FACE_TELEMETRY,
  type FaceMood,
  type FaceTelemetry,
} from "./face.js";
import {
  resolveSceneChannels,
  validateSceneChannels,
  type SceneChannels,
  type SceneRuntimeSignals,
} from "./scene-values.js";
import {
  attachmentSolidFaces,
  type AttachmentSolid,
  type AttachmentFace,
} from "./attachment-solids.js";
import {
  createMountContext,
  resolveAttachmentColor,
  type Attachment,
  type AttachmentContext,
  type AttachmentHitBox,
  type AttachmentPalette,
} from "./attachments.js";
import type { HandPoseGuide, PropStateSpec, Shape } from "./index.js";

export type AttachmentPoint = readonly [number, number, number];
export type AttachmentSphere = readonly [number, number, number, number];
type Cubic = readonly [number, number, number, number, number, number];
export type AttachmentMotion =
  | {
      kind: "sway";
      amplitude?: number;
      frequency?: number;
      phase?: number;
      lag?: number;
      pivot?: readonly [number, number];
    }
  | {
      kind: "bounce";
      amplitude?: number;
      frequency?: number;
      phase?: number;
      squash?: number;
      bend?: number;
      twitch?: number;
      pivot?: readonly [number, number];
    }
  | {
      kind: "spring";
      weight?: number;
      bend?: number;
      squash?: number;
      pivot?: readonly [number, number];
    };
export type EyeNodeRole =
  | "always"
  | "open"
  | "pupil"
  | "closed"
  | "smile"
  | "heart";

export interface EyeRigConfig {
  /**
   * Automatic blink mode for custom eyes (default "squash"):
   * - "squash": smoothly squashes Y by eye.open (zero-channel blinking for static shapes)
   * - "clip": closes eyelid opening/curtain without distorting interior pupils/highlights
   * - "none": disables automatic blink transform so authors control blinks directly
   */
  autoBlink?: "squash" | "clip" | "none";
  /** Scale eye local coordinates proportionally with rig eyeWidth / eyeHeight controls (default true). */
  autoScale?: boolean;
  /** Apply expression-driven per-eye tilt (default true). */
  autoTilt?: boolean;
  /** Max [x, y] gaze travel in mount units for role="pupil" nodes (default [0.045, 0.035]). */
  pupilRange?: readonly [number, number];
}

interface Binding {
  localTransform?: readonly [number, number, number, number, number, number];
  member?: string;
  /** When member === "both", mirrors X across right eye (default true; set false for uniform directional highlights). */
  mirrorX?: boolean;
  /** Optional semantic eye role for zero-boilerplate blink, smile, heart, and gaze pupil tracking. */
  role?: EyeNodeRole;
  /** Optional discrete FaceMood filter — node renders only when active mood is in this list. */
  moods?: readonly FaceMood[];
  /** Optional earlier closed node ID in this scene to clip this node against via an isolated <clipPath>. */
  clipTo?: string;
  /** When true, node registers a clipPath for other nodes' clipTo without rendering visibly itself. */
  clipOnly?: boolean;
  surface?: boolean;
  motion?: AttachmentMotion;
  z?: number;
  curveZ?: number;
  rotateY?: number;
  slot?: string;
  behindDepth?: number;
  fadeDepth?: readonly [number, number];
}
export interface AttachmentChainGeometry {
  kind: "chain";
  root?: AttachmentPoint;
  segments: number;
  length: number;
  width: number | readonly [number, number];
  angle?: number;
  curl?: number;
  gravity?: number;
  stiffness?: number;
  waveAmp?: number;
  waveFreq?: number;
  wavePhase?: number;
  follow?: number;
  cap?: "round" | "flat";
  depthStep?: number;
}

export interface AttachmentNodeGradient {
  kind: "linear" | "radial";
  angle?: number;
  center?: readonly [number, number];
  radius?: number;
  stops: readonly { offset: number; color: string; opacity?: number }[];
}

export type AttachmentGeometry =
  | {
      kind: "ellipse";
      cx: number;
      cy: number;
      rx: number;
      ry: number;
      z?: number;
      plane?: "xy" | "xz";
      tiltX?: number;
      tiltZ?: number;
      arc?: "front" | "back";
    }
  | {
      kind: "ellipsoid";
      center?: AttachmentPoint;
      rx: number;
      ry: number;
      rz: number;
      tiltX?: number;
      tiltY?: number;
      tiltZ?: number;
    }
  | {
      kind: "sphereHull";
      spheres: readonly AttachmentSphere[];
    }
  | {
      kind: "tube";
      points: readonly AttachmentSphere[];
    }
  | {
      kind: "sculpt";
      sections: readonly (readonly [number, number, number, number, number])[];
      baseCap?: number;
      tipCap?: number;
      part?: "silhouette" | "innerEdge" | "outerEdge";
      edgeRange?: readonly [number, number];
      side?: -1 | 1;
    }
  | {
      kind: "cylinder";
      offset?: AttachmentPoint;
      rBottom: number;
      yBottom: number;
      rTop: number;
      yTop: number;
      depthRatio?: number;
      tiltX?: number;
      tiltZ?: number;
      wave?: readonly [number, number];
      dome?: number;
      bulge?: number;
      round?: number;
      part?:
        | "silhouette"
        | "frontBand"
        | "backWall"
        | "frontWall"
        | "topRim"
        | "frontRim"
        | "backRim";
    }
  | { kind: "path"; d: string }
  | {
      kind: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      rx?: number;
    }
  | { kind: "polygon"; points: readonly AttachmentPoint[] }
  | { kind: "roundedPolygon"; points: readonly AttachmentPoint[] }
  | { kind: "polyline"; points: readonly AttachmentPoint[]; closed?: boolean }
  | {
      kind: "bridge";
      from: { member?: string; point: AttachmentPoint };
      to: { member?: string; point: AttachmentPoint };
      arch?: number;
      depth?: number;
    }
  | {
      kind: "cubic";
      start: readonly [number, number];
      segments: readonly Cubic[];
    }
  | AttachmentChainGeometry;
export interface AttachmentNodeAttrs {
  fill?: string;
  "fill-rule"?: "nonzero" | "evenodd";
  stroke?: string;
  "stroke-width"?: number;
  "stroke-linecap"?: "butt" | "round" | "square";
  "stroke-linejoin"?: "miter" | "round" | "bevel";
  "stroke-dasharray"?: string | readonly number[];
  "stroke-dashoffset"?: number;
  opacity?: number;
}
export interface AttachmentNode extends Binding {
  id: string;
  geometry: AttachmentGeometry;
  attrs: AttachmentNodeAttrs;
  /** Optional local linear or radial gradient fill scoped to this node's projected bounds. */
  gradient?: AttachmentNodeGradient;
}
export interface AttachmentMesh {
  kind: "mesh";
  id: string;
  faces: readonly (AttachmentFace | AttachmentSolid)[];
  cull?: "negative" | "positive";
  seamWidth?: number;
}
export interface AttachmentScene extends SceneChannels {
  version: 1;
  nodes: readonly (AttachmentNode | AttachmentMesh)[];
}
export interface AttachmentSceneInput {
  time: number;
  parameters: Readonly<Record<string, number>>;
}
export interface AttachmentDefinition {
  version?: 1;
  id: string;
  name?: string;
  mount: string;
  slot: string;
  parameters?: Attachment["parameters"];
  /** Uniform authored geometry scale, applied before mount projection. */
  scaleParameter?: string;
  /** Optional upward offset (along -down in mount space), applied after scaling. */
  liftParameter?: string;
  space?: "projected" | "flat";
  /** Optional fallback color for semantic `"accent"` tokens when no per-instance color override is provided. */
  defaultColor?: string;
  /** When true (default for mount "face.eyes"), suppresses the rig's native eyes while worn. */
  replacesEyes?: boolean;
  /** Optional declarative eye-rigging options for custom eye attachments. */
  eyeRig?: EyeRigConfig;
  /** Optional declarative hand placement & interaction zones for rigs with articulated hands. */
  handGuide?: HandPoseGuide;
  /** Optional declarative interactive states supported by this prop. */
  states?: readonly PropStateSpec[];
  /** Optional mount-local clickable hit region. */
  hitArea?: AttachmentHitBox;
  scene: AttachmentScene | ((input: AttachmentSceneInput) => AttachmentScene);
}

/** Pure JSON serializable accessory, custom eye, or interactive prop definition (zero executable code). */
export interface DeclarativeAttachmentData {
  version: 1;
  id: string;
  name?: string;
  mount: string;
  slot: string;
  parameters?: Record<string, { min: number; max: number; default: number }>;
  scaleParameter?: string;
  liftParameter?: string;
  space?: "projected" | "flat";
  defaultColor?: string;
  replacesEyes?: boolean;
  eyeRig?: EyeRigConfig;
  handGuide?: HandPoseGuide;
  states?: PropStateSpec[];
  hitArea?: AttachmentHitBox;
  scene: AttachmentScene;
}

const oval = (
  x: number,
  y: number,
  rx: number,
  ry: number,
  z = 0,
  plane: "xy" | "xz" = "xy",
  tiltX = 0,
  tiltZ = 0,
): AttachmentPoint[] => {
  if (plane !== "xy" && plane !== "xz")
    throw new Error("Invalid ellipse plane");
  if (!Number.isFinite(tiltX) || !Number.isFinite(tiltZ))
    throw new Error("Invalid ellipse tilt");
  if (plane === "xz") {
    const cx = Math.cos(tiltX),
      sx = Math.sin(tiltX),
      cz = Math.cos(tiltZ),
      sz = Math.sin(tiltZ);
    const ux = cz,
      uy = cx * sz,
      uz = -sx * sz;
    const wy = sx,
      wz = cx;
    return Array.from({ length: 48 }, (_, i) => {
      const t = (i * Math.PI * 2) / 48,
        c = rx * Math.cos(t),
        s = ry * Math.sin(t);
      return [x + c * ux, y + c * uy + s * wy, z + c * uz + s * wz];
    });
  }
  return Array.from({ length: 32 }, (_, i) => {
    const t = (i * Math.PI) / 16;
    return [x + rx * Math.cos(t), y + ry * Math.sin(t), z];
  });
};
function cubic(
  start: readonly [number, number],
  segments: readonly Cubic[],
): AttachmentPoint[] {
  const points: AttachmentPoint[] = [[...start, 0]];
  let [x, y] = start;
  for (const [a, b, c, d, e, f] of segments) {
    for (let i = 1; i <= 20; i++) {
      const t = i / 20,
        u = 1 - t;
      points.push([
        u * u * u * x + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * e,
        u * u * u * y + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * f,
        0,
      ]);
    }
    x = e;
    y = f;
  }
  return points;
}
/** Explicit supported SVG subset. Reject unsupported commands rather than silently distort them. */
function pathPoints(d: string): { points: AttachmentPoint[]; closed: boolean } {
  const tokens =
    d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g) ?? [];
  if (
    d.replace(
      /[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?|[\s,]/g,
      "",
    )
  )
    throw new Error("Invalid attachment path");
  let at = 0,
    x = 0,
    y = 0,
    closed = false;
  const points: AttachmentPoint[] = [];
  const number = () => {
    const value = Number(tokens[at++]);
    if (!Number.isFinite(value))
      throw new Error("Invalid attachment path coordinate");
    return value;
  };
  while (at < tokens.length) {
    const cmd = tokens[at++];
    if ((cmd === "M" && points.length) || (cmd !== "M" && !points.length))
      throw new Error("Attachment path requires one initial M");
    if (cmd === "M" || cmd === "L") {
      x = number();
      y = number();
      points.push([x, y, 0]);
    } else if (cmd === "C") {
      const segment = [
        number(),
        number(),
        number(),
        number(),
        number(),
        number(),
      ] as const;
      points.push(...cubic([x, y], [segment]).slice(1));
      x = segment[4];
      y = segment[5];
    } else if (cmd === "Q") {
      const a = number(),
        b = number(),
        c = number(),
        e = number();
      points.push(
        ...cubic(
          [x, y],
          [
            [
              x + (2 * (a - x)) / 3,
              y + (2 * (b - y)) / 3,
              c + (2 * (a - c)) / 3,
              e + (2 * (b - e)) / 3,
              c,
              e,
            ],
          ],
        ).slice(1),
      );
      x = c;
      y = e;
    } else if (cmd === "Z") {
      if (at !== tokens.length)
        throw new Error("Use separate nodes for attachment subpaths");
      closed = true;
    } else
      throw new Error(
        `Unsupported attachment path command: ${cmd}; use absolute M/L/Q/C/Z`,
      );
  }
  return { points, closed };
}
function geometryPoints(
  g: Exclude<
    AttachmentGeometry,
    | { kind: "bridge" }
    | { kind: "cylinder" }
    | { kind: "ellipsoid" }
    | { kind: "sphereHull" }
    | { kind: "tube" }
    | { kind: "sculpt" }
    | { kind: "chain" }
  >,
): { points: readonly AttachmentPoint[]; closed: boolean } {
  switch (g.kind) {
    case "ellipse":
      return {
        points: oval(
          g.cx,
          g.cy,
          g.rx,
          g.ry,
          g.z,
          g.plane,
          g.tiltX,
          g.tiltZ,
        ),
        closed: true,
      };
    case "path":
      return pathPoints(g.d);
    case "rect": {
      const { x, y, width: w, height: h } = g,
        r = Math.min(g.rx ?? 0, w / 2, h / 2);
      return pathPoints(
        `M ${x + r} ${y} L ${x + w - r} ${y} Q ${x + w} ${y} ${x + w} ${y + r} L ${x + w} ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} L ${x + r} ${y + h} Q ${x} ${y + h} ${x} ${y + h - r} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} Z`,
      );
    }
    case "polygon":
      return { points: g.points, closed: true };
    case "polyline":
      return { points: g.points, closed: Boolean(g.closed) };
    case "cubic":
      return { points: cubic(g.start, g.segments), closed: true };
    case "roundedPolygon": {
      const pts = g.points,
        result: AttachmentPoint[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[(i + pts.length - 1) % pts.length]!,
          b = pts[i]!,
          c = pts[(i + 1) % pts.length]!;
        for (let j = 0; j < 8; j++) {
          const t = j / 8;
          result.push(
            [0, 1, 2].map(
              (k) =>
                ((1 - t) ** 2 * (a[k]! + b[k]!)) / 2 +
                2 * (1 - t) * t * b[k]! +
                (t * t * (b[k]! + c[k]!)) / 2,
            ) as unknown as AttachmentPoint,
          );
        }
      }
      return { points: result, closed: true };
    }
  }
}
function animate(
  p: AttachmentPoint,
  m: AttachmentMotion | undefined,
  ctx: AttachmentContext,
  member?: string,
): AttachmentPoint {
  if (!m) return p;
  const [px, py] = m.pivot ?? [0, 0],
    dx = p[0] - px,
    dy = p[1] - py,
    z = p[2];
  const dyn = ctx.dynamics?.(member);
  const sprX = dyn?.swayX ?? 0;
  const sprY = dyn?.swayY ?? 0;
  const sprTwist = dyn?.twist ?? 0;
  const sprSquash = dyn?.squash ?? 0;
  if (m.kind === "spring") {
    const weight = Math.max(0.1, Math.min(2.5, m.weight ?? 1));
    const sq = Math.max(-0.35, Math.min(0.35, sprSquash * (m.squash ?? 0.65) * weight));
    const sy = 1 + sq,
      sx = 1 / (1 + sq * 0.82);
    const rx = dx * sx,
      ry = dy * sy,
      r = Math.hypot(rx, ry);
    const bend = (m.bend ?? 0.32) * weight;
    const theta = sprTwist * 0.55 * weight + r * bend * sprX;
    const c = Math.cos(theta),
      s = Math.sin(theta);
    return [
      px + rx * c - ry * s + r * 0.14 * weight * sprX,
      py + rx * s + ry * c + r * 0.12 * weight * sprY,
      z,
    ];
  }
  const phase = m.phase ?? (member === "right" ? 1.3 : 0.25),
    t = ctx.time;
  const origin = ctx.project([0, 0, 0], member),
    up = ctx.project([0, -1, 0], member);
  const roll = Math.atan2(up.x - origin.x, origin.y - up.y);
  if (m.kind === "bounce") {
    const w = m.frequency ?? 1.65;
    const base = Math.sin(t * w + phase);
    const lag = Math.sin(t * w + phase - 0.85);
    const twitchAmp = m.twitch ?? 0;
    let twitchAngle = 0,
      twitchSquash = 0,
      twitchBend = 0;
    if (twitchAmp !== 0) {
      const period = 4.4,
        win = 0.78,
        offset =
          m.phase !== undefined ? m.phase : member === "right" ? 3.25 : 1.25;
      const u = (((t - offset) % period) + period) % period;
      if (u < win) {
        const env =
          Math.min(1, u / 0.055) *
          Math.exp(-u * 4.2) *
          Math.max(0, 1 - u / win);
        const dir = member === "right" ? -1 : 1;
        twitchAngle = dir * twitchAmp * env * Math.sin(u * 24);
        twitchSquash = twitchAmp * 0.55 * env * Math.cos(u * 24);
        twitchBend = dir * twitchAmp * 2.2 * env * Math.sin(u * 24 - 0.75);
      }
    }
    const rawSq =
      (m.squash ?? 0) * Math.sin(t * w + phase + 0.35) +
      twitchSquash +
      sprSquash * 0.55;
    const sq = Math.max(-0.36, Math.min(0.36, rawSq));
    const sy = 1 + sq,
      sx = 1 / (1 + sq * 0.82);
    const rx = dx * sx,
      ry = dy * sy,
      r = Math.hypot(rx, ry);
    const baseAngle =
      -roll * 0.38 +
      (m.amplitude ?? 0.04) * base +
      twitchAngle +
      sprTwist * 0.36 +
      sprX * 0.22;
    const theta =
      baseAngle +
      r *
        (m.bend ?? 0.14) *
        (lag - roll * 0.35 + twitchBend + sprX * 1.45 + sprTwist * 0.6);
    const c = Math.cos(theta),
      s = Math.sin(theta);
    return [
      px + rx * c - ry * s,
      py + rx * s + ry * c + r * 0.08 * sprY,
      z,
    ];
  }
  const angle =
    -roll * 0.35 +
    (m.amplitude ?? 0.14) * Math.sin(t * (m.frequency ?? 2.15) + phase) +
    0.045 * Math.sin(t * 3.7 + phase) +
    sprX * 0.42 +
    sprTwist * 0.48;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return [
    px +
      dx * c -
      dy * s +
      Math.max(0, dy) ** 2 *
        ((m.lag ?? 0.2) * Math.sin(t * (m.frequency ?? 2.15) + phase - 1.2) +
          sprX * 0.55),
    py + dx * s + dy * c + Math.max(0, dy) * sprY * 0.14,
    z,
  ];
}
const path = (points: readonly { x: number; y: number }[], closed = true) =>
  points
    .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(3)} ${p.y.toFixed(3)}`)
    .join(" ") + (closed ? " Z" : "");
const defaultPalette: AttachmentPalette = { ink: "#181a17", paper: "#f9f9f6" };
const resolveColor = (
  value: string,
  palette: AttachmentPalette,
): string => String(resolveAttachmentColor(value, palette) ?? value);
function unitScale(ctx: AttachmentContext, member?: string): number {
  const o = ctx.project([0, 0, 0], member),
    rx = ctx.project([1, 0, 0], member),
    dy = ctx.project([0, 1, 0], member),
    fz = ctx.project([0, 0, 1], member);
  const sum =
    (rx.x - o.x) ** 2 +
    (rx.y - o.y) ** 2 +
    (dy.x - o.x) ** 2 +
    (dy.y - o.y) ** 2 +
    (fz.x - o.x) ** 2 +
    (fz.y - o.y) ** 2;
  return Math.sqrt(sum / 2);
}
const DASHARRAY_RE = /^\s*\d+(?:\.\d+)?(?:\s*[,\s]\s*\d+(?:\.\d+)?){0,15}\s*$/;

function resolveNodeAttrs(
  attrs: AttachmentNodeAttrs,
  palette: AttachmentPalette,
  strokeScale = 1,
): Record<string, string | number> {
  if (attrs.fill === undefined && attrs.stroke === undefined)
    throw new Error("Attachment node requires fill or stroke");
  if (
    attrs.opacity !== undefined &&
    (!Number.isFinite(attrs.opacity) || attrs.opacity < 0 || attrs.opacity > 1)
  )
    throw new Error("Invalid scene opacity");
  if (
    attrs["stroke-width"] !== undefined &&
    (!Number.isFinite(attrs["stroke-width"]) || attrs["stroke-width"] < 0)
  )
    throw new Error("Invalid scene stroke width");
  if (
    attrs["stroke-linecap"] !== undefined &&
    !["butt", "round", "square"].includes(attrs["stroke-linecap"])
  )
    throw new Error("Invalid scene stroke linecap");
  if (
    attrs["stroke-linejoin"] !== undefined &&
    !["miter", "round", "bevel"].includes(attrs["stroke-linejoin"])
  )
    throw new Error("Invalid scene stroke linejoin");
  if (
    attrs["fill-rule"] !== undefined &&
    attrs["fill-rule"] !== "nonzero" &&
    attrs["fill-rule"] !== "evenodd"
  )
    throw new Error("Invalid scene fill-rule");
  if (attrs["stroke-dasharray"] !== undefined) {
    const rawDash = attrs["stroke-dasharray"];
    const validDash =
      typeof rawDash === "string"
        ? DASHARRAY_RE.test(rawDash)
        : Array.isArray(rawDash) &&
          rawDash.length > 0 &&
          rawDash.length <= 12 &&
          rawDash.every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0);
    if (!validDash) throw new Error("Invalid scene stroke-dasharray");
  }
  if (
    attrs["stroke-dashoffset"] !== undefined &&
    !Number.isFinite(attrs["stroke-dashoffset"])
  )
    throw new Error("Invalid scene stroke-dashoffset");
  const out: Record<string, string | number> = {
    fill:
      attrs.fill !== undefined ? resolveColor(attrs.fill, palette) : "none",
    "stroke-linejoin": attrs["stroke-linejoin"] ?? "round",
  };
  if (attrs["fill-rule"] !== undefined) out["fill-rule"] = attrs["fill-rule"];
  if (attrs.stroke !== undefined)
    out.stroke = resolveColor(attrs.stroke, palette);
  if (attrs["stroke-width"] !== undefined)
    out["stroke-width"] = Number((attrs["stroke-width"] * strokeScale).toFixed(3));
  if (attrs["stroke-linecap"] !== undefined)
    out["stroke-linecap"] = attrs["stroke-linecap"];
  if (attrs["stroke-dasharray"] !== undefined) {
    const rawDash = attrs["stroke-dasharray"];
    const nums = (
      typeof rawDash === "string" ? rawDash.trim().split(/[\s,]+/).map(Number) : rawDash
    ).map((n) => Number((n * strokeScale).toFixed(3)));
    out["stroke-dasharray"] = nums.join(" ");
  }
  if (attrs["stroke-dashoffset"] !== undefined) {
    out["stroke-dashoffset"] = Number(
      (attrs["stroke-dashoffset"] * strokeScale).toFixed(3),
    );
  }
  if (attrs.opacity !== undefined) out.opacity = attrs.opacity;
  return out;
}

/**
 * Pure deterministic solver for declarative multi-segment flexible bone chains (tails, drooping ears,
 * ribbons, antennae). Returns local 3D ribbon outline points ready for mount projection.
 */
export function solveBoneChainRibbon(
  g: AttachmentChainGeometry,
  time: number,
  dynamics?: { swayX: number; swayY: number; twist: number; squash: number },
  options?: { flipX?: boolean; phaseOffset?: number },
): { spine: AttachmentPoint[]; outline: AttachmentPoint[] } {
  const segs = Math.round(g.segments);
  if (
    !Number.isInteger(segs) ||
    segs < 2 ||
    segs > 8 ||
    !Number.isFinite(g.length) ||
    g.length <= 0.02 ||
    g.length > 3
  ) {
    throw new Error("Invalid chain geometry segments or length");
  }
  const root = g.root ?? [0, 0, 0];
  if (root.length !== 3 || !root.every(Number.isFinite)) {
    throw new Error("Invalid chain root");
  }
  const [w0, w1] = Array.isArray(g.width) ? g.width : [g.width, g.width];
  if (
    !Number.isFinite(w0) ||
    !Number.isFinite(w1) ||
    w0 <= 0.002 ||
    w1 <= 0.002 ||
    w0 > 0.6 ||
    w1 > 0.6
  ) {
    throw new Error("Invalid chain width");
  }
  const baseAngle = g.angle ?? Math.PI * 0.5;
  const curl = g.curl ?? 0;
  const gravity = g.gravity ?? 0;
  const stiffness = Math.max(0.08, Math.min(1, g.stiffness ?? 0.45));
  const waveAmp = g.waveAmp ?? 0.16;
  const waveFreq = g.waveFreq ?? 2.6;
  const wavePhase = g.wavePhase ?? 0.72;
  const follow = g.follow ?? 1;
  const depthStep = g.depthStep ?? 0;
  if (
    ![baseAngle, curl, gravity, stiffness, waveAmp, waveFreq, wavePhase, follow, depthStep].every(
      Number.isFinite,
    )
  ) {
    throw new Error("Nonfinite chain parameter");
  }

  const flip = Boolean(options?.flipX);
  const phaseOff = options?.phaseOffset ?? 0;
  const sx = dynamics?.swayX ?? 0;
  const sy = dynamics?.swayY ?? 0;
  const twist = dynamics?.twist ?? 0;
  const squash = dynamics?.squash ?? 0;

  const rx = flip ? -root[0] : root[0];
  let curAngle = flip ? Math.PI - baseAngle : baseAngle;
  const curlDir = flip ? -curl : curl;
  const segLen = (g.length / segs) * (1 + Math.max(-0.15, Math.min(0.15, squash * 0.12)));

  const spine: AttachmentPoint[] = [[rx, root[1], root[2]]];
  for (let i = 0; i < segs; i++) {
    const u = (i + 1) / segs;
    const flex = Math.pow(u, 1.3) / Math.max(0.18, stiffness);
    const wave =
      waveAmp * Math.sin(time * waveFreq - i * wavePhase + phaseOff) * Math.min(2.2, flex * 0.65);
    const perpX = -Math.sin(curAngle);
    const perpY = Math.cos(curAngle);
    const inertial =
      follow *
      Math.min(2.4, flex * 0.6) *
      ((perpX * sx + perpY * sy) * 0.62 + twist * 0.35);
    const gravBend =
      gravity * Math.min(2.0, flex * 0.5) * Math.cos(curAngle) * 0.28;
    const delta = Math.max(-1.1, Math.min(1.1, curlDir + wave + inertial + gravBend));
    curAngle += delta;
    const prev = spine[spine.length - 1]!;
    spine.push([
      prev[0] + Math.cos(curAngle) * segLen,
      prev[1] + Math.sin(curAngle) * segLen,
      prev[2] + depthStep / segs,
    ]);
  }

  // Subdivide spine with Catmull-Rom interpolation for silky organic silhouettes
  const dense: AttachmentPoint[] = [];
  const sub = 3;
  for (let i = 0; i < spine.length - 1; i++) {
    const p0 = spine[Math.max(0, i - 1)]!;
    const p1 = spine[i]!;
    const p2 = spine[i + 1]!;
    const p3 = spine[Math.min(spine.length - 1, i + 2)]!;
    const steps = i === spine.length - 2 ? sub : sub - 1;
    for (let s = 0; s <= steps; s++) {
      const t = s / sub;
      const t2 = t * t;
      const t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number) =>
        0.5 *
        (2 * b +
          (-a + c) * t +
          (2 * a - 5 * b + 4 * c - d) * t2 +
          (-a + 3 * b - 3 * c + d) * t3);
      dense.push([
        cr(p0[0], p1[0], p2[0], p3[0]),
        cr(p0[1], p1[1], p2[1], p3[1]),
        cr(p0[2], p1[2], p2[2], p3[2]),
      ]);
    }
  }

  const rightRail: AttachmentPoint[] = [];
  const leftRail: AttachmentPoint[] = [];
  const lastIdx = dense.length - 1;
  for (let i = 0; i <= lastIdx; i++) {
    const prev = dense[Math.max(0, i - 1)]!;
    const next = dense[Math.min(lastIdx, i + 1)]!;
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;
    const u = i / Math.max(1, lastIdx);
    const r = w0 + (w1 - w0) * u;
    const pt = dense[i]!;
    rightRail.push([pt[0] + nx * r, pt[1] + ny * r, pt[2]]);
    leftRail.push([pt[0] - nx * r, pt[1] - ny * r, pt[2]]);
  }

  const outline: AttachmentPoint[] = [...rightRail];
  const roundCap = g.cap !== "flat";
  if (roundCap) {
    const tip = dense[lastIdx]!;
    const prevTip = dense[Math.max(0, lastIdx - 1)]!;
    const tipAng = Math.atan2(tip[1] - prevTip[1], tip[0] - prevTip[0]);
    for (let k = 1; k <= 4; k++) {
      const a = tipAng + Math.PI * 0.5 - (Math.PI * k) / 5;
      outline.push([tip[0] + Math.cos(a) * w1, tip[1] + Math.sin(a) * w1, tip[2]]);
    }
  }
  for (let i = leftRail.length - 1; i >= 0; i--) {
    outline.push(leftRail[i]!);
  }
  if (roundCap) {
    const base = dense[0]!;
    const nextBase = dense[Math.min(lastIdx, 1)]!;
    const baseAng = Math.atan2(nextBase[1] - base[1], nextBase[0] - base[0]);
    for (let k = 1; k <= 4; k++) {
      const a = baseAng - Math.PI * 0.5 - (Math.PI * k) / 5;
      outline.push([base[0] + Math.cos(a) * w0, base[1] + Math.sin(a) * w0, base[2]]);
    }
  }
  return { spine, outline };
}
function ellipsoidPoints(
  g: Extract<AttachmentGeometry, { kind: "ellipsoid" }>,
  ctx: AttachmentContext,
  scale: number,
  member?: string,
  motion?: AttachmentMotion,
): { points: { x: number; y: number }[]; depth: number } {
  const c = g.center ?? [0, 0, 0];
  const tx = g.tiltX ?? 0,
    ty = g.tiltY ?? 0,
    tz = g.tiltZ ?? 0;
  if (
    c.length !== 3 ||
    !c.every(Number.isFinite) ||
    !Number.isFinite(g.rx) ||
    !Number.isFinite(g.ry) ||
    !Number.isFinite(g.rz) ||
    g.rx <= 0 ||
    g.ry <= 0 ||
    g.rz <= 0 ||
    !Number.isFinite(tx) ||
    !Number.isFinite(ty) ||
    !Number.isFinite(tz)
  )
    throw new Error("Invalid ellipsoid geometry");
  const rot = ([x, y, z]: AttachmentPoint): AttachmentPoint => {
    const cx = Math.cos(tx),
      sx = Math.sin(tx);
    const y1 = y * cx - z * sx,
      z1 = y * sx + z * cx;
    const cy = Math.cos(ty),
      sy = Math.sin(ty);
    const x2 = x * cy + z1 * sy,
      z2 = -x * sy + z1 * cy;
    const cz = Math.cos(tz),
      sz = Math.sin(tz);
    return [x2 * cz - y1 * sz, x2 * sz + y1 * cz, z2];
  };
  const proj = (p: AttachmentPoint) => {
    const a = animate(p, motion, ctx, member);
    return ctx.project([a[0] * scale, a[1] * scale, a[2] * scale], member);
  };
  const base = proj(c);
  const U = rot([g.rx, 0, 0]),
    V = rot([0, g.ry, 0]),
    W = rot([0, 0, g.rz]);
  const pU = proj([c[0] + U[0], c[1] + U[1], c[2] + U[2]]);
  const pV = proj([c[0] + V[0], c[1] + V[1], c[2] + V[2]]);
  const pW = proj([c[0] + W[0], c[1] + W[1], c[2] + W[2]]);
  const ux = pU.x - base.x,
    uy = pU.y - base.y;
  const vx = pV.x - base.x,
    vy = pV.y - base.y;
  const wx = pW.x - base.x,
    wy = pW.y - base.y;
  const a = ux * ux + vx * vx + wx * wx;
  const b = ux * uy + vx * vy + wx * wy;
  const d = uy * uy + vy * vy + wy * wy;
  const tr = a + d,
    disc = Math.hypot(a - d, 2 * b);
  const r1 = Math.sqrt(Math.max(0, (tr + disc) / 2));
  const r2 = Math.sqrt(Math.max(0, (tr - disc) / 2));
  const phi = 0.5 * Math.atan2(2 * b, a - d);
  const cp = Math.cos(phi),
    sp = Math.sin(phi);
  const points = Array.from({ length: 48 }, (_, i) => {
    const t = (i * Math.PI * 2) / 48;
    const lx = r1 * Math.cos(t),
      ly = r2 * Math.sin(t);
    return {
      x: base.x + lx * cp - ly * sp,
      y: base.y + lx * sp + ly * cp,
    };
  });
  return { points, depth: base.depth };
}
function sphereHullPoints(
  g: Extract<AttachmentGeometry, { kind: "sphereHull" }>,
  ctx: AttachmentContext,
  scale: number,
  member?: string,
  motion?: AttachmentMotion,
): { points: { x: number; y: number }[]; depth: number } {
  if (
    !Array.isArray(g.spheres) ||
    g.spheres.length < 1 ||
    g.spheres.some(
      (s) => s.length !== 4 || !s.every(Number.isFinite) || s[3] <= 0,
    )
  )
    throw new Error("Invalid sphereHull geometry");
  const rScale = unitScale(ctx, member) * scale;
  const circles = g.spheres.map(([x, y, z, r]) => {
    const a = animate([x, y, z], motion, ctx, member);
    const p = ctx.project([a[0] * scale, a[1] * scale, a[2] * scale], member);
    return { x: p.x, y: p.y, r: r * rScale, depth: p.depth };
  });
  const depth =
    circles.reduce((s, c) => s + c.depth, 0) / circles.length;
  const pt = (c: { x: number; y: number; r: number }, t: number) => ({
    x: c.x + c.r * Math.cos(t),
    y: c.y + c.r * Math.sin(t),
  });
  if (circles.length === 1) {
    return {
      points: Array.from({ length: 48 }, (_, i) =>
        pt(circles[0]!, (i * Math.PI * 2) / 48),
      ),
      depth,
    };
  }
  const M = 128,
    TAU = Math.PI * 2;
  const winners = Array.from({ length: M }, (_, i) => {
    const t = (i * TAU) / M,
      ct = Math.cos(t),
      st = Math.sin(t);
    let best = 0,
      bestVal = -Infinity;
    for (let k = 0; k < circles.length; k++) {
      const c = circles[k]!;
      const val = c.x * ct + c.y * st + c.r;
      if (val > bestVal) {
        bestVal = val;
        best = k;
      }
    }
    return best;
  });
  const splitAngle = (
    c1: { x: number; y: number; r: number },
    c2: { x: number; y: number; r: number },
    a0: number,
    a1: number,
  ) => {
    const dx = c2.x - c1.x,
      dy = c2.y - c1.y,
      D = Math.hypot(dx, dy);
    const mid = (a0 + a1) / 2;
    if (D < 1e-7) return mid;
    const cosVal = Math.max(-1, Math.min(1, (c1.r - c2.r) / D));
    const phi = Math.atan2(dy, dx),
      delta = Math.acos(cosVal);
    const norm = (a: number) => a + TAU * Math.round((mid - a) / TAU);
    const rA = norm(phi + delta),
      rB = norm(phi - delta);
    return Math.abs(rA - mid) <= Math.abs(rB - mid) ? rA : rB;
  };
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i < M; i++) {
    const prev = (i - 1 + M) % M;
    const kPrev = winners[prev]!,
      kCur = winners[i]!;
    if (kCur !== kPrev) {
      const a0 = (prev * TAU) / M;
      const a1 = i === 0 ? TAU : (i * TAU) / M;
      const tSplit = splitAngle(circles[kPrev]!, circles[kCur]!, a0, a1);
      points.push(pt(circles[kPrev]!, tSplit));
      points.push(pt(circles[kCur]!, tSplit));
    }
    points.push(pt(circles[kCur]!, (i * TAU) / M));
  }
  return { points, depth };
}
function tubePoints(
  g: Extract<AttachmentGeometry, { kind: "tube" }>,
  ctx: AttachmentContext,
  scale: number,
  member?: string,
  motion?: AttachmentMotion,
): { points: { x: number; y: number }[]; depth: number } {
  if (
    !Array.isArray(g.points) ||
    g.points.length < 2 ||
    g.points.some(
      (s) => s.length !== 4 || !s.every(Number.isFinite) || s[3] <= 0,
    )
  )
    throw new Error("Invalid tube geometry");
  const src = g.points;
  const catmull = (p0: number, p1: number, p2: number, p3: number, t: number) => {
    const t2 = t * t,
      t3 = t2 * t;
    return (
      0.5 *
      (2 * p1 +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
    );
  };
  const segSteps = src.length === 2 ? 12 : 10;
  const sampled: AttachmentSphere[] = [];
  for (let i = 0; i < src.length - 1; i++) {
    const p0 = src[Math.max(0, i - 1)]!,
      p1 = src[i]!,
      p2 = src[i + 1]!,
      p3 = src[Math.min(src.length - 1, i + 2)]!;
    const start = i === 0 ? 0 : 1;
    for (let j = start; j <= segSteps; j++) {
      const t = j / segSteps;
      if (src.length === 2) {
        sampled.push([
          p1[0] + (p2[0] - p1[0]) * t,
          p1[1] + (p2[1] - p1[1]) * t,
          p1[2] + (p2[2] - p1[2]) * t,
          p1[3] + (p2[3] - p1[3]) * t,
        ]);
      } else {
        sampled.push([
          catmull(p0[0], p1[0], p2[0], p3[0], t),
          catmull(p0[1], p1[1], p2[1], p3[1], t),
          catmull(p0[2], p1[2], p2[2], p3[2], t),
          Math.max(0.002, catmull(p0[3], p1[3], p2[3], p3[3], t)),
        ]);
      }
    }
  }
  const rScale = unitScale(ctx, member) * scale;
  const raw = sampled.map(([x, y, z, r]) => {
    const a = animate([x, y, z], motion, ctx, member);
    const p = ctx.project([a[0] * scale, a[1] * scale, a[2] * scale], member);
    return { x: p.x, y: p.y, r: r * rScale, depth: p.depth };
  });
  const depth = raw.reduce((s, c) => s + c.depth, 0) / raw.length;
  const circles: { x: number; y: number; r: number }[] = [];
  for (const c of raw) {
    let swallowed = false;
    while (circles.length > 0) {
      const prev = circles[circles.length - 1]!;
      const d = Math.hypot(c.x - prev.x, c.y - prev.y);
      if (d + c.r <= prev.r + 1e-4) {
        swallowed = true;
        break;
      }
      if (d + prev.r <= c.r + 1e-4) {
        circles.pop();
        continue;
      }
      break;
    }
    if (!swallowed) circles.push({ x: c.x, y: c.y, r: c.r });
  }
  const pt = (c: { x: number; y: number; r: number }, t: number) => ({
    x: c.x + c.r * Math.cos(t),
    y: c.y + c.r * Math.sin(t),
  });
  if (circles.length <= 1) {
    const c = circles[0] ?? raw[0]!;
    return {
      points: Array.from({ length: 48 }, (_, i) =>
        pt(c, (i * Math.PI * 2) / 48),
      ),
      depth,
    };
  }
  const wrapPi = (a: number) => {
    let r = (a + Math.PI) % (Math.PI * 2);
    if (r < 0) r += Math.PI * 2;
    return r - Math.PI;
  };
  const arcCW = (
    c: { x: number; y: number; r: number },
    a0: number,
    a1: number,
    steps: number,
  ) => {
    let diff = a1 - a0;
    while (diff > 0) diff -= Math.PI * 2;
    while (diff <= -Math.PI * 2) diff += Math.PI * 2;
    return Array.from({ length: steps + 1 }, (_, i) =>
      pt(c, a0 + (diff * i) / steps),
    );
  };
  const segs = Array.from({ length: circles.length - 1 }, (_, i) => {
    const c0 = circles[i]!,
      c1 = circles[i + 1]!;
    const dx = c1.x - c0.x,
      dy = c1.y - c0.y,
      D = Math.max(1e-6, Math.hypot(dx, dy));
    const phi = Math.atan2(dy, dx);
    const alpha = Math.acos(Math.max(-1, Math.min(1, (c0.r - c1.r) / D)));
    return { c0, c1, aL: phi + alpha, aR: phi - alpha };
  });
  const out: { x: number; y: number }[] = [];
  // Left side forward
  out.push(pt(segs[0]!.c0, segs[0]!.aL));
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i]!;
    out.push(pt(s.c1, s.aL));
    if (i < segs.length - 1) {
      const next = segs[i + 1]!;
      const d = wrapPi(next.aL - s.aL);
      if (d < -0.05) {
        const steps = Math.max(2, Math.ceil(Math.abs(d) / 0.18));
        out.push(...arcCW(s.c1, s.aL, next.aL, steps).slice(1));
      } else {
        const pA = pt(s.c1, s.aL),
          pB = pt(s.c1, next.aL);
        out[out.length - 1] = { x: (pA.x + pB.x) / 2, y: (pA.y + pB.y) / 2 };
      }
    }
  }
  // End cap (CW from aL through phi to aR)
  const last = segs[segs.length - 1]!;
  out.push(...arcCW(last.c1, last.aL, last.aR, 16).slice(1));
  // Right side backward
  for (let i = segs.length - 1; i >= 0; i--) {
    const s = segs[i]!;
    out.push(pt(s.c0, s.aR));
    if (i > 0) {
      const prev = segs[i - 1]!;
      const d = wrapPi(prev.aR - s.aR);
      if (d < -0.05) {
        const steps = Math.max(2, Math.ceil(Math.abs(d) / 0.18));
        out.push(...arcCW(s.c0, s.aR, prev.aR, steps).slice(1));
      } else {
        const pA = pt(s.c0, s.aR),
          pB = pt(s.c0, prev.aR);
        out[out.length - 1] = { x: (pA.x + pB.x) / 2, y: (pA.y + pB.y) / 2 };
      }
    }
  }
  // Start cap (CW from aR through phi+pi to aL)
  const first = segs[0]!;
  out.push(...arcCW(first.c0, first.aR, first.aL, 16).slice(1, -1));
  return { points: out, depth };
}
function sculptPoints(
  g: Extract<AttachmentGeometry, { kind: "sculpt" }>,
  ctx: AttachmentContext,
  scale: number,
  member?: string,
  motion?: AttachmentMotion,
): { points: { x: number; y: number }[]; closed: boolean; depth: number; opacity: number } {
  const src = g.sections;
  const baseCap = g.baseCap ?? 1;
  const tipCap = g.tipCap ?? 1;
  const part = g.part ?? "silhouette";
  const edgeRange = g.edgeRange ?? ([0.22, 0.96] as const);
  const side = g.side ?? (member === "left" ? -1 : 1);
  if (
    !Array.isArray(src) ||
    src.length < 2 ||
    src.some(
      (s) => s.length !== 5 || !s.every(Number.isFinite) || s[3] <= 0 || s[4] <= 0,
    ) ||
    !Number.isFinite(baseCap) ||
    baseCap <= 0.15 ||
    baseCap > 3 ||
    !Number.isFinite(tipCap) ||
    tipCap <= 0.15 ||
    tipCap > 3 ||
    (part !== "silhouette" && part !== "innerEdge" && part !== "outerEdge") ||
    edgeRange.length !== 2 ||
    !edgeRange.every(Number.isFinite) ||
    edgeRange[0] < 0 ||
    edgeRange[1] > 1 ||
    edgeRange[0] >= edgeRange[1] ||
    (side !== -1 && side !== 1)
  )
    throw new Error("Invalid sculpt geometry");
  const catmull = (p0: number, p1: number, p2: number, p3: number, t: number) => {
    const t2 = t * t,
      t3 = t2 * t;
    return (
      0.5 *
      (2 * p1 +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
    );
  };
  const evalSec = (t: number): readonly [number, number, number, number, number] => {
    const n = src.length - 1;
    const f = Math.max(0, Math.min(1, t)) * n;
    const i = Math.min(n - 1, Math.floor(f));
    const u = f - i;
    if (src.length === 2) {
      const a = src[0]!,
        b = src[1]!;
      return [
        a[0] + (b[0] - a[0]) * u,
        a[1] + (b[1] - a[1]) * u,
        a[2] + (b[2] - a[2]) * u,
        Math.max(1e-4, a[3] + (b[3] - a[3]) * u),
        Math.max(1e-4, a[4] + (b[4] - a[4]) * u),
      ];
    }
    const p0 = src[Math.max(0, i - 1)]!,
      p1 = src[i]!,
      p2 = src[i + 1]!,
      p3 = src[Math.min(n, i + 2)]!;
    return [
      catmull(p0[0], p1[0], p2[0], p3[0], u),
      catmull(p0[1], p1[1], p2[1], p3[1], u),
      catmull(p0[2], p1[2], p2[2], p3[2], u),
      Math.max(1e-4, catmull(p0[3], p1[3], p2[3], p3[3], u)),
      Math.max(1e-4, catmull(p0[4], p1[4], p2[4], p3[4], u)),
    ];
  };
  const Nu = 36,
    Nphi = 36;
  const ts = Array.from({ length: Nu + 1 }, (_, i) => (1 - Math.cos((i * Math.PI) / Nu)) / 2);
  const secs = ts.map((t) => evalSec(t));
  const norm3 = (v: readonly [number, number, number]): [number, number, number] => {
    const l = Math.hypot(v[0], v[1], v[2]);
    return l > 1e-8 ? [v[0] / l, v[1] / l, v[2] / l] : [0, -1, 0];
  };
  const cross3 = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
  ): [number, number, number] => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const T: [number, number, number][] = [];
  for (let i = 0; i <= Nu; i++) {
    const a = secs[Math.max(0, i - 1)]!,
      b = secs[Math.min(Nu, i + 1)]!;
    T.push(norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]));
  }
  const W: [number, number, number][] = [];
  const U: [number, number, number][] = [];
  for (let i = 0; i <= Nu; i++) {
    const ti = T[i]!;
    const ref: [number, number, number] = i === 0 ? [0, 0, 1] : W[i - 1]!;
    const dot = ref[0] * ti[0] + ref[1] * ti[1] + ref[2] * ti[2];
    let wx = ref[0] - dot * ti[0],
      wy = ref[1] - dot * ti[1],
      wz = ref[2] - dot * ti[2];
    if (Math.hypot(wx, wy, wz) < 1e-5) {
      const fb: [number, number, number] = Math.abs(ti[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
      const d2 = fb[0] * ti[0] + fb[1] * ti[1] + fb[2] * ti[2];
      wx = fb[0] - d2 * ti[0];
      wy = fb[1] - d2 * ti[1];
      wz = fb[2] - d2 * ti[2];
    }
    const wi = norm3([wx, wy, wz]);
    W.push(wi);
    U.push(norm3(cross3(wi, ti)));
  }
  const projPt = (p: AttachmentPoint) => {
    const a = animate(p, motion, ctx, member);
    return ctx.project([a[0] * scale, a[1] * scale, a[2] * scale], member);
  };
  const Cproj = secs.map((s) => projPt([s[0], s[1], s[2]]));
  const depth = Cproj.reduce((acc, p) => acc + p.depth, 0) / Cproj.length;
  const grid: { x: number; y: number; depth: number }[][] = [];
  for (let i = 0; i <= Nu; i++) {
    const s = secs[i]!,
      ui = U[i]!,
      wi = W[i]!;
    if (i === 0 || i === Nu) {
      const cp = Cproj[i]!;
      grid.push(Array.from({ length: Nphi }, () => cp));
      continue;
    }
    const t = ts[i]!;
    const pPow = baseCap * (1 - t) + tipCap * t;
    const env = Math.pow(Math.sin((i * Math.PI) / Nu), pPow);
    const rx = s[3] * env,
      rz = s[4] * env;
    const row: { x: number; y: number; depth: number }[] = [];
    for (let j = 0; j < Nphi; j++) {
      const phi = (j * Math.PI * 2) / Nphi;
      const c = Math.cos(phi) * rx,
        sn = Math.sin(phi) * rz;
      row.push(
        projPt([
          s[0] + c * ui[0] + sn * wi[0],
          s[1] + c * ui[1] + sn * wi[1],
          s[2] + c * ui[2] + sn * wi[2],
        ]),
      );
    }
    grid.push(row);
  }
  const F: number[][] = Array.from({ length: Nu + 1 }, () => new Array(Nphi).fill(0));
  let posDepth = 0,
    posCount = 0,
    negDepth = 0,
    negCount = 0;
  for (let i = 1; i < Nu; i++) {
    const rowPrev = grid[i - 1]!,
      rowCur = grid[i]!,
      rowNext = grid[i + 1]!;
    for (let j = 0; j < Nphi; j++) {
      const jPrev = (j - 1 + Nphi) % Nphi,
        jNext = (j + 1) % Nphi;
      const dtx = rowNext[j]!.x - rowPrev[j]!.x,
        dty = rowNext[j]!.y - rowPrev[j]!.y;
      const dpx = rowCur[jNext]!.x - rowCur[jPrev]!.x,
        dpy = rowCur[jNext]!.y - rowCur[jPrev]!.y;
      const val = dpx * dty - dpy * dtx;
      F[i]![j] = val;
      if (val > 0) {
        posDepth += rowCur[j]!.depth;
        posCount++;
      } else if (val < 0) {
        negDepth += rowCur[j]!.depth;
        negCount++;
      }
    }
  }
  if (posCount > 0 && negCount > 0 && posDepth / posCount < negDepth / negCount) {
    for (let i = 1; i < Nu; i++)
      for (let j = 0; j < Nphi; j++) F[i]![j] = -F[i]![j]!;
  }
  const rScale = unitScale(ctx, member) * scale;
  const maxAbs = (row: number[]) =>
    Math.max(1e-4, ...row.map((v) => Math.abs(v)));
  const poleVal = (idxA: number, idxB: number, sign: number, scaleF: number) => {
    const a = Cproj[idxA]!,
      b = Cproj[idxB]!;
    const dz = (b.depth - a.depth) * rScale;
    const len = Math.max(1e-6, Math.hypot(b.x - a.x, b.y - a.y, dz));
    const v = (sign * dz * scaleF) / len;
    return Math.abs(v) < 1e-5 ? 1e-5 : v;
  };
  const f0 = poleVal(0, 1, -1, maxAbs(F[1]!));
  const f1 = poleVal(Nu - 1, Nu, 1, maxAbs(F[Nu - 1]!));
  for (let j = 0; j < Nphi; j++) {
    F[0]![j] = f0;
    F[Nu]![j] = f1;
  }
  interface IsoVert {
    x: number;
    y: number;
    t: number;
  }
  const verts = new Map<string, IsoVert>();
  const nextEdge = new Map<string, string>();
  const interpVert = (
    key: string,
    iA: number,
    jA: number,
    iB: number,
    jB: number,
  ): string => {
    if (!verts.has(key)) {
      const vA = F[iA]![jA]!,
        vB = F[iB]![jB]!;
      const denom = vA - vB;
      const frac = Math.abs(denom) > 1e-12 ? Math.max(0, Math.min(1, vA / denom)) : 0.5;
      const pA = grid[iA]![jA]!,
        pB = grid[iB]![jB]!;
      verts.set(key, {
        x: pA.x + (pB.x - pA.x) * frac,
        y: pA.y + (pB.y - pA.y) * frac,
        t: ts[iA]! + (ts[iB]! - ts[iA]!) * frac,
      });
    }
    return key;
  };
  for (let i = 0; i < Nu; i++) {
    for (let j = 0; j < Nphi; j++) {
      const j1 = (j + 1) % Nphi;
      const v0 = F[i]![j]!,
        v1 = F[i + 1]![j]!,
        v2 = F[i + 1]![j1]!,
        v3 = F[i]![j1]!;
      const b0 = v0 >= 0 ? 1 : 0,
        b1 = v1 >= 0 ? 1 : 0,
        b2 = v2 >= 0 ? 1 : 0,
        b3 = v3 >= 0 ? 1 : 0;
      const mask = b0 | (b1 << 1) | (b2 << 2) | (b3 << 3);
      if (mask === 0 || mask === 15) continue;
      const eKey = (e: number) => {
        if (e === 0) return interpVert(`H:${i}:${j}`, i, j, i + 1, j);
        if (e === 1) return interpVert(`V:${i + 1}:${j}`, i + 1, j, i + 1, j1);
        if (e === 2) return interpVert(`H:${i}:${j1}`, i + 1, j1, i, j1);
        return interpVert(`V:${i}:${j}`, i, j1, i, j);
      };
      if (mask === 5 || mask === 10) {
        const avg = (v0 + v1 + v2 + v3) * 0.25;
        if (mask === 5) {
          if (avg >= 0) {
            nextEdge.set(eKey(0), eKey(1));
            nextEdge.set(eKey(2), eKey(3));
          } else {
            nextEdge.set(eKey(0), eKey(3));
            nextEdge.set(eKey(2), eKey(1));
          }
        } else {
          if (avg >= 0) {
            nextEdge.set(eKey(1), eKey(2));
            nextEdge.set(eKey(3), eKey(0));
          } else {
            nextEdge.set(eKey(1), eKey(0));
            nextEdge.set(eKey(3), eKey(2));
          }
        }
        continue;
      }
      const bits = [b0, b1, b2, b3];
      let entry = -1,
        exit = -1;
      for (let e = 0; e < 4; e++) {
        const a = bits[e]!,
          b = bits[(e + 1) & 3]!;
        if (a === 1 && b === 0) entry = e;
        else if (a === 0 && b === 1) exit = e;
      }
      if (entry >= 0 && exit >= 0) nextEdge.set(eKey(entry), eKey(exit));
    }
  }
  const visited = new Set<string>();
  const loops: IsoVert[][] = [];
  for (const start of nextEdge.keys()) {
    if (visited.has(start)) continue;
    const loop: IsoVert[] = [];
    let cur: string | undefined = start;
    while (cur && !visited.has(cur)) {
      visited.add(cur);
      const v = verts.get(cur);
      if (v) loop.push(v);
      cur = nextEdge.get(cur);
    }
    if (loop.length >= 3) loops.push(loop);
  }
  if (!loops.length) {
    const c = Cproj[Math.floor(Nu / 2)]!;
    return { points: [c, c, c], closed: true, depth, opacity: 0 };
  }
  const loopArea = (loop: IsoVert[]) => {
    let area = 0;
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i]!,
        b = loop[(i + 1) % loop.length]!;
      area += a.x * b.y - b.x * a.y;
    }
    return Math.abs(area) * 0.5;
  };
  let best = loops[0]!,
    bestArea = loopArea(best);
  for (let i = 1; i < loops.length; i++) {
    const a = loopArea(loops[i]!);
    if (a > bestArea) {
      bestArea = a;
      best = loops[i]!;
    }
  }
  const cleaned: IsoVert[] = [];
  for (const v of best) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(v.x - prev.x, v.y - prev.y) > 0.08) cleaned.push(v);
  }
  if (
    cleaned.length > 2 &&
    Math.hypot(
      cleaned[0]!.x - cleaned[cleaned.length - 1]!.x,
      cleaned[0]!.y - cleaned[cleaned.length - 1]!.y,
    ) <= 0.08
  )
    cleaned.pop();
  // Curvature-preserving Taubin smoothing removes any single-cell pole step without shrinking volume.
  if (cleaned.length >= 6) {
    const smoothPass = (pts: IsoVert[], k: number): IsoVert[] =>
      pts.map((p, idx) => {
        const a = pts[(idx - 1 + pts.length) % pts.length]!,
          b = pts[(idx + 1) % pts.length]!;
        return {
          x: p.x + k * (0.5 * (a.x + b.x) - p.x),
          y: p.y + k * (0.5 * (a.y + b.y) - p.y),
          t: p.t,
        };
      });
    let smoothed = cleaned;
    for (let iter = 0; iter < 3; iter++) {
      smoothed = smoothPass(smoothed, 0.36);
      smoothed = smoothPass(smoothed, -0.35);
    }
    for (let i = 0; i < cleaned.length; i++) cleaned[i] = smoothed[i]!;
  }
  if (part === "silhouette") {
    return {
      points: cleaned.map((v) => ({ x: v.x, y: v.y })),
      closed: true,
      depth,
      opacity: cleaned.length >= 3 ? 1 : 0,
    };
  }
  const o = ctx.project([0, 0, 0], member),
    r = ctx.project([1, 0, 0], member);
  const ux = r.x - o.x,
    uy = r.y - o.y;
  const spineAt = (t: number) => {
    const theta = Math.acos(Math.max(-1, Math.min(1, 1 - 2 * t)));
    const f = (theta / Math.PI) * Nu;
    const i = Math.min(Nu - 1, Math.floor(f));
    const u = f - i;
    const a = Cproj[i]!,
      b = Cproj[i + 1]!;
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  };
  const [tMin, tMax] = edgeRange;
  const flags = cleaned.map((v) => {
    if (v.t < tMin || v.t > tMax) return false;
    const c = spineAt(v.t);
    const outDot = ((v.x - c.x) * ux + (v.y - c.y) * uy) * side;
    return part === "innerEdge" ? outDot <= 0 : outDot >= 0;
  });
  const n = cleaned.length;
  let bestRun: IsoVert[] = [];
  if (flags.every(Boolean)) {
    bestRun = cleaned;
  } else {
    let startIdx = flags.findIndex((f) => !f);
    if (startIdx < 0) startIdx = 0;
    let curRun: IsoVert[] = [];
    for (let k = 0; k < n; k++) {
      const idx = (startIdx + k) % n;
      if (flags[idx]) curRun.push(cleaned[idx]!);
      else {
        if (curRun.length > bestRun.length) bestRun = curRun;
        curRun = [];
      }
    }
    if (curRun.length > bestRun.length) bestRun = curRun;
  }
  if (bestRun.length < 2) {
    const c = Cproj[Math.floor(Nu / 2)]!;
    return { points: [c, c], closed: false, depth, opacity: 0 };
  }
  return {
    points: bestRun.map((v) => ({ x: v.x, y: v.y })),
    closed: false,
    depth,
    opacity: 1,
  };
}
function xzEllipseArc(
  g: Extract<AttachmentGeometry, { kind: "ellipse" }>,
  ctx: AttachmentContext,
  scale: number,
  member?: string,
): { x: number; y: number }[] {
  const tx = g.tiltX ?? 0,
    tz = g.tiltZ ?? 0,
    oz = g.z ?? 0;
  if (
    !Number.isFinite(g.cx) ||
    !Number.isFinite(g.cy) ||
    !Number.isFinite(g.rx) ||
    !Number.isFinite(g.ry) ||
    g.rx <= 0 ||
    g.ry <= 0 ||
    !Number.isFinite(oz) ||
    !Number.isFinite(tx) ||
    !Number.isFinite(tz)
  )
    throw new Error("Invalid ellipse arc geometry");
  const cx = Math.cos(tx),
    sx = Math.sin(tx),
    cz = Math.cos(tz),
    sz = Math.sin(tz);
  const U: AttachmentPoint = [cz, cx * sz, -sx * sz];
  const V: AttachmentPoint = [-sz, cx * cz, -sx * cz];
  const W: AttachmentPoint = [0, sx, cx];
  const base = ctx.project([g.cx * scale, g.cy * scale, oz * scale], member);
  const delta = (v: AttachmentPoint) => {
    const p = ctx.project(
      [(g.cx + v[0]) * scale, (g.cy + v[1]) * scale, (oz + v[2]) * scale],
      member,
    );
    return { x: p.x - base.x, y: p.y - base.y, depth: p.depth - base.depth };
  };
  const pU = delta(U),
    pV = delta(V),
    pW = delta(W);
  const axLen = Math.hypot(pV.x, pV.y);
  const upUnit =
    axLen > 1e-6 ? { x: -pV.x / axLen, y: -pV.y / axLen } : { x: 0, y: -1 };
  const perp = { x: -upUnit.y, y: upUnit.x };
  const dotU = g.rx * (pU.x * perp.x + pU.y * perp.y);
  const dotW = g.ry * (pW.x * perp.x + pW.y * perp.y);
  const tRight = Math.atan2(dotW, dotU);
  const depthAt = (t: number) =>
    g.rx * Math.cos(t) * pU.depth + g.ry * Math.sin(t) * pW.depth;
  const frontSign =
    depthAt(tRight + Math.PI / 2) >= depthAt(tRight - Math.PI / 2) ? 1 : -1;
  const dir = g.arc === "front" ? frontSign : -frontSign;
  const steps = 32;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = tRight + dir * (i / steps) * Math.PI;
    const c = Math.cos(t) * g.rx,
      s = Math.sin(t) * g.ry;
    return {
      x: base.x + c * pU.x + s * pW.x,
      y: base.y + c * pU.y + s * pW.y,
    };
  });
}
function resolveNodeSlot(
  n: AttachmentNode,
  anchorDepth: number,
  ctx: AttachmentContext,
): string | undefined {
  const hasBehind = !ctx.slots || ctx.slots.includes("head.behind");
  if (n.slot !== undefined) {
    if (n.slot === "head.behind" && !hasBehind) return undefined;
    return n.slot;
  }
  if (n.behindDepth !== undefined && anchorDepth < n.behindDepth && hasBehind)
    return "head.behind";
  return undefined;
}
function depthOpacity(
  anchorDepth: number,
  fadeDepth?: readonly [number, number],
): number {
  if (!fadeDepth) return 1;
  const [d0, d1] = fadeDepth;
  const t = (anchorDepth - d0) / (d1 - d0);
  return Math.max(0, Math.min(1, t));
}
function cylinderPoints(
  g: Extract<AttachmentGeometry, { kind: "cylinder" }>,
  ctx: AttachmentContext,
  scale: number,
  member?: string,
): { points: { x: number; y: number }[]; closed: boolean; opacity: number } {
  const offset = g.offset ?? [0, 0, 0];
  const dr = g.depthRatio ?? 1;
  const tx = g.tiltX ?? 0;
  const tz = g.tiltZ ?? 0;
  const dome = g.dome ?? 0;
  const round = g.round ?? 0;
  const part = g.part ?? "silhouette";
  if (
    offset.length !== 3 ||
    !offset.every(Number.isFinite) ||
    !Number.isFinite(g.rBottom) ||
    !Number.isFinite(g.rTop) ||
    !Number.isFinite(g.yBottom) ||
    !Number.isFinite(g.yTop) ||
    g.rBottom <= 0 ||
    g.rTop <= 0 ||
    !Number.isFinite(dr) ||
    dr <= 0 ||
    !Number.isFinite(tx) ||
    !Number.isFinite(tz) ||
    !Number.isFinite(dome) ||
    dome < 0 ||
    !Number.isFinite(round) ||
    round < 0 ||
    round > 0.5 ||
    (g.bulge !== undefined && (!Number.isFinite(g.bulge) || g.bulge <= 0)) ||
    (g.wave !== undefined &&
      (g.wave.length !== 2 || !g.wave.every(Number.isFinite) || g.wave[0] < 1)) ||
    ![
      "silhouette",
      "frontBand",
      "backWall",
      "frontWall",
      "topRim",
      "frontRim",
      "backRim",
    ].includes(part) ||
    (g.yBottom === g.yTop && dome === 0 && part !== "topRim" && part !== "frontRim" && part !== "backRim")
  )
    throw new Error("Invalid cylinder geometry");
  const cx = Math.cos(tx),
    sx = Math.sin(tx),
    cz = Math.cos(tz),
    sz = Math.sin(tz);
  const U: AttachmentPoint = [cz, cx * sz, -sx * sz];
  const V: AttachmentPoint = [-sz, cx * cz, -sx * cz];
  const W: AttachmentPoint = [0, sx, cx];
  const [ox, oy, oz] = offset;
  const base = ctx.project([ox * scale, oy * scale, oz * scale], member);
  const delta = (v: AttachmentPoint) => {
    const p = ctx.project(
      [(ox + v[0]) * scale, (oy + v[1]) * scale, (oz + v[2]) * scale],
      member,
    );
    return { x: p.x - base.x, y: p.y - base.y, depth: p.depth - base.depth };
  };
  const pU = delta(U),
    pV = delta(V),
    pW = delta(W);
  const upSign = g.yTop <= g.yBottom ? -1 : 1;
  const dy = g.yTop - g.yBottom;
  const axisUp = {
    x: (dy || upSign) * pV.x,
    y: (dy || upSign) * pV.y,
  };
  const axLen = Math.hypot(axisUp.x, axisUp.y);
  const upUnit =
    axLen > 1e-6
      ? { x: axisUp.x / axLen, y: axisUp.y / axLen }
      : { x: 0, y: -1 };
  const perp = { x: -upUnit.y, y: upUnit.x };
  const dotU = pU.x * perp.x + pU.y * perp.y;
  const dotW = pW.x * perp.x + pW.y * perp.y;
  const tRight = Math.atan2(dr * dotW, dotU);
  const depthAt = (t: number) =>
    Math.cos(t) * pU.depth + dr * Math.sin(t) * pW.depth;
  const frontSign =
    depthAt(tRight + Math.PI / 2) >= depthAt(tRight - Math.PI / 2) ? 1 : -1;
  const ringPt = (r: number, y: number, theta: number) => {
    const c = Math.cos(theta),
      s = Math.sin(theta) * dr;
    return {
      x: base.x + r * (c * pU.x + s * pW.x) + y * pV.x,
      y: base.y + r * (c * pU.y + s * pW.y) + y * pV.y,
    };
  };
  const waveOffset = (theta: number) =>
    g.wave ? upSign * g.wave[1] * Math.cos(g.wave[0] * (theta - Math.PI / 2)) : 0;
  const sampleArc = (
    r: number,
    y: number,
    rightToLeft: boolean,
    which: "front" | "back",
    useWave: boolean,
    steps = 32,
  ) => {
    const dir = which === "front" ? frontSign : -frontSign;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const f = rightToLeft ? i / steps : 1 - i / steps;
      const t = tRight + dir * f * Math.PI;
      return ringPt(r, useWave ? y + waveOffset(t) : y, t);
    });
  };
  if (part === "topRim") {
    const steps = g.wave ? 48 : 36;
    const topDot = upSign * pV.depth;
    const opacity = Math.max(0, Math.min(1, (topDot - 0.02) / 0.14));
    const points = Array.from({ length: steps }, (_, i) => {
      const t = (i * Math.PI * 2) / steps;
      return ringPt(g.rTop, g.wave ? g.yTop + waveOffset(t) : g.yTop, t);
    });
    return { points, closed: true, opacity };
  }
  if (part === "frontRim") {
    return {
      points: sampleArc(g.rBottom, g.yBottom, false, "front", false, 32),
      closed: false,
      opacity: 1,
    };
  }
  if (part === "backRim") {
    return {
      points: sampleArc(g.rBottom, g.yBottom, false, "back", false, 32),
      closed: false,
      opacity: 1,
    };
  }
  if (part === "frontBand" || part === "frontWall") {
    const topSteps = g.wave ? 48 : 32;
    return {
      points: [
        ...sampleArc(g.rBottom, g.yBottom, false, "front", false, 32),
        ...sampleArc(g.rTop, g.yTop, true, "front", Boolean(g.wave), topSteps),
      ],
      closed: true,
      opacity: 1,
    };
  }
  if (part === "backWall") {
    const topSteps = g.wave ? 48 : 32;
    return {
      points: [
        ...sampleArc(g.rBottom, g.yBottom, false, "back", false, 32),
        ...sampleArc(g.rTop, g.yTop, true, "back", Boolean(g.wave), topSteps),
      ],
      closed: true,
      opacity: 1,
    };
  }
  const midFront = tRight + frontSign * (Math.PI / 2);
  const frontRingX =
    Math.cos(midFront) * pU.x + dr * Math.sin(midFront) * pW.x;
  const frontRingY =
    Math.cos(midFront) * pU.y + dr * Math.sin(midFront) * pW.y;
  const frontBowsUp = frontRingX * upUnit.x + frontRingY * upUnit.y > 0;
  const outerTop = frontBowsUp ? "front" : "back";
  const outerBottom = frontBowsUp ? "back" : "front";
  const bottomArc = sampleArc(g.rBottom, g.yBottom, false, outerBottom, false, 32);
  if (dome > 0) {
    const pL = bottomArc[0]!,
      pR = bottomArc[bottomArc.length - 1]!;
    const mx = (pL.x + pR.x) / 2,
      my = (pL.y + pR.y) / 2;
    const ux = (pR.x - pL.x) / (2 * g.rBottom),
      uy = (pR.y - pL.y) / (2 * g.rBottom);
    const sideScreen = Math.abs(dy) > 1e-6 ? axLen : 0;
    const rMid = g.bulge ?? g.rTop;
    const pUUp = pU.x * upUnit.x + pU.y * upUnit.y;
    const pVUp = pV.x * upUnit.x + pV.y * upUnit.y;
    const pWUp = pW.x * upUnit.x + pW.y * upUnit.y;
    const domeScreen = Math.hypot(
      rMid * pUUp,
      dome * pVUp,
      rMid * dr * pWUp,
    );
    const toScreen = (r: number, h: number) => ({
      x: mx + r * ux + h * upUnit.x,
      y: my + r * uy + h * upUnit.y,
    });
    const bezier = (
      p0: readonly [number, number],
      p1: readonly [number, number],
      p2: readonly [number, number],
      p3: readonly [number, number],
      steps = 12,
    ) =>
      Array.from({ length: steps }, (_, i) => {
        const t = (i + 1) / steps,
          u = 1 - t;
        return toScreen(
          u ** 3 * p0[0] +
            3 * u * u * t * p1[0] +
            3 * u * t * t * p2[0] +
            t ** 3 * p3[0],
          u ** 3 * p0[1] +
            3 * u * u * t * p1[1] +
            3 * u * t * t * p2[1] +
            t ** 3 * p3[1],
        );
      });
    const topH = sideScreen + domeScreen;
    return {
      points: [
        ...bottomArc,
        ...bezier(
          [g.rBottom, 0],
          [g.rBottom + (rMid - g.rBottom) * 0.85, sideScreen * 0.14],
          [rMid, sideScreen * 0.55],
          [rMid, sideScreen],
        ),
        ...bezier(
          [rMid, sideScreen],
          [rMid, sideScreen + domeScreen * 0.62],
          [rMid * 0.48, topH],
          [0, topH],
        ),
        ...bezier(
          [0, topH],
          [-rMid * 0.48, topH],
          [-rMid, sideScreen + domeScreen * 0.62],
          [-rMid, sideScreen],
        ),
        ...bezier(
          [-rMid, sideScreen],
          [-rMid, sideScreen * 0.55],
          [-(g.rBottom + (rMid - g.rBottom) * 0.85), sideScreen * 0.14],
          [-g.rBottom, 0],
        ),
      ],
      closed: true,
      opacity: 1,
    };
  }
  if (round > 0 && !g.wave) {
    // Exact 2D support-function silhouette of the 3D filleted cylinder/frustum/disc.
    // Every horizontal cross-section is an ellipse with radius r(u) and depth ratio dr,
    // and the vertical profile is the Minkowski sum of the inner core frustum with a fillet disc of radius f.
    const h = Math.abs(dy);
    const f = Math.min(round * h, Math.min(g.rBottom, g.rTop) * 0.92);
    const rB = g.rBottom - f;
    const rT = g.rTop - f;
    const yB = g.yBottom + upSign * f;
    const yT = g.yTop - upSign * f;
    const steps = 96;
    const points: { x: number; y: number }[] = [];
    for (let i = 0; i < steps; i++) {
      const alpha = (i * Math.PI * 2) / steps;
      const dx = Math.cos(alpha),
        dyScreen = Math.sin(alpha);
      const A = pU.x * dx + pU.y * dyScreen;
      const B = dr * (pW.x * dx + pW.y * dyScreen);
      const a = Math.hypot(A, B);
      const b = pV.x * dx + pV.y * dyScreen;
      const m = Math.hypot(a, b);
      const useTop = a * rT + b * yT > a * rB + b * yB;
      const rCore = useTop ? rT : rB;
      const yCore = useTop ? yT : yB;
      const r = rCore + (m > 1e-9 ? (f * a) / m : 0);
      const y = yCore + (m > 1e-9 ? (f * b) / m : 0);
      if (a <= 1e-9) continue;
      const c = A / a;
      const s = (B / a) * dr;
      const pt = {
        x: base.x + r * (c * pU.x + s * pW.x) + y * pV.x,
        y: base.y + r * (c * pU.y + s * pW.y) + y * pV.y,
      };
      const prev = points[points.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 1e-4)
        points.push(pt);
    }
    return { points, closed: true, opacity: 1 };
  }
  return {
    points: [
      ...bottomArc,
      ...sampleArc(
        g.rTop,
        g.yTop,
        true,
        outerTop,
        Boolean(g.wave),
        g.wave ? 48 : 32,
      ),
    ],
    closed: true,
    opacity: 1,
  };
}
export interface RenderSceneOptions {
  eyeRig?: EyeRigConfig;
  replacesEyes?: boolean;
  /** Optional per-side pre-resolved scenes when channels reference contextual eye.* signals. */
  sideScenes?: Partial<Record<"left" | "right", AttachmentScene>>;
}

const EYE_ROLES = new Set<string>([
  "always",
  "open",
  "pupil",
  "closed",
  "smile",
  "heart",
]);
const VALID_FACE_MOODS = new Set<string>(FACE_MOODS);

function smoothstep(e0: number, e1: number, x: number): number {
  if (e0 === e1) return x >= e1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** All geometry projection, surface binding, sway, eye-rigging, scoped clipPath and mesh ordering live here. */
export function renderAttachmentScene(
  scene: AttachmentScene,
  ctx: AttachmentContext,
  scale = 1,
  lift = 0,
  options?: RenderSceneOptions,
): (Shape & { slot?: string })[] {
  if (
    scene.version !== 1 ||
    !Array.isArray(scene.nodes) ||
    !Number.isFinite(scale) ||
    scale <= 0 ||
    !Number.isFinite(lift)
  )
    throw new Error("Invalid attachment scene");
  if (lift !== 0) {
    const base = ctx;
    ctx = {
      ...base,
      project: (point, member) =>
        base.project([point[0], point[1] - lift, point[2]], member),
      surface: (point, member) =>
        base.surface([point[0], point[1] - lift], member),
    };
  }
  const palette = ctx.palette ?? defaultPalette;
  const face: Readonly<FaceTelemetry> = ctx.face ?? NEUTRAL_FACE_TELEMETRY;
  const eyeMode = Boolean(options?.eyeRig || options?.replacesEyes);
  const autoBlink = options?.eyeRig?.autoBlink ?? "squash";
  const autoScale = options?.eyeRig?.autoScale ?? true;
  const autoTilt = options?.eyeRig?.autoTilt ?? true;
  const pupilRange = options?.eyeRig?.pupilRange ?? [0.045, 0.035];
  const forceNoSurface = Boolean(options?.replacesEyes);

  // Pre-scan scene for duplicate authored IDs, paired "both" nodes, clipTo targets, and semantic eye roles.
  const authoredIds = new Set<string>();
  const bothIds = new Set<string>();
  const hasRole = { closed: false, smile: false, heart: false };
  let sceneUsesClipTo = false;
  for (const node of scene.nodes) {
    if (!node.id || authoredIds.has(node.id))
      throw new Error("Duplicate attachment scene node");
    authoredIds.add(node.id);
    if (!("kind" in node && node.kind === "mesh")) {
      const n = node as AttachmentNode;
      if (n.member === "both") bothIds.add(n.id);
      if (n.clipTo) sceneUsesClipTo = true;
      if (n.role === "closed") hasRole.closed = true;
      if (n.role === "smile") hasRole.smile = true;
      if (n.role === "heart") hasRole.heart = true;
    }
  }

  // Expand "both" nodes into left/right render passes while preserving exact ordering.
  type RenderEntry =
    | { kind: "mesh"; mesh: AttachmentMesh }
    | {
        kind: "node";
        node: AttachmentNode;
        id: string;
        member?: string;
        side: "left" | "right" | "root";
        flipX: boolean;
        resolvedClipTo?: string;
      };
  const entries: RenderEntry[] = [];
  const clipTargetIds = new Set<string>();
  const sideScenes = options?.sideScenes;
  for (let i = 0; i < scene.nodes.length; i++) {
    const raw = scene.nodes[i]!;
    if ("kind" in raw && raw.kind === "mesh") {
      entries.push({ kind: "mesh", mesh: raw });
      continue;
    }
    const baseNode = raw as AttachmentNode;
    if (baseNode.member === "both") {
      const leftNode = (sideScenes?.left?.nodes[i] as AttachmentNode | undefined) ?? baseNode;
      const rightNode = (sideScenes?.right?.nodes[i] as AttachmentNode | undefined) ?? baseNode;
      const clipL = baseNode.clipTo
        ? bothIds.has(baseNode.clipTo)
          ? `${baseNode.clipTo}-left`
          : baseNode.clipTo
        : undefined;
      const clipR = baseNode.clipTo
        ? bothIds.has(baseNode.clipTo)
          ? `${baseNode.clipTo}-right`
          : baseNode.clipTo
        : undefined;
      if (clipL) clipTargetIds.add(clipL);
      if (clipR) clipTargetIds.add(clipR);
      entries.push({
        kind: "node",
        node: leftNode,
        id: `${baseNode.id}-left`,
        member: "left",
        side: "left",
        flipX: false,
        resolvedClipTo: clipL,
      });
      entries.push({
        kind: "node",
        node: rightNode,
        id: `${baseNode.id}-right`,
        member: "right",
        side: "right",
        flipX: baseNode.mirrorX !== false,
        resolvedClipTo: clipR,
      });
    } else {
      const side: "left" | "right" | "root" =
        baseNode.member === "left"
          ? "left"
          : baseNode.member === "right"
            ? "right"
            : "root";
      const resolvedNode =
        side === "left"
          ? ((sideScenes?.left?.nodes[i] as AttachmentNode | undefined) ?? baseNode)
          : side === "right"
            ? ((sideScenes?.right?.nodes[i] as AttachmentNode | undefined) ?? baseNode)
            : baseNode;
      const resolvedClip =
        baseNode.clipTo && bothIds.has(baseNode.clipTo) && side !== "root"
          ? `${baseNode.clipTo}-${side}`
          : baseNode.clipTo;
      if (resolvedClip) clipTargetIds.add(resolvedClip);
      entries.push({
        kind: "node",
        node: resolvedNode,
        id: baseNode.id,
        member: baseNode.member,
        side,
        flipX: false,
        resolvedClipTo: resolvedClip,
      });
    }
  }

  const clipRegistry = new Map<string, string>();
  const curtainClipCache = new Map<string, string>();
  const ensureBlinkCurtain = (
    side: "left" | "right" | "root",
    member: string | undefined,
    openVal: number,
    syVal: number,
  ): string | undefined => {
    if (!ctx.defineClipPath || openVal >= 0.995) return undefined;
    const key = `blink-${side}`;
    const existing = curtainClipCache.get(key);
    if (existing) return existing;
    const halfW = side === "root" ? 1.25 : 0.72;
    const halfH = Math.max(0.008, 0.34 * Math.max(0.01, openVal) * syVal);
    const corners: AttachmentPoint[] = [
      [-halfW, -halfH, 0],
      [halfW, -halfH, 0],
      [halfW, halfH, 0],
      [-halfW, halfH, 0],
    ];
    const pts = corners.map(([x, y, z]) =>
      ctx.project([x * scale, y * scale, z * scale], member),
    );
    const cid = ctx.defineClipPath(key, [
      { id: "curtain", kind: "path", attrs: { d: path(pts, true), fill: "#ffffff" } },
    ]);
    curtainClipCache.set(key, cid);
    return cid;
  };

  const out: (Shape & { slot?: string })[] = [];
  for (const entry of entries) {
    if (entry.kind === "mesh") {
      const node = entry.mesh;
      const faces = node.faces
        .flatMap((f) => ("kind" in f ? attachmentSolidFaces(f) : [f]))
        .map((f, i) => {
          if (f.points.some((p) => p.length !== 3 || !p.every(Number.isFinite)))
            throw new Error("Invalid mesh coordinates");
          return {
            id: i,
            fill: resolveColor(f.fill, palette),
            points: f.points.map(([x, y, z]) =>
              ctx.project([x * scale, y * scale, z * scale]),
            ),
          };
        });
      faces.sort(
        (a, b) =>
          a.points.reduce((s, p) => s + p.depth, 0) / a.points.length -
          b.points.reduce((s, p) => s + p.depth, 0) / b.points.length,
      );
      for (const f of faces) {
        const [a, b, c] = f.points;
        if (!a || !b || !c) throw new Error("Mesh face requires three points");
        const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        out.push({
          id: node.id + f.id,
          kind: "path",
          attrs: {
            opacity: node.cull
              ? (node.cull === "negative" ? cross < -1e-7 : cross > 1e-7)
                ? 1
                : 0
              : 1,
            d: path(f.points),
            fill: f.fill,
            stroke: f.fill,
            "stroke-width": node.seamWidth ?? 0.24,
            "stroke-linejoin": "round",
          },
        });
      }
      continue;
    }

    const n = entry.node;
    const itemId = entry.id;
    const member = entry.member;
    const side = entry.side;
    const isClipTarget = clipTargetIds.has(itemId);

    // Evaluate mood filter & eye role visibility
    const moodVisible = !n.moods?.length || n.moods.includes(face.mood);
    if (!moodVisible && !isClipTarget) continue;

    const sideOpen =
      side === "left"
        ? face.openLeft
        : side === "right"
          ? face.openRight
          : (face.openLeft + face.openRight) * 0.5;
    const sideSmile =
      side === "left"
        ? face.smileLeft
        : side === "right"
          ? face.smileRight
          : (face.smileLeft + face.smileRight) * 0.5;
    const sideHeart =
      side === "left"
        ? face.heartLeft
        : side === "right"
          ? face.heartRight
          : (face.heartLeft + face.heartRight) * 0.5;
    const sideTilt =
      side === "left" ? face.tiltLeft : side === "right" ? face.tiltRight : 0;

    let eyeRoleOpacity = 1;
    if (eyeMode) {
      const closedW = hasRole.closed ? smoothstep(0.32, 0.14, sideOpen) : 0;
      const smileW = hasRole.smile
        ? smoothstep(0.22, 0.62, sideSmile) * (1 - closedW)
        : 0;
      const heartW = hasRole.heart
        ? smoothstep(0.25, 0.65, sideHeart) * (1 - closedW)
        : 0;
      const openW = Math.max(0, 1 - Math.max(closedW, smileW, heartW));
      const roleAlpha =
        n.role === "closed"
          ? closedW
          : n.role === "smile"
            ? smileW
            : n.role === "heart"
              ? heartW
              : n.role === "open" || n.role === "pupil"
                ? openW
                : 1;
      eyeRoleOpacity = roleAlpha * face.alpha;
      if (!moodVisible) eyeRoleOpacity = 0;
      if (!isClipTarget && eyeRoleOpacity <= 0.008) continue;
    } else if (!moodVisible) {
      continue;
    }

    if (
      n.motion &&
      ((n.motion.kind !== "sway" &&
        n.motion.kind !== "bounce" &&
        n.motion.kind !== "spring") ||
        Object.values(n.motion).some(
          (v) => typeof v === "number" && !Number.isFinite(v),
        ) ||
        (n.motion.kind === "bounce" &&
          n.motion.squash !== undefined &&
          Math.abs(n.motion.squash) > 0.45) ||
        (n.motion.kind === "spring" &&
          n.motion.squash !== undefined &&
          Math.abs(n.motion.squash) > 1.5) ||
        (n.motion.pivot !== undefined &&
          (n.motion.pivot.length !== 2 ||
            !n.motion.pivot.every(Number.isFinite))))
    )
      throw new Error("Invalid scene motion");
    if (
      (n.behindDepth !== undefined && !Number.isFinite(n.behindDepth)) ||
      (n.slot !== undefined && (typeof n.slot !== "string" || !n.slot)) ||
      (n.fadeDepth !== undefined &&
        (n.fadeDepth.length !== 2 ||
          !n.fadeDepth.every(Number.isFinite) ||
          n.fadeDepth[0] === n.fadeDepth[1]))
    )
      throw new Error("Invalid attachment depth or slot options");

    const sxEye = eyeMode && autoScale ? Math.max(0.55, Math.min(1.65, face.scaleX)) : 1;
    const syEye = eyeMode && autoScale ? Math.max(0.55, Math.min(1.65, face.scaleY)) : 1;
    const strokeScale =
      n.attrs["stroke-width"] !== undefined ||
      n.attrs["stroke-dasharray"] !== undefined ||
      n.attrs["stroke-dashoffset"] !== undefined
        ? unitScale(ctx, member) * scale * Math.sqrt(sxEye * syEye)
        : 1;
    const resolvedAttrs = resolveNodeAttrs(n.attrs, palette, strokeScale);
    const memberDepth = member ? ctx.project([0, 0, 0], member).depth : undefined;

    const resolvedClipRef = entry.resolvedClipTo
      ? clipRegistry.get(entry.resolvedClipTo)
      : eyeMode &&
          autoBlink === "clip" &&
          !sceneUsesClipTo &&
          n.role !== "closed" &&
          n.role !== "smile" &&
          n.role !== "heart"
        ? ensureBlinkCurtain(side, member, sideOpen, syEye)
        : undefined;
    if (entry.resolvedClipTo && ctx.defineClipPath && !resolvedClipRef) continue;

    const pushNode = (
      points: readonly { x: number; y: number }[],
      closed: boolean,
      anchorDepth: number,
      extraOpacity = 1,
    ) => {
      if (isClipTarget && closed && ctx.defineClipPath) {
        const cid = ctx.defineClipPath(itemId, [
          { id: "clip", kind: "path", attrs: { d: path(points, true), fill: "#ffffff" } },
        ]);
        clipRegistry.set(itemId, cid);
      }
      if (n.clipOnly || !moodVisible || eyeRoleOpacity <= 0.008) return;
      const d = memberDepth ?? anchorDepth;
      const slot = resolveNodeSlot(n, d, ctx);
      const fade = depthOpacity(d, n.fadeDepth) * extraOpacity * eyeRoleOpacity;
      const baseOpacity =
        typeof resolvedAttrs.opacity === "number" ? resolvedAttrs.opacity : 1;
      let paintFillId: string | undefined;
      if (n.gradient && ctx.defineGradient && points.length > 0) {
        let minX = Infinity,
          minY = Infinity,
          maxX = -Infinity,
          maxY = -Infinity;
        for (const p of points) {
          if (p.x < minX) minX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.x > maxX) maxX = p.x;
          if (p.y > maxY) maxY = p.y;
        }
        const bw = Math.max(1e-3, maxX - minX);
        const bh = Math.max(1e-3, maxY - minY);
        const stops = n.gradient.stops.map((st) => ({
          offset: st.offset,
          color: resolveColor(st.color, palette),
          ...(st.opacity !== undefined ? { opacity: st.opacity } : {}),
        }));
        if (n.gradient.kind === "radial") {
          const cxN = n.gradient.center?.[0] ?? 0.5;
          const cyN = n.gradient.center?.[1] ?? 0.42;
          const radN = n.gradient.radius ?? 0.65;
          paintFillId = ctx.defineGradient(itemId, {
            kind: "radialGradient",
            units: "userSpaceOnUse",
            cx: minX + bw * cxN,
            cy: minY + bh * cyN,
            r: Math.max(bw, bh) * radN,
            stops,
          });
        } else {
          const rad = ((n.gradient.angle ?? 90) * Math.PI) / 180;
          const dx = Math.cos(rad) * bw * 0.5;
          const dy = Math.sin(rad) * bh * 0.5;
          const mx = (minX + maxX) * 0.5;
          const my = (minY + maxY) * 0.5;
          paintFillId = ctx.defineGradient(itemId, {
            kind: "linearGradient",
            units: "userSpaceOnUse",
            x1: mx - dx,
            y1: my - dy,
            x2: mx + dx,
            y2: my + dy,
            stops,
          });
        }
      }
      const attrs =
        fade < 1 || resolvedAttrs.opacity !== undefined
          ? {
              d: path(points, closed),
              ...resolvedAttrs,
              opacity: Number((baseOpacity * fade).toFixed(4)),
            }
          : { d: path(points, closed), ...resolvedAttrs };
      out.push({
        id: itemId,
        kind: "path",
        attrs,
        ...(paintFillId ? { paint: { fill: paintFillId } } : {}),
        ...(slot ? { slot } : {}),
        ...(resolvedClipRef ? { clipPath: resolvedClipRef } : {}),
        ...(forceNoSurface ? { surface: "none" as const } : {}),
      });
    };

    if (n.geometry.kind === "chain") {
      const { outline } = solveBoneChainRibbon(
        n.geometry,
        ctx.time,
        ctx.dynamics?.(member),
        {
          flipX: entry.flipX,
          phaseOffset: member === "right" ? 1.15 : 0,
        },
      );
      const projected = outline
        .map(([x, y, z]): AttachmentPoint => {
          const m = n.localTransform;
          let px = m ? m[4] + x * m[0] + y * m[2] : x;
          let py = m ? m[5] + x * m[1] + y * m[3] : y;
          let pz = z;
          if (n.rotateY !== undefined) {
            const c = Math.cos(n.rotateY),
              s = Math.sin(n.rotateY);
            [px, pz] = [px * c + pz * s, -px * s + pz * c];
          }
          if (n.curveZ !== undefined) pz += n.curveZ * px * px;
          if (n.z !== undefined) pz += n.z;
          return [px, py, pz];
        })
        .map((p) => animate(p, n.motion, ctx, member))
        .map(([x, y, z]) => ctx.project([x * scale, y * scale, z * scale], member));
      if (projected.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) {
        throw new Error("Invalid chain attachment geometry");
      }
      const anchorDepth =
        projected.reduce((acc, p) => acc + p.depth, 0) / Math.max(1, projected.length);
      pushNode(projected, true, anchorDepth);
      continue;
    }

    if (n.geometry.kind === "bridge") {
      const g = n.geometry;
      if (
        g.from.point.length !== 3 ||
        !g.from.point.every(Number.isFinite) ||
        g.to.point.length !== 3 ||
        !g.to.point.every(Number.isFinite) ||
        (g.arch !== undefined && !Number.isFinite(g.arch)) ||
        (g.depth !== undefined && !Number.isFinite(g.depth))
      )
        throw new Error("Invalid bridge geometry");
      const a = ctx.project(
          [
            g.from.point[0] * scale,
            g.from.point[1] * scale,
            g.from.point[2] * scale,
          ],
          g.from.member,
        ),
        b = ctx.project(
          [
            g.to.point[0] * scale,
            g.to.point[1] * scale,
            g.to.point[2] * scale,
          ],
          g.to.member,
        );
      const arch = g.arch ?? 0,
        depth = g.depth ?? 0;
      let points: { x: number; y: number }[];
      if (arch || depth) {
        const o = ctx.project([0, 0, 0]),
          d = ctx.project([0, 1, 0]),
          f = ctx.project([0, 0, 1]);
        const cx =
            (a.x + b.x) / 2 +
            (d.x - o.x) * arch * scale +
            (f.x - o.x) * depth * scale,
          cy =
            (a.y + b.y) / 2 +
            (d.y - o.y) * arch * scale +
            (f.y - o.y) * depth * scale;
        points = Array.from({ length: 13 }, (_, i) => {
          const t = i / 12,
            u = 1 - t;
          return {
            x: u * u * a.x + 2 * u * t * cx + t * t * b.x,
            y: u * u * a.y + 2 * u * t * cy + t * t * b.y,
          };
        });
      } else points = [a, b];
      if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)))
        throw new Error("Invalid bridge geometry");
      pushNode(points, false, (a.depth + b.depth) / 2);
      continue;
    }
    if (n.geometry.kind === "ellipsoid") {
      const { points, depth } = ellipsoidPoints(
        n.geometry,
        ctx,
        scale,
        member,
        n.motion,
      );
      if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)))
        throw new Error("Invalid ellipsoid geometry");
      pushNode(points, true, depth);
      continue;
    }
    if (n.geometry.kind === "sphereHull") {
      const { points, depth } = sphereHullPoints(
        n.geometry,
        ctx,
        scale,
        member,
        n.motion,
      );
      if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)))
        throw new Error("Invalid sphereHull geometry");
      pushNode(points, true, depth);
      continue;
    }
    if (n.geometry.kind === "tube") {
      const { points, depth } = tubePoints(
        n.geometry,
        ctx,
        scale,
        member,
        n.motion,
      );
      if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)))
        throw new Error("Invalid tube geometry");
      pushNode(points, true, depth);
      continue;
    }
    if (n.geometry.kind === "sculpt") {
      const { points, closed, depth, opacity } = sculptPoints(
        n.geometry,
        ctx,
        scale,
        member,
        n.motion,
      );
      if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)))
        throw new Error("Invalid sculpt geometry");
      pushNode(points, closed, depth, opacity);
      continue;
    }
    if (n.geometry.kind === "cylinder") {
      const { points, closed, opacity } = cylinderPoints(
        n.geometry,
        ctx,
        scale,
        member,
      );
      if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)))
        throw new Error("Invalid cylinder geometry");
      const off = n.geometry.offset ?? [0, 0, 0];
      const anchorDepth = ctx.project(
        [off[0] * scale, off[1] * scale, off[2] * scale],
        member,
      ).depth;
      pushNode(points, closed, anchorDepth, opacity);
      continue;
    }
    if (n.geometry.kind === "ellipse" && n.geometry.arc !== undefined) {
      if (
        n.geometry.plane !== "xz" ||
        (n.geometry.arc !== "front" && n.geometry.arc !== "back")
      )
        throw new Error("Ellipse arc requires plane: xz and front or back");
      const points = xzEllipseArc(n.geometry, ctx, scale, member);
      if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)))
        throw new Error("Invalid ellipse arc geometry");
      const anchorDepth = ctx.project(
        [
          n.geometry.cx * scale,
          n.geometry.cy * scale,
          (n.geometry.z ?? 0) * scale,
        ],
        member,
      ).depth;
      pushNode(points, false, anchorDepth);
      continue;
    }
    if (
      (n.z !== undefined && !Number.isFinite(n.z)) ||
      (n.curveZ !== undefined && !Number.isFinite(n.curveZ)) ||
      (n.rotateY !== undefined && !Number.isFinite(n.rotateY))
    )
      throw new Error("Invalid attachment depth transform");
    const { points: local, closed } = geometryPoints(n.geometry);
    if (
      local.length < (closed ? 3 : 2) ||
      local.some((p) => p.length !== 3 || !p.every(Number.isFinite))
    )
      throw new Error("Invalid attachment geometry");

    const applyBlinkSquash =
      eyeMode &&
      n.role !== "closed" &&
      n.role !== "smile" &&
      n.role !== "heart" &&
      (autoBlink === "squash" ||
        (autoBlink === "clip" && sceneUsesClipTo && !entry.resolvedClipTo));
    const blinkFactor = applyBlinkSquash
      ? Math.max(autoBlink === "clip" ? 0.03 : 0.05, Math.min(1.35, sideOpen))
      : 1;
    const tiltRad =
      eyeMode && autoTilt && side !== "root" && Math.abs(sideTilt) > 0.001
        ? sideTilt * 0.36
        : 0;
    const cosTilt = tiltRad ? Math.cos(tiltRad) : 1;
    const sinTilt = tiltRad ? Math.sin(tiltRad) : 0;
    const pupilScaleK =
      eyeMode && n.role === "pupil" ? 1 + (face.pupilScale - 1) * 0.65 : 1;
    const pupilDx = eyeMode && n.role === "pupil" ? face.lookX * pupilRange[0] : 0;
    const pupilDy = eyeMode && n.role === "pupil" ? face.lookY * pupilRange[1] : 0;

    const projected = local
      .map(([x, y, z]): AttachmentPoint => {
        const m = n.localTransform;
        let px = m ? m[4] + x * m[0] + y * m[2] : x;
        let py = m ? m[5] + x * m[1] + y * m[3] : y;
        let pz = z;
        if (entry.flipX) px = -px;
        if (eyeMode) {
          if (n.role === "pupil") {
            px = px * pupilScaleK + pupilDx;
            py = py * pupilScaleK + pupilDy;
          }
          if (autoScale) {
            px *= sxEye;
            py *= syEye;
          }
          if (tiltRad) {
            const rx = px * cosTilt - py * sinTilt;
            const ry = px * sinTilt + py * cosTilt;
            px = rx;
            py = ry;
          }
          if (applyBlinkSquash) {
            py *= blinkFactor;
          }
        }
        if (n.rotateY !== undefined) {
          const c = Math.cos(n.rotateY),
            s = Math.sin(n.rotateY);
          [px, pz] = [px * c + pz * s, -px * s + pz * c];
        }
        if (n.curveZ !== undefined) pz += n.curveZ * px * px;
        if (n.z !== undefined) pz += n.z;
        return [px, py, pz];
      })
      .map((p) => animate(p, n.motion, ctx, member))
      .map(([x, y, z]) =>
        n.surface
          ? ctx.surface([x * scale, y * scale], member)
          : ctx.project([x * scale, y * scale, z * scale], member),
      );
    if (projected.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)))
      throw new Error("Invalid attachment geometry");
    const anchorDepth = ctx.project(
      [
        (n.localTransform ? n.localTransform[4] : 0) * scale,
        (n.localTransform ? n.localTransform[5] : 0) * scale,
        (n.z ?? 0) * scale,
      ],
      member,
    ).depth;
    pushNode(projected, closed, anchorDepth);
  }
  return out;
}
function signalsFromContext(
  ctx: AttachmentContext,
  side: "root" | "left" | "right" = "root",
): SceneRuntimeSignals {
  const propEnergy = ctx.propState?.active ? ctx.propState.intensity : 0;
  const f = ctx.face ?? NEUTRAL_FACE_TELEMETRY;
  const open =
    side === "left"
      ? f.openLeft
      : side === "right"
        ? f.openRight
        : (f.openLeft + f.openRight) * 0.5;
  const smile =
    side === "left"
      ? f.smileLeft
      : side === "right"
        ? f.smileRight
        : (f.smileLeft + f.smileRight) * 0.5;
  const heart =
    side === "left"
      ? f.heartLeft
      : side === "right"
        ? f.heartRight
        : (f.heartLeft + f.heartRight) * 0.5;
  const tilt = side === "left" ? f.tiltLeft : side === "right" ? f.tiltRight : 0;
  return {
    propStateId: ctx.propState?.state ?? "idle",
    eyeMood: f.mood,
    ...(ctx.customSignals ? { custom: ctx.customSignals } : {}),
    values: {
      "prop.energy": propEnergy,
      "prop.phase": ctx.propState?.phase ?? 0,
      "prop.intensity": ctx.propState?.intensity ?? 0,
      "prop.active": ctx.propState?.active ? 1 : 0,
      "input.typing": ctx.input?.typingEnergy ?? 0,
      "input.pointer": ctx.input?.pointerWeight ?? 0,
      "input.privacy": ctx.input?.privacy ?? 0,
      "audio.level": ctx.audio?.level ?? 0,
      "audio.pulse": ctx.audio?.pulse ?? 0,
      "eye.open": open,
      "eye.openLeft": f.openLeft,
      "eye.openRight": f.openRight,
      "eye.smile": smile,
      "eye.smileLeft": f.smileLeft,
      "eye.smileRight": f.smileRight,
      "eye.heart": heart,
      "eye.heartLeft": f.heartLeft,
      "eye.heartRight": f.heartRight,
      "eye.tilt": tilt,
      "eye.tiltLeft": f.tiltLeft,
      "eye.tiltRight": f.tiltRight,
      "eye.lookX": f.lookX,
      "eye.lookY": f.lookY,
      "eye.pupilScale": f.pupilScale,
      "eye.scaleX": f.scaleX,
      "eye.scaleY": f.scaleY,
      "eye.alpha": f.alpha,
    },
  };
}

/** Simple accessories provide data; procedural authors receive time/parameters, never the camera. */
export function defineAttachment(def: AttachmentDefinition): Attachment {
  if (def.scaleParameter && !def.parameters?.[def.scaleParameter])
    throw new Error("Unknown scene scale parameter");
  if (def.liftParameter && !def.parameters?.[def.liftParameter])
    throw new Error("Unknown scene lift parameter");
  const replacesEyes = def.replacesEyes ?? def.mount === "face.eyes";
  const eyeRig = def.eyeRig ? structuredClone(def.eyeRig) : replacesEyes ? {} : undefined;
  return {
    id: def.id,
    mount: def.mount,
    slot: def.slot,
    parameters: def.parameters,
    ...(def.defaultColor ? { defaultColor: def.defaultColor } : {}),
    ...(replacesEyes ? { replacesEyes: true } : {}),
    ...(eyeRig ? { eyeRig } : {}),
    ...(def.handGuide ? { handGuide: structuredClone(def.handGuide) } : {}),
    ...(def.states ? { states: structuredClone(def.states) } : {}),
    ...(def.hitArea ? { hitArea: structuredClone(def.hitArea) } : {}),
    volume: def.space !== "flat",
    sample: (ctx, parameters) => {
      const authored =
        typeof def.scene === "function"
          ? def.scene({ time: ctx.time, parameters })
          : def.scene;
      const hasChannels = Boolean(authored.channels?.length);
      const scenePalette = ctx.palette ?? defaultPalette;
      const scene = hasChannels
        ? resolveSceneChannels(
            authored,
            ctx.time,
            parameters,
            signalsFromContext(ctx, "root"),
            scenePalette,
          )
        : authored;
      let sideScenes: RenderSceneOptions["sideScenes"];
      if (hasChannels) {
        let needsLeft = false;
        let needsRight = false;
        for (const n of authored.nodes) {
          if ("kind" in n && n.kind === "mesh") continue;
          const m = (n as AttachmentNode).member;
          if (m === "both") {
            needsLeft = true;
            needsRight = true;
          } else if (m === "left") needsLeft = true;
          else if (m === "right") needsRight = true;
        }
        if (needsLeft || needsRight) {
          sideScenes = {
            ...(needsLeft
              ? {
                  left: resolveSceneChannels(
                    authored,
                    ctx.time,
                    parameters,
                    signalsFromContext(ctx, "left"),
                    scenePalette,
                  ),
                }
              : {}),
            ...(needsRight
              ? {
                  right: resolveSceneChannels(
                    authored,
                    ctx.time,
                    parameters,
                    signalsFromContext(ctx, "right"),
                    scenePalette,
                  ),
                }
              : {}),
          };
        }
      }
      const scale = def.scaleParameter
        ? (parameters[def.scaleParameter] ?? 1)
        : 1;
      const lift = def.liftParameter
        ? (parameters[def.liftParameter] ?? 0)
        : 0;
      if (def.space !== "flat") {
        return renderAttachmentScene(scene, ctx, scale, lift, {
          ...(eyeRig ? { eyeRig } : {}),
          ...(replacesEyes ? { replacesEyes: true } : {}),
          ...(sideScenes ? { sideScenes } : {}),
        });
      }
      if (scene.version !== 1) throw new Error("Invalid attachment scene");
      const palette = ctx.palette ?? defaultPalette;
      return scene.nodes.map((node): Shape => {
        if (
          "kind" in node ||
          node.member ||
          node.surface ||
          node.motion ||
          node.localTransform ||
          node.z !== undefined ||
          node.curveZ !== undefined ||
          node.rotateY !== undefined ||
          node.slot !== undefined ||
          node.behindDepth !== undefined ||
          node.fadeDepth !== undefined
        )
          throw new Error(
            "Flat scenes do not support meshes, members, surfaces or motion",
          );
        if (
          (node.geometry.kind !== "path" &&
            node.geometry.kind !== "ellipse" &&
            node.geometry.kind !== "rect") ||
          (node.geometry.kind === "ellipse" &&
            (node.geometry.plane === "xz" ||
              node.geometry.tiltX !== undefined ||
              node.geometry.tiltZ !== undefined ||
              node.geometry.arc !== undefined))
        )
          throw new Error("Unsupported flat geometry");
        const { kind, ...geometry } = node.geometry;
        const attrs = resolveNodeAttrs(node.attrs, palette, 1);
        return {
          id: node.id,
          kind,
          attrs: { ...geometry, ...attrs },
          ...(scale !== 1 || lift !== 0
            ? { transform: [scale, 0, 0, scale, 0, -lift] as const }
            : {}),
        };
      });
    },
  };
}
/** Optional geometry authoring helpers. These collect local scene data and do not render. */
export function attachmentSceneBuilder(motion?: AttachmentMotion) {
  const nodes: AttachmentNode[] = [];
  const add = (
    geometry: AttachmentGeometry,
    fill: string,
    member?: string,
    surface = false,
  ) => {
    nodes.push({
      id: "part-" + nodes.length,
      geometry,
      attrs: { fill },
      ...(member ? { member } : {}),
      ...(surface ? { surface } : {}),
      ...(motion ? { motion } : {}),
    });
  };
  return {
    nodes,
    oval: (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      z = 0,
    ): AttachmentGeometry => ({ kind: "ellipse", cx, cy, rx, ry, z }),
    draw: (
      points: readonly AttachmentPoint[] | AttachmentGeometry,
      fill: string,
      member?: string,
      surface = false,
    ) =>
      add(
        "kind" in points ? points : { kind: "polygon", points },
        fill,
        member,
        surface,
      ),
    soft: (
      points: readonly AttachmentPoint[],
      fill: string,
      member?: string,
      surface = false,
    ) => add({ kind: "roundedPolygon", points }, fill, member, surface),
    curve: (
      start: readonly [number, number],
      segments: readonly Cubic[],
      fill: string,
      member?: string,
      surface = false,
    ) => add({ kind: "cubic", start, segments }, fill, member, surface),
  };
}

const DECLARATIVE_ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
const DECLARATIVE_MOUNT_RE = /^[a-z][a-z0-9.-]{0,47}$/;
const DECLARATIVE_SLOT_RE = /^[a-z][a-z0-9.-]{0,47}$/;
const COLOR_HEX_RE = /^#[0-9a-fA-F]{6}$/;
const SEMANTIC_COLORS = new Set([
  "none",
  "ink",
  "paper",
  "body",
  "accent",
  "surface-light",
  "surface-cream",
  "surface-deep",
  "surface-stripe",
  "surface-accent",
  "surface-secondary",
  "surface-tertiary",
  "surface-blush",
  "surface-gold",
  "surface-ombre",
]);
const FACE_CUES = new Set(["neutral", "focused", "excited", "cozy", "strain"]);
const HAND_PATTERNS = new Set([
  "idle",
  "alternate",
  "strum",
  "hold",
  "tap-right",
  "glide",
]);

function assertFiniteNum(v: unknown, min: number, max: number, label: string): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) {
    throw new Error(`Invalid ${label}`);
  }
  return v;
}

function validateHandZone(value: unknown, label: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Invalid ${label}`);
  }
  const z = value as Record<string, unknown>;
  for (const k of Object.keys(z)) {
    if (!["rest", "span", "tilt", "pressOffset"].includes(k)) {
      throw new Error(`Unknown ${label} field: ${k}`);
    }
  }
  const pt = (p: unknown, pLabel: string, bound: number) => {
    if (!p || typeof p !== "object" || Array.isArray(p)) {
      throw new Error(`Invalid ${pLabel}`);
    }
    const obj = p as Record<string, unknown>;
    if (Object.keys(obj).some((k) => k !== "x" && k !== "y")) {
      throw new Error(`Invalid ${pLabel}`);
    }
    return {
      x: assertFiniteNum(obj.x, -bound, bound, `${pLabel}.x`),
      y: assertFiniteNum(obj.y, -bound, bound, `${pLabel}.y`),
    };
  };
  return {
    rest: pt(z.rest, `${label}.rest`, 2.5),
    ...(z.span !== undefined ? { span: pt(z.span, `${label}.span`, 1.5) } : {}),
    ...(z.tilt !== undefined
      ? { tilt: assertFiniteNum(z.tilt, -Math.PI, Math.PI, `${label}.tilt`) }
      : {}),
    ...(z.pressOffset !== undefined
      ? { pressOffset: pt(z.pressOffset, `${label}.pressOffset`, 1.2) }
      : {}),
  };
}

function validateHandGuideData(value: unknown, partial = false): HandPoseGuide {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid handGuide");
  }
  const g = value as Record<string, unknown>;
  const allowed = new Set([
    "mount",
    "scale",
    "restStrength",
    "leftRest",
    "rightRest",
    "leftKey",
    "rightKey",
    "rightPointer",
    "coupledLift",
  ]);
  for (const k of Object.keys(g)) {
    if (!allowed.has(k)) throw new Error(`Unknown handGuide field: ${k}`);
  }
  const out: HandPoseGuide = {};
  if (g.mount !== undefined) {
    if (typeof g.mount !== "string" || !DECLARATIVE_MOUNT_RE.test(g.mount)) {
      throw new Error("Invalid handGuide.mount");
    }
    out.mount = g.mount;
  }
  if (g.scale !== undefined) {
    out.scale = assertFiniteNum(g.scale, 0.25, 2.5, "handGuide.scale");
  }
  if (g.restStrength !== undefined) {
    out.restStrength = assertFiniteNum(g.restStrength, 0, 1, "handGuide.restStrength");
  }
  if (g.leftRest !== undefined) out.leftRest = validateHandZone(g.leftRest, "handGuide.leftRest");
  if (g.rightRest !== undefined) out.rightRest = validateHandZone(g.rightRest, "handGuide.rightRest");
  if (g.leftKey !== undefined) out.leftKey = validateHandZone(g.leftKey, "handGuide.leftKey");
  if (g.rightKey !== undefined) out.rightKey = validateHandZone(g.rightKey, "handGuide.rightKey");
  if (g.rightPointer !== undefined) {
    out.rightPointer = validateHandZone(g.rightPointer, "handGuide.rightPointer");
  }
  if (g.coupledLift !== undefined) {
    if (typeof g.coupledLift !== "boolean") throw new Error("Invalid handGuide.coupledLift");
    out.coupledLift = g.coupledLift;
  }
  if (!partial && !out.leftRest && !out.rightRest && !out.leftKey && !out.rightKey && !out.rightPointer) {
    throw new Error("handGuide requires at least one hand zone");
  }
  return out;
}

function validatePropStatesData(value: unknown): PropStateSpec[] {
  if (!Array.isArray(value) || value.length > 8) {
    throw new Error("states must be an array of at most 8 PropStateSpec items");
  }
  const ids = new Set<string>();
  return value.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("Invalid prop state spec");
    }
    const s = item as Record<string, unknown>;
    const allowed = new Set([
      "id",
      "label",
      "description",
      "defaultIntensity",
      "defaultTempo",
      "handGuide",
      "petReaction",
    ]);
    for (const k of Object.keys(s)) {
      if (!allowed.has(k)) throw new Error(`Unknown prop state field: ${k}`);
    }
    if (typeof s.id !== "string" || !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(s.id) || s.id === "idle") {
      throw new Error(`Invalid prop state id: ${String(s.id)}`);
    }
    if (ids.has(s.id)) throw new Error(`Duplicate prop state id: ${s.id}`);
    ids.add(s.id);
    if (typeof s.label !== "string" || !s.label.trim() || s.label.length > 48) {
      throw new Error(`Invalid prop state label for ${s.id}`);
    }
    const out: PropStateSpec = { id: s.id, label: s.label.trim() };
    if (s.description !== undefined) {
      if (typeof s.description !== "string" || s.description.length > 160) {
        throw new Error(`Invalid prop state description for ${s.id}`);
      }
      out.description = s.description;
    }
    if (s.defaultIntensity !== undefined) {
      out.defaultIntensity = assertFiniteNum(s.defaultIntensity, 0, 1, `states.${s.id}.defaultIntensity`);
    }
    if (s.defaultTempo !== undefined) {
      out.defaultTempo = assertFiniteNum(s.defaultTempo, 0.25, 3, `states.${s.id}.defaultTempo`);
    }
    if (s.handGuide !== undefined) {
      out.handGuide = validateHandGuideData(s.handGuide, true);
    }
    if (s.petReaction !== undefined) {
      if (!s.petReaction || typeof s.petReaction !== "object" || Array.isArray(s.petReaction)) {
        throw new Error(`Invalid petReaction for ${s.id}`);
      }
      const r = s.petReaction as Record<string, unknown>;
      const rAllowed = new Set([
        "headPitch",
        "headSway",
        "bodyBounce",
        "rhythmHz",
        "faceCue",
        "handDrive",
        "handPattern",
      ]);
      for (const k of Object.keys(r)) {
        if (!rAllowed.has(k)) throw new Error(`Unknown petReaction field: ${k}`);
      }
      out.petReaction = {
        ...(r.headPitch !== undefined
          ? { headPitch: assertFiniteNum(r.headPitch, -1, 1, "petReaction.headPitch") }
          : {}),
        ...(r.headSway !== undefined
          ? { headSway: assertFiniteNum(r.headSway, 0, 1, "petReaction.headSway") }
          : {}),
        ...(r.bodyBounce !== undefined
          ? { bodyBounce: assertFiniteNum(r.bodyBounce, 0, 1, "petReaction.bodyBounce") }
          : {}),
        ...(r.rhythmHz !== undefined
          ? { rhythmHz: assertFiniteNum(r.rhythmHz, 0, 8, "petReaction.rhythmHz") }
          : {}),
        ...(r.faceCue !== undefined
          ? (() => {
              if (typeof r.faceCue !== "string" || !FACE_CUES.has(r.faceCue)) {
                throw new Error(`Invalid petReaction.faceCue: ${String(r.faceCue)}`);
              }
              return { faceCue: r.faceCue as NonNullable<PropStateSpec["petReaction"]>["faceCue"] };
            })()
          : {}),
        ...(r.handDrive !== undefined
          ? { handDrive: assertFiniteNum(r.handDrive, 0, 1, "petReaction.handDrive") }
          : {}),
        ...(r.handPattern !== undefined
          ? (() => {
              if (typeof r.handPattern !== "string" || !HAND_PATTERNS.has(r.handPattern)) {
                throw new Error(`Invalid petReaction.handPattern: ${String(r.handPattern)}`);
              }
              return { handPattern: r.handPattern as NonNullable<PropStateSpec["petReaction"]>["handPattern"] };
            })()
          : {}),
      };
    }
    return out;
  });
}

function validateHitAreaData(value: unknown): AttachmentHitBox {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid hitArea");
  }
  const h = value as Record<string, unknown>;
  const x = h.x !== undefined ? assertFiniteNum(h.x, -3, 3, "hitArea.x") : undefined;
  const y = h.y !== undefined ? assertFiniteNum(h.y, -3, 3, "hitArea.y") : undefined;
  if ("radius" in h) {
    if (Object.keys(h).some((k) => !["x", "y", "radius"].includes(k))) {
      throw new Error("Invalid hitArea fields");
    }
    return {
      ...(x !== undefined ? { x } : {}),
      ...(y !== undefined ? { y } : {}),
      radius: assertFiniteNum(h.radius, 0.05, 3, "hitArea.radius"),
    };
  }
  if (Object.keys(h).some((k) => !["x", "y", "width", "height"].includes(k))) {
    throw new Error("Invalid hitArea fields");
  }
  return {
    ...(x !== undefined ? { x } : {}),
    ...(y !== undefined ? { y } : {}),
    width: assertFiniteNum(h.width, 0.05, 4, "hitArea.width"),
    height: assertFiniteNum(h.height, 0.05, 4, "hitArea.height"),
  };
}

function assertSafeAttachmentColor(v: unknown, label: string) {
  if (v === undefined) return;
  if (typeof v !== "string" || (!SEMANTIC_COLORS.has(v) && !COLOR_HEX_RE.test(v))) {
    throw new Error(`Invalid ${label}: ${String(v)}`);
  }
}

function validateEyeRigData(value: unknown): EyeRigConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid eyeRig");
  }
  const e = value as Record<string, unknown>;
  for (const k of Object.keys(e)) {
    if (!["autoBlink", "autoScale", "autoTilt", "pupilRange"].includes(k)) {
      throw new Error(`Unknown eyeRig field: ${k}`);
    }
  }
  const out: EyeRigConfig = {};
  if (e.autoBlink !== undefined) {
    if (e.autoBlink !== "squash" && e.autoBlink !== "clip" && e.autoBlink !== "none") {
      throw new Error(`Invalid eyeRig.autoBlink: ${String(e.autoBlink)}`);
    }
    out.autoBlink = e.autoBlink;
  }
  if (e.autoScale !== undefined) {
    if (typeof e.autoScale !== "boolean") throw new Error("Invalid eyeRig.autoScale");
    out.autoScale = e.autoScale;
  }
  if (e.autoTilt !== undefined) {
    if (typeof e.autoTilt !== "boolean") throw new Error("Invalid eyeRig.autoTilt");
    out.autoTilt = e.autoTilt;
  }
  if (e.pupilRange !== undefined) {
    if (
      !Array.isArray(e.pupilRange) ||
      e.pupilRange.length !== 2 ||
      typeof e.pupilRange[0] !== "number" ||
      typeof e.pupilRange[1] !== "number" ||
      !Number.isFinite(e.pupilRange[0]) ||
      !Number.isFinite(e.pupilRange[1]) ||
      e.pupilRange[0] < 0 ||
      e.pupilRange[0] > 0.25 ||
      e.pupilRange[1] < 0 ||
      e.pupilRange[1] > 0.25
    ) {
      throw new Error("Invalid eyeRig.pupilRange");
    }
    out.pupilRange = [e.pupilRange[0], e.pupilRange[1]];
  }
  return out;
}

/**
 * Strictly validate a pure-JSON DeclarativeAttachmentData object (accessory, custom eye, or interactive prop).
 * Rejects functions, unsafe keys, unbounded coordinates, invalid colors, invalid clipTo refs, and malformed scene channels.
 */
export function validateDeclarativeAttachment(value: unknown): DeclarativeAttachmentData {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid declarative attachment");
  }
  const d = value as Record<string, unknown>;
  const allowedTop = new Set([
    "version",
    "id",
    "name",
    "mount",
    "slot",
    "parameters",
    "scaleParameter",
    "liftParameter",
    "space",
    "defaultColor",
    "replacesEyes",
    "eyeRig",
    "handGuide",
    "states",
    "hitArea",
    "scene",
  ]);
  for (const k of Object.keys(d)) {
    if (!allowedTop.has(k)) throw new Error(`Unknown attachment field: ${k}`);
  }
  if (d.version !== 1) throw new Error("Declarative attachment requires version: 1");
  if (typeof d.id !== "string" || !DECLARATIVE_ID_RE.test(d.id)) {
    throw new Error(`Invalid attachment id: ${String(d.id)}`);
  }
  if (d.name !== undefined && (typeof d.name !== "string" || !d.name.trim() || d.name.length > 64)) {
    throw new Error("Invalid attachment name");
  }
  if (typeof d.mount !== "string" || !DECLARATIVE_MOUNT_RE.test(d.mount)) {
    throw new Error(`Invalid attachment mount: ${String(d.mount)}`);
  }
  if (typeof d.slot !== "string" || !DECLARATIVE_SLOT_RE.test(d.slot)) {
    throw new Error(`Invalid attachment slot: ${String(d.slot)}`);
  }
  if (d.space !== undefined && d.space !== "projected" && d.space !== "flat") {
    throw new Error("Invalid attachment space");
  }
  if (d.defaultColor !== undefined) {
    assertSafeAttachmentColor(d.defaultColor, "defaultColor");
    if (d.defaultColor === "none") throw new Error("Invalid defaultColor: none");
  }
  if (d.replacesEyes !== undefined && typeof d.replacesEyes !== "boolean") {
    throw new Error("Invalid replacesEyes");
  }

  let parameters: DeclarativeAttachmentData["parameters"];
  if (d.parameters !== undefined) {
    if (!d.parameters || typeof d.parameters !== "object" || Array.isArray(d.parameters)) {
      throw new Error("Invalid attachment parameters");
    }
    const entries = Object.entries(d.parameters as Record<string, unknown>);
    if (entries.length > 8) throw new Error("At most 8 attachment parameters");
    parameters = {};
    for (const [pk, pv] of entries) {
      if (!/^[a-zA-Z][\w-]{0,31}$/.test(pk) || !pv || typeof pv !== "object" || Array.isArray(pv)) {
        throw new Error(`Invalid attachment parameter: ${pk}`);
      }
      const rule = pv as Record<string, unknown>;
      const min = assertFiniteNum(rule.min, -100, 100, `parameters.${pk}.min`);
      const max = assertFiniteNum(rule.max, min, 100, `parameters.${pk}.max`);
      const def = assertFiniteNum(rule.default, min, max, `parameters.${pk}.default`);
      parameters[pk] = { min, max, default: def };
    }
  }
  if (d.scaleParameter !== undefined) {
    if (typeof d.scaleParameter !== "string" || !parameters?.[d.scaleParameter]) {
      throw new Error("Unknown scene scale parameter");
    }
  }
  if (d.liftParameter !== undefined) {
    if (typeof d.liftParameter !== "string" || !parameters?.[d.liftParameter]) {
      throw new Error("Unknown scene lift parameter");
    }
  }

  if (typeof d.scene === "function") {
    throw new Error("Declarative attachment scene must be pure JSON, not a function");
  }
  if (!d.scene || typeof d.scene !== "object" || Array.isArray(d.scene)) {
    throw new Error("Invalid attachment scene");
  }
  const scene = d.scene as AttachmentScene & Record<string, unknown>;
  if (scene.version !== 1 || !Array.isArray(scene.nodes) || scene.nodes.length === 0 || scene.nodes.length > 64) {
    throw new Error("Declarative attachment scene requires version: 1 and 1–64 nodes");
  }
  for (const k of Object.keys(scene)) {
    if (!["version", "nodes", "variables", "channels"].includes(k)) {
      throw new Error(`Unknown scene field: ${k}`);
    }
  }
  const nodeIds = new Set<string>();
  const clipCapableIds = new Set<string>();
  for (const node of scene.nodes) {
    if (!node || typeof node !== "object" || Array.isArray(node)) {
      throw new Error("Invalid scene node");
    }
    if (typeof node.id !== "string" || !/^[a-zA-Z0-9_-]{1,48}$/.test(node.id) || nodeIds.has(node.id)) {
      throw new Error(`Invalid or duplicate node id: ${String((node as { id?: unknown }).id)}`);
    }
    nodeIds.add(node.id);
    if (!("kind" in node && node.kind === "mesh")) {
      const n = node as AttachmentNode;
      if (!n.attrs || typeof n.attrs !== "object") throw new Error(`Missing attrs on node ${n.id}`);
      assertSafeAttachmentColor(n.attrs.fill, `nodes.${n.id}.attrs.fill`);
      assertSafeAttachmentColor(n.attrs.stroke, `nodes.${n.id}.attrs.stroke`);
      if (n.attrs.opacity !== undefined) {
        assertFiniteNum(n.attrs.opacity, 0, 1, `nodes.${n.id}.attrs.opacity`);
      }
      if (n.attrs["stroke-width"] !== undefined) {
        assertFiniteNum(n.attrs["stroke-width"], 0, 1.2, `nodes.${n.id}.attrs.stroke-width`);
      }
      if (
        n.attrs["fill-rule"] !== undefined &&
        n.attrs["fill-rule"] !== "nonzero" &&
        n.attrs["fill-rule"] !== "evenodd"
      ) {
        throw new Error(`Invalid fill-rule on node ${n.id}`);
      }
      if (n.attrs["stroke-dasharray"] !== undefined) {
        const rawDash = n.attrs["stroke-dasharray"];
        const validDash =
          typeof rawDash === "string"
            ? DASHARRAY_RE.test(rawDash)
            : Array.isArray(rawDash) &&
              rawDash.length > 0 &&
              rawDash.length <= 12 &&
              rawDash.every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0);
        if (!validDash) {
          throw new Error(`Invalid stroke-dasharray on node ${n.id}`);
        }
      }
      if (n.attrs["stroke-dashoffset"] !== undefined) {
        assertFiniteNum(n.attrs["stroke-dashoffset"], -100, 100, `nodes.${n.id}.attrs.stroke-dashoffset`);
      }
      if (n.gradient !== undefined) {
        const ng = n.gradient as AttachmentNodeGradient & Record<string, unknown>;
        if (!ng || typeof ng !== "object" || Array.isArray(ng)) {
          throw new Error(`Invalid gradient on node ${n.id}`);
        }
        if (ng.kind !== "linear" && ng.kind !== "radial") {
          throw new Error(`Invalid gradient kind on node ${n.id}`);
        }
        if (!Array.isArray(ng.stops) || ng.stops.length < 2 || ng.stops.length > 4) {
          throw new Error(`Node gradient requires 2–4 stops on ${n.id}`);
        }
        for (let si = 0; si < ng.stops.length; si++) {
          const st = ng.stops[si]!;
          if (!st || typeof st !== "object") {
            throw new Error(`Invalid gradient stop ${si} on ${n.id}`);
          }
          assertFiniteNum(st.offset, 0, 1, `nodes.${n.id}.gradient.stops[${si}].offset`);
          assertSafeAttachmentColor(st.color, `nodes.${n.id}.gradient.stops[${si}].color`);
          if (st.opacity !== undefined) {
            assertFiniteNum(st.opacity, 0, 1, `nodes.${n.id}.gradient.stops[${si}].opacity`);
          }
        }
        if (ng.angle !== undefined) {
          assertFiniteNum(ng.angle, -360, 360, `nodes.${n.id}.gradient.angle`);
        }
        if (ng.radius !== undefined) {
          assertFiniteNum(ng.radius, 0.1, 2.5, `nodes.${n.id}.gradient.radius`);
        }
        if (ng.center !== undefined) {
          if (
            !Array.isArray(ng.center) ||
            ng.center.length !== 2 ||
            !ng.center.every((c) => typeof c === "number" && Number.isFinite(c) && c >= -1 && c <= 2)
          ) {
            throw new Error(`Invalid gradient center on node ${n.id}`);
          }
        }
      }
      if (n.mirrorX !== undefined && typeof n.mirrorX !== "boolean") {
        throw new Error(`Invalid mirrorX on node ${n.id}`);
      }
      if (n.clipOnly !== undefined && typeof n.clipOnly !== "boolean") {
        throw new Error(`Invalid clipOnly on node ${n.id}`);
      }
      if (n.role !== undefined && (typeof n.role !== "string" || !EYE_ROLES.has(n.role))) {
        throw new Error(`Invalid role on node ${n.id}: ${String(n.role)}`);
      }
      if (n.moods !== undefined) {
        if (
          !Array.isArray(n.moods) ||
          n.moods.length === 0 ||
          n.moods.length > FACE_MOODS.length ||
          n.moods.some((m) => typeof m !== "string" || !VALID_FACE_MOODS.has(m))
        ) {
          throw new Error(`Invalid moods on node ${n.id}`);
        }
      }
      if (n.clipTo !== undefined) {
        if (typeof n.clipTo !== "string" || !clipCapableIds.has(n.clipTo)) {
          throw new Error(`Invalid clipTo reference on node ${n.id}: ${String(n.clipTo)} (must reference an earlier closed node)`);
        }
      }
      const g = n.geometry;
      const isClosedClipCandidate =
        g &&
        typeof g === "object" &&
        g.kind !== "bridge" &&
        !(g.kind === "polyline" && !g.closed) &&
        !(g.kind === "ellipse" && g.arc !== undefined);
      if (isClosedClipCandidate) {
        clipCapableIds.add(n.id);
      }
    }
  }
  validateSceneChannels(scene);

  return structuredClone({
    version: 1,
    id: d.id,
    ...(d.name !== undefined ? { name: (d.name as string).trim() } : {}),
    mount: d.mount,
    slot: d.slot,
    ...(parameters ? { parameters } : {}),
    ...(d.scaleParameter !== undefined ? { scaleParameter: d.scaleParameter as string } : {}),
    ...(d.liftParameter !== undefined ? { liftParameter: d.liftParameter as string } : {}),
    ...(d.space !== undefined ? { space: d.space as "projected" | "flat" } : {}),
    ...(d.defaultColor !== undefined ? { defaultColor: d.defaultColor as string } : {}),
    ...(d.replacesEyes !== undefined ? { replacesEyes: d.replacesEyes as boolean } : {}),
    ...(d.eyeRig !== undefined ? { eyeRig: validateEyeRigData(d.eyeRig) } : {}),
    ...(d.handGuide !== undefined ? { handGuide: validateHandGuideData(d.handGuide) } : {}),
    ...(d.states !== undefined ? { states: validatePropStatesData(d.states) } : {}),
    ...(d.hitArea !== undefined ? { hitArea: validateHitAreaData(d.hitArea) } : {}),
    scene,
  });
}

/**
 * Compile and dry-run validate a pure-JSON DeclarativeAttachmentData into a live Attachment.
 * Guarantees zero executable code and fails fast before registration if geometry or channels are invalid.
 */
export function defineDeclarativeAttachment(value: unknown): Attachment {
  const data = validateDeclarativeAttachment(value);
  const att = defineAttachment(data);
  // Dry-run sample on a neutral volume/surface mount frame (with L/R members for paired mounts)
  // so malformed SVG paths, bad channel paths, or non-finite geometry fail atomically at load time!
  const unitMount = (cx: number, cy: number): import("./attachments.js").MountFrame => ({
    kind: "frame",
    version: 1,
    matrix: [100, 0, 0, 100, cx, cy],
    visibility: 1,
    surface: [0, 0],
    volume: {
      origin: { x: cx, y: cy },
      originDepth: 1,
      scale: 100,
      right: [1, 0, 0],
      down: [0, 1, 0],
      forward: [0, 0, 1],
    },
  });
  const mockFrame: import("./attachments.js").MountFrame = {
    ...unitMount(0, 0),
    members: {
      left: unitMount(-40, 0),
      right: unitMount(40, 0),
    },
  };
  const defaults = Object.fromEntries(
    Object.entries(data.parameters ?? {}).map(([k, r]) => [k, r.default]),
  );
  const dryCtx = createMountContext(
    mockFrame,
    0.25,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    {
      state: data.states?.[0]?.id ?? "idle",
      blend: 1,
      intensity: data.states?.[0] ? (data.states[0].defaultIntensity ?? 1) : 0,
      tempo: data.states?.[0]?.defaultTempo ?? 1,
      phase: 0.5,
      elapsed: 0.25,
      active: Boolean(data.states?.length),
    },
    NEUTRAL_FACE_TELEMETRY,
    (cid) => `dry-clip-${cid}`,
    (gid) => `dry-grad-${gid}`,
  );
  const shapes = att.sample(dryCtx, defaults);
  if (!Array.isArray(shapes) || shapes.length === 0) {
    throw new Error(`Declarative attachment produced no shapes: ${data.id}`);
  }
  return att;
}
