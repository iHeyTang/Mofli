import type {
  Affine2D,
  MountFrames,
  Point,
  Shape,
  SkinSurfaceStyle,
  SurfaceEye,
  SurfaceGradient,
  SurfaceMaterial,
  SurfaceMaterialKind,
  SvgResource,
  Vec3,
} from "@mofli/core";
import type { RenderedEye } from "./vendor/engine.js";

export const BODY_MATERIALS = [
  "matte",
  "fluffy",
  "felt",
  "velvet",
  "clay",
  "vinyl",
  "ceramic",
  "paper",
] as const;

export type BodyMaterial = (typeof BODY_MATERIALS)[number];

export interface BodySurfaceOutput {
  surface: SurfaceMaterial;
  resources: SvgResource[];
  eyeOverlays: Shape[];
}

const NUM_RE = /-?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][+-]?\d+)?/g;

/**
 * Extract closed contour vertices from Bloub's bodyPath (typically 64 cubic Bezier segments).
 * Also handles general M/L/C/Q paths cleanly.
 */
function extractContour(bodyPath: string): Point[] {
  const cmds = bodyPath.match(/[A-Za-z][^A-Za-z]*/g);
  if (!cmds) return [];
  const pts: Point[] = [];
  let cx = 0,
    cy = 0;

  for (const raw of cmds) {
    const type = raw[0]!;
    const nums = raw.slice(1).match(NUM_RE)?.map(Number) ?? [];
    if (type === "M" && nums.length >= 2) {
      cx = nums[0]!;
      cy = nums[1]!;
      pts.push({ x: cx, y: cy });
      for (let i = 2; i + 1 < nums.length; i += 2) {
        cx = nums[i]!;
        cy = nums[i + 1]!;
        pts.push({ x: cx, y: cy });
      }
    } else if (type === "C" && nums.length >= 6) {
      for (let i = 0; i + 5 < nums.length; i += 6) {
        cx = nums[i + 4]!;
        cy = nums[i + 5]!;
        pts.push({ x: cx, y: cy });
      }
    } else if (type === "Q" && nums.length >= 4) {
      for (let i = 0; i + 3 < nums.length; i += 4) {
        cx = nums[i + 2]!;
        cy = nums[i + 3]!;
        pts.push({ x: cx, y: cy });
      }
    } else if (type === "L" && nums.length >= 2) {
      for (let i = 0; i + 1 < nums.length; i += 2) {
        cx = nums[i]!;
        cy = nums[i + 1]!;
        pts.push({ x: cx, y: cy });
      }
    } else if (type === "A" && nums.length >= 7) {
      for (let i = 0; i + 6 < nums.length; i += 7) {
        cx = nums[i + 5]!;
        cy = nums[i + 6]!;
        pts.push({ x: cx, y: cy });
      }
    }
  }

  // Drop duplicated closing point equal to start point
  if (
    pts.length > 3 &&
    Math.hypot(
      pts[0]!.x - pts[pts.length - 1]!.x,
      pts[0]!.y - pts[pts.length - 1]!.y,
    ) < 0.05
  ) {
    pts.pop();
  }

  if (pts.length < 3) return [];
  if (pts.length <= 64) return pts;

  // Downsample evenly to 64 vertices if an unusual path has more
  const sampled: Point[] = [];
  for (let i = 0; i < 64; i++) {
    sampled.push(pts[Math.floor((i * pts.length) / 64)]!);
  }
  return sampled;
}

function measureContour(pts: readonly Point[]) {
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity,
    sumX = 0,
    sumY = 0;
  for (const p of pts) {
    sumX += p.x;
    sumY += p.y;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    center: { x: sumX / pts.length, y: sumY / pts.length },
    radii: {
      x: Math.max(12, (maxX - minX) / 2),
      y: Math.max(12, (maxY - minY) / 2),
    },
  };
}

function toVec3(v: readonly number[] | undefined, fallback: Vec3): Vec3 {
  if (!v || v.length < 3) return fallback;
  const x = v[0]!,
    y = v[1]!,
    z = v[2]!;
  const len = Math.hypot(x, y, z);
  return len > 1e-6 ? [x / len, y / len, z / len] : fallback;
}

function extractBasis(mounts?: MountFrames): {
  right: Vec3;
  down: Vec3;
  forward: Vec3;
} {
  const vol = mounts?.["head.crown"]?.volume ?? mounts?.["head.eyes"]?.volume;
  if (!vol)
    return {
      right: [1, 0, 0],
      down: [0, 1, 0],
      forward: [0, 0, 1],
    };
  return {
    right: toVec3(vol.right, [1, 0, 0]),
    down: toVec3(vol.down, [0, 1, 0]),
    forward: toVec3(vol.forward, [0, 0, 1]),
  };
}

function parseEyeMatrix(matrix: string): Affine2D {
  return matrix
    .slice(7, -1)
    .split(",")
    .map(Number) as unknown as Affine2D;
}

function extractSurfaceEye(eye: RenderedEye): SurfaceEye {
  const m = parseEyeMatrix(eye.matrix);
  const scaleX = Math.hypot(m[0], m[1]);
  const scaleY = Math.hypot(m[2], m[3]);

  // Estimate local eye half-extents from path numeric coordinates
  let maxLocalX = 6,
    maxLocalY = 8;
  const startArc = /^M([-\d.]+)\s+([-\d.]+)A([-\d.]+)\s+([-\d.]+)/.exec(eye.d);
  if (startArc) {
    maxLocalX = Math.max(2, Math.abs(Number(startArc[1])));
    maxLocalY = Math.max(2, Math.abs(Number(startArc[4]) - Number(startArc[2])));
  } else {
    const nums = eye.d.match(NUM_RE)?.map(Number) ?? [];
    if (nums.length >= 4) {
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      for (let i = 0; i + 1 < nums.length; i += 2) {
        const x = nums[i]!,
          y = nums[i + 1]!;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (Number.isFinite(minX) && maxX > minX)
        maxLocalX = Math.max(2, (maxX - minX) / 2);
      if (Number.isFinite(minY) && maxY > minY)
        maxLocalY = Math.max(2, (maxY - minY) / 2);
    }
  }

  return {
    x: m[4],
    y: m[5],
    rx: Math.max(2.5, Math.min(48, maxLocalX * scaleX)),
    ry: Math.max(2.5, Math.min(48, maxLocalY * scaleY)),
    alpha: Math.max(0, Math.min(1, eye.alpha)),
  };
}

/**
 * Build an instance-local SVG gradient resource anchored to the live body bounds
 * so multi-color gradients follow hops, squashes, and shape changes in matte & Canvas2D modes.
 */
export function buildBodyGradientResource(
  bodyPath: string,
  gradient: SurfaceGradient,
  id = "body-gradient",
): SvgResource | null {
  if (!gradient.stops || gradient.stops.length < 2) return null;
  const contour = extractContour(bodyPath);
  const { center, radii } =
    contour.length >= 3
      ? measureContour(contour)
      : { center: { x: 0, y: 0 }, radii: { x: 92, y: 84 } };
  const stops = gradient.stops.map((st) => ({
    offset: st.offset,
    color: st.color,
  }));
  if (gradient.kind === "radial") {
    const cx = center.x + (gradient.center?.x ?? 0) * radii.x;
    const cy = center.y + (gradient.center?.y ?? -0.1) * radii.y;
    const r = Math.max(12, Math.max(radii.x, radii.y) * (gradient.radius ?? 1.05));
    return {
      id,
      kind: "radialGradient",
      cx: Math.round(cx * 100) / 100,
      cy: Math.round(cy * 100) / 100,
      r: Math.round(r * 100) / 100,
      fx: Math.round(cx * 100) / 100,
      fy: Math.round(cy * 100) / 100,
      transform: [1, 0, 0, 1, 0, 0],
      stops,
    };
  }
  const rad = ((gradient.angle ?? 90) * Math.PI) / 180;
  const dx = Math.cos(rad) * radii.x;
  const dy = Math.sin(rad) * radii.y;
  return {
    id,
    kind: "linearGradient",
    x1: Math.round((center.x - dx) * 100) / 100,
    y1: Math.round((center.y - dy) * 100) / 100,
    x2: Math.round((center.x + dx) * 100) / 100,
    y2: Math.round((center.y + dy) * 100) / 100,
    stops,
  };
}

/**
 * Build declarative GPU surface material data + crisp eye overlays for non-matte materials.
 * Returns null for "matte" to preserve bit-for-bit upstream SVG parity.
 */
export function buildBodySurface(
  material: BodyMaterial,
  bodyPath: string,
  ink: string,
  paper: string,
  bodyAlpha: number,
  eyes: readonly RenderedEye[],
  mounts?: MountFrames,
  surfaceStyle?: SkinSurfaceStyle,
): BodySurfaceOutput | null {
  if (material === "matte" || bodyAlpha <= 0.002) return null;
  const contour = extractContour(bodyPath);
  if (contour.length < 3) return null;

  const { center, radii } = measureContour(contour);
  const basis = extractBasis(mounts);
  const surfaceEyes = eyes.slice(0, 2).map(extractSurfaceEye);

  const surface: SurfaceMaterial = {
    kind: material as SurfaceMaterialKind,
    color: ink,
    paper,
    alpha: bodyAlpha,
    contour,
    center,
    radii,
    basis,
    eyes: surfaceEyes,
    replaceShapeId: "ink-body",
    paperShapeId: "paper-body",
    decalMaskId: "face-mask",
    ...(surfaceStyle?.gradient ? { gradient: surfaceStyle.gradient } : {}),
    ...(surfaceStyle?.params ? { params: surfaceStyle.params } : {}),
  };

  // Clip crisp vector eyes to the body silhouette so they stay razor-sharp above the GPU surface
  const resources: SvgResource[] = [
    {
      id: "surface-body-clip",
      kind: "mask",
      shapes: [
        {
          id: "surface-clip-silhouette",
          kind: "path",
          attrs: { d: bodyPath, fill: "#ffffff" },
        },
      ],
    },
  ];

  const eyeOverlays: Shape[] = eyes.map((eye, i) => ({
    id: `surface-eye-${i}`,
    kind: "path",
    attrs: {
      d: eye.d,
      fill: paper,
      opacity: eye.alpha * bodyAlpha,
    },
    transform: parseEyeMatrix(eye.matrix),
    mask: "surface-body-clip",
  }));

  return { surface, resources, eyeOverlays };
}
