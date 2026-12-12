import {blendMountFrames} from "./attachments.js";
import type { SvgResource } from "./resources.js";
import { identity2D, type Affine2D, type Vec3 } from "./bindings.js";
import type { FaceTelemetry, Frame, Shape, SurfaceMaterial } from "./index.js";
const num = /-?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][+-]?\d+)?/g;
function interpolate(
  a: string | number,
  b: string | number,
  k: number,
): string | number | null {
  if (a === b) return b;
  if (typeof a === "number" && typeof b === "number") return a + (b - a) * k;
  if (typeof a !== "string" || typeof b !== "string") return null;
  if (/^#[\da-f]{6}$/i.test(a) && /^#[\da-f]{6}$/i.test(b))
    return (
      "#" +
      [1, 3, 5]
        .map((i) =>
          Math.round(
            parseInt(a.slice(i, i + 2), 16) * (1 - k) +
              parseInt(b.slice(i, i + 2), 16) * k,
          )
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  // Only interpolate compatible path command structures. Arc flags are discrete.
  if (
    !/^[Mm]/.test(a) ||
    /[Aa]/.test(a + b) ||
    a.replace(num, "#") !== b.replace(num, "#")
  )
    return null;
  const av = a.match(num)!.map(Number);
  let i = 0;
  return b.replace(num, (v) => String(av[i]! + (Number(v) - av[i++]!) * k));
}
function fade(shape: Shape, weight: number, id = shape.id): Shape {
  return {
    ...shape,
    id,
    attrs: {
      ...shape.attrs,
      opacity: Number(shape.attrs.opacity ?? 1) * weight,
    },
  };
}
function blendSurface(
  a: SurfaceMaterial | undefined,
  b: SurfaceMaterial | undefined,
  k: number,
): SurfaceMaterial | undefined {
  if (!a && !b) return undefined;
  if (!b) return { ...a!, alpha: a!.alpha * (1 - k) };
  if (!a) return { ...b, alpha: b.alpha * k };
  if (a.kind !== b.kind || a.contour.length !== b.contour.length)
    return k < 0.5
      ? { ...a, alpha: a.alpha * (1 - k * 2) }
      : { ...b, alpha: b.alpha * ((k - 0.5) * 2) };
  const lerp = (x: number, y: number) => x + (y - x) * k;
  const norm = (v: Vec3, fallback: Vec3): Vec3 => {
    const l = Math.hypot(v[0], v[1], v[2]);
    return l > 1e-6 ? [v[0] / l, v[1] / l, v[2] / l] : fallback;
  };
  const lerpV = (u: Vec3, v: Vec3): Vec3 => [
    lerp(u[0], v[0]),
    lerp(u[1], v[1]),
    lerp(u[2], v[2]),
  ];
  const forward = norm(lerpV(a.basis.forward, b.basis.forward), [0, 0, 1]);
  const rawR = lerpV(a.basis.right, b.basis.right);
  const proj = rawR[0] * forward[0] + rawR[1] * forward[1] + rawR[2] * forward[2];
  const right = norm(
    [rawR[0] - forward[0] * proj, rawR[1] - forward[1] * proj, rawR[2] - forward[2] * proj],
    [1, 0, 0],
  );
  const down: Vec3 = [
    forward[1] * right[2] - forward[2] * right[1],
    forward[2] * right[0] - forward[0] * right[2],
    forward[0] * right[1] - forward[1] * right[0],
  ];
  return {
    ...b,
    color: String(interpolate(a.color, b.color, k) ?? b.color),
    paper: String(interpolate(a.paper, b.paper, k) ?? b.paper),
    alpha: lerp(a.alpha, b.alpha),
    center: { x: lerp(a.center.x, b.center.x), y: lerp(a.center.y, b.center.y) },
    radii: { x: lerp(a.radii.x, b.radii.x), y: lerp(a.radii.y, b.radii.y) },
    basis: { right, down, forward },
    contour: b.contour.map((p, i) => ({
      x: lerp(a.contour[i]!.x, p.x),
      y: lerp(a.contour[i]!.y, p.y),
    })),
    eyes:
      a.eyes.length === b.eyes.length
        ? b.eyes.map((e, i) => ({
            x: lerp(a.eyes[i]!.x, e.x),
            y: lerp(a.eyes[i]!.y, e.y),
            rx: lerp(a.eyes[i]!.rx, e.rx),
            ry: lerp(a.eyes[i]!.ry, e.ry),
            alpha: lerp(a.eyes[i]!.alpha, e.alpha),
          }))
        : b.eyes,
  };
}
/** Fixed-topology geometry morph; unmatched/incompatible shapes crossfade. */
export function blendFrames(a: Frame, b: Frame, k: number): Frame {
  if (k <= 0) return structuredClone(a);
  if (k >= 1) return structuredClone(b);
  const from = new Map(a.shapes.map((s) => [s.id, s])),
    shapes: Shape[] = [];
  const ids = new Set([...a.shapes, ...b.shapes].map((s) => s.id));
  const outgoing = (s: Shape) => {
    let id = s.id + "~out";
    while (ids.has(id)) id += "~";
    ids.add(id);
    return fade(s, 1 - k, id);
  };
  for (const target of b.shapes) {
    const source = from.get(target.id);
    from.delete(target.id);
    if (!source) {
      shapes.push(fade(target, k));
      continue;
    }
    const attrs: Shape["attrs"] = {};
    let compatible = source.kind === target.kind;
    const keys = new Set([
      ...Object.keys(source.attrs),
      ...Object.keys(target.attrs),
    ]);
    for (const key of keys) {
      const x = source.attrs[key] ?? (key === "opacity" ? 1 : undefined),
        y = target.attrs[key] ?? (key === "opacity" ? 1 : undefined);
      const v =
        x === undefined || y === undefined ? null : interpolate(x, y, k);
      if (v === null) {
        compatible = false;
        break;
      }
      attrs[key] = v;
    }
    if (compatible) {
      const fromMatrix = source.transform ?? identity2D,
        toMatrix = target.transform ?? identity2D;
      const transform =
        source.transform || target.transform
          ? (fromMatrix.map(
              (v, i) => v + (toMatrix[i]! - v) * k,
            ) as unknown as Affine2D)
          : undefined;
      shapes.push({ ...target, attrs, ...(transform ? { transform } : {}) });
    } else shapes.push(outgoing(source), fade(target, k));
  }
  for (const s of from.values()) shapes.push(fade(s, 1 - k));
  const bounds = { ...b.bounds };
  for (const key of ["x", "y", "width", "height"] as const)
    bounds[key] = a.bounds[key] + (b.bounds[key] - a.bounds[key]) * k;
  const resources: SvgResource[] = [];
  const previous = new Map((a.resources ?? []).map((r) => [r.id, r]));
  for (const next of b.resources ?? []) {
    const old = previous.get(next.id);
    previous.delete(next.id);
    if (
      (old?.kind === "mask" && next.kind === "mask") ||
      (old?.kind === "clipPath" && next.kind === "clipPath")
    )
      resources.push({
        ...next,
        shapes: blendFrames(
          { shapes: old.shapes, anchors: [], bounds: a.bounds },
          { shapes: next.shapes, anchors: [], bounds: b.bounds },
          k,
        ).shapes,
      });
    else if (
      old?.kind === "linearGradient" &&
      next.kind === "linearGradient" &&
      old.stops.length === next.stops.length
    ) {
      resources.push({
        ...next,
        x1: old.x1 + (next.x1 - old.x1) * k,
        y1: old.y1 + (next.y1 - old.y1) * k,
        x2: old.x2 + (next.x2 - old.x2) * k,
        y2: old.y2 + (next.y2 - old.y2) * k,
        stops: next.stops.map((v, i) => {
          const prev = old.stops[i]!;
          const opacity =
            prev.opacity !== undefined || v.opacity !== undefined
              ? (prev.opacity ?? 1) + ((v.opacity ?? 1) - (prev.opacity ?? 1)) * k
              : undefined;
          return {
            offset: prev.offset + (v.offset - prev.offset) * k,
            color: interpolate(prev.color, v.color, k) as string,
            ...(opacity !== undefined ? { opacity } : {}),
          };
        }),
      });
    } else resources.push(next);
  }
  resources.push(...previous.values());
  const palette =
    a.palette && b.palette
      ? {
          ink: String(interpolate(a.palette.ink, b.palette.ink, k) ?? b.palette.ink),
          paper: String(interpolate(a.palette.paper, b.palette.paper, k) ?? b.palette.paper),
        }
      : (b.palette ?? a.palette);
  const surface = blendSurface(a.surface, b.surface, k);
  const lerpN = (x: number, y: number) => x + (y - x) * k;
  const face: FaceTelemetry | undefined =
    a.face && b.face
      ? {
          openLeft: lerpN(a.face.openLeft, b.face.openLeft),
          openRight: lerpN(a.face.openRight, b.face.openRight),
          smileLeft: lerpN(a.face.smileLeft, b.face.smileLeft),
          smileRight: lerpN(a.face.smileRight, b.face.smileRight),
          heartLeft: lerpN(a.face.heartLeft, b.face.heartLeft),
          heartRight: lerpN(a.face.heartRight, b.face.heartRight),
          tiltLeft: lerpN(a.face.tiltLeft, b.face.tiltLeft),
          tiltRight: lerpN(a.face.tiltRight, b.face.tiltRight),
          lookX: lerpN(a.face.lookX, b.face.lookX),
          lookY: lerpN(a.face.lookY, b.face.lookY),
          pupilScale: lerpN(a.face.pupilScale, b.face.pupilScale),
          scaleX: lerpN(a.face.scaleX, b.face.scaleX),
          scaleY: lerpN(a.face.scaleY, b.face.scaleY),
          alpha: lerpN(a.face.alpha, b.face.alpha),
          mood: k < 0.5 ? a.face.mood : b.face.mood,
        }
      : (b.face ?? a.face);
  return {
    ...(resources.length ? { resources } : {}),
    ...(surface ? { surface } : {}),
    ...(b.viewBox ? { viewBox: b.viewBox } : {}),
    ...(palette ? { palette } : {}),
    shapes,
    ...(b.hitArea ? {hitArea:b.hitArea} : {}),
    ...((a.mounts||b.mounts)?{mounts:blendMountFrames(a.mounts,b.mounts,k)}:{}),
    ...(b.slots?{slots:Object.fromEntries(Object.entries(b.slots).map(([id,index])=>[id,index===b.shapes.length?shapes.length:index]))}:{}),
    ...(b.slotMasks?{slotMasks:b.slotMasks}:{}),
    ...(b.input?{input:b.input}:{}),
    ...(b.audio?{audio:b.audio}:{}),
    ...(b.propState?{propState:b.propState}:{}),
    ...(face?{face}:{}),
    ...(b.nativeEyes?{nativeEyes:b.nativeEyes}:{}),
    bounds,
    anchors:
      a.anchors.length === b.anchors.length
        ? b.anchors.map((p, i) => ({
            x: a.anchors[i]!.x + (p.x - a.anchors[i]!.x) * k,
            y: a.anchors[i]!.y + (p.y - a.anchors[i]!.y) * k,
          }))
        : b.anchors,
  };
}
