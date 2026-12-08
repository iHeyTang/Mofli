import type { MountFrames, Shape, SvgResource } from "@mofli/core";
import { NOTIF_BLUE } from "./vendor/decor.js";

export const ACTION_FX_IDS = [
  "orbit-warmup",
  "joy-twirl",
  "boot-pulse",
  "dream-float",
] as const;

export type ActionFxId = (typeof ACTION_FX_IDS)[number];

const ACTION_FX_SET = new Set<string>(ACTION_FX_IDS);

export function hasActionFx(stateId: string): stateId is ActionFxId {
  return ACTION_FX_SET.has(stateId);
}

export interface ActionFxLayer {
  behind: Shape[];
  front: Shape[];
  resources: SvgResource[];
}

const EMPTY_FX: ActionFxLayer = { behind: [], front: [], resources: [] };

const TAU = Math.PI * 2;
// Harmonized luminous palette anchored on Bloub's iconic NOTIF_BLUE (#2496e8)
const BLUE = NOTIF_BLUE;
const SKY = "#5cc8ff";
const GREEN = "#24b463";
const MINT = "#68de98";
const AMBER = "#f5a623";
const GOLD = "#ffd166";

const round = (n: number) => Math.round(n * 100) / 100;
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

interface BodyAnchor {
  cx: number;
  cy: number;
  scale: number;
}

function bodyAnchor(
  mounts: MountFrames | undefined,
  bodyWidth: number,
  bodyHeight: number,
): BodyAnchor {
  const sideL = mounts?.["head.sides"]?.members?.left?.matrix;
  const sideR = mounts?.["head.sides"]?.members?.right?.matrix;
  const crown = mounts?.["head.crown"]?.matrix;
  const cx =
    sideL && sideR
      ? clamp((sideL[4] + sideR[4]) / 2, -26, 26)
      : crown
        ? clamp(crown[4], -26, 26)
        : 0;
  const cy = crown
    ? clamp(crown[5] + 84 * bodyHeight, -30, 22)
    : sideL && sideR
      ? clamp((sideL[5] + sideR[5]) / 2 + 52 * bodyHeight, -30, 22)
      : 0;
  const scale = clamp(Math.max(bodyWidth, bodyHeight) * 0.45 + 0.55, 0.88, 1.14);
  return { cx, cy, scale };
}

interface OrbitPoint {
  x: number;
  y: number;
  z: number;
}

function projectOrbitPoint(
  a: number,
  k: number,
  tilt: number,
  theta: number,
  cx: number,
  cy: number,
): OrbitPoint {
  const cu = Math.cos(tilt);
  const su = Math.sin(tilt);
  const kz = Math.sqrt(Math.max(0, 1 - k * k));
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  return {
    x: cx + a * (ct * cu - st * su * k),
    y: cy + a * (ct * su + st * cu * k),
    z: a * st * kz,
  };
}

interface OrbitArcSpec {
  id: string;
  a: number;
  k: number;
  tilt: number;
  spin: number;
  sweep: number;
  width: number;
  cx: number;
  cy: number;
  tailColor: string;
  headColor: string;
  tailOpacity?: number;
  headOpacity?: number;
  opacity?: number;
}

/** Orthographic 3D orbital arc split cleanly into behind-body (z < 0) and front-of-body (z >= 0) paths. */
function buildOrbitArc(spec: OrbitArcSpec): {
  behind: Shape[];
  front: Shape[];
  resource: SvgResource;
  head: OrbitPoint;
} {
  const N = 56;
  const span = spec.sweep * TAU;
  let frontD = "";
  let backD = "";
  let prevBehind: boolean | null = null;
  let tail: OrbitPoint = { x: spec.cx, y: spec.cy, z: 0 };
  let head: OrbitPoint = { x: spec.cx, y: spec.cy, z: 0 };

  for (let i = 0; i <= N; i++) {
    const th = spec.spin + (i / N) * span;
    const p = projectOrbitPoint(spec.a, spec.k, spec.tilt, th, spec.cx, spec.cy);
    if (i === 0) tail = p;
    if (i === N) head = p;
    const behind = p.z < 0;
    const sx = round(p.x);
    const sy = round(p.y);
    const cmd = behind !== prevBehind ? "M" : "L";
    if (behind) backD += `${cmd}${sx} ${sy}`;
    else frontD += `${cmd}${sx} ${sy}`;
    prevBehind = behind;
  }

  // Avoid degenerate zero-length linear gradient coordinates
  const dx = head.x - tail.x;
  const dy = head.y - tail.y;
  const x2 = Math.hypot(dx, dy) < 1 ? tail.x + 1 : head.x;
  const y2 = Math.hypot(dx, dy) < 1 ? tail.y : head.y;

  const resource: SvgResource = {
    id: spec.id,
    kind: "linearGradient",
    x1: round(tail.x),
    y1: round(tail.y),
    x2: round(x2),
    y2: round(y2),
    stops: [
      {
        offset: 0,
        color: spec.tailColor,
        opacity: spec.tailOpacity ?? 0.08,
      },
      {
        offset: 0.55,
        color: spec.tailColor,
        opacity: (spec.headOpacity ?? 0.95) * 0.72,
      },
      {
        offset: 1,
        color: spec.headColor,
        opacity: spec.headOpacity ?? 0.96,
      },
    ],
  };

  const opacity = round(spec.opacity ?? 1);
  const behind: Shape[] = backD
    ? [
        {
          id: `${spec.id}-back`,
          kind: "path",
          attrs: {
            d: backD,
            fill: "none",
            "stroke-width": round(spec.width),
            "stroke-linecap": "round",
            opacity: round(opacity * 0.84),
          },
          paint: { stroke: spec.id },
        },
      ]
    : [];
  const front: Shape[] = frontD
    ? [
        {
          id: `${spec.id}-front`,
          kind: "path",
          attrs: {
            d: frontD,
            fill: "none",
            "stroke-width": round(spec.width),
            "stroke-linecap": "round",
            opacity,
          },
          paint: { stroke: spec.id },
        },
      ]
    : [];
  return { behind, front, resource, head };
}

function sparkleShapes(
  id: string,
  x: number,
  y: number,
  r: number,
  fill: string,
  paper: string,
  opacity = 1,
): Shape[] {
  const sr = round(r);
  if (sr < 0.8 || opacity <= 0.02) return [];
  const sx = round(x);
  const sy = round(y);
  const op = round(opacity);
  const d = `M ${sx} ${round(sy - sr)} Q ${sx} ${sy} ${round(sx + sr)} ${sy} Q ${sx} ${sy} ${sx} ${round(sy + sr)} Q ${sx} ${sy} ${round(sx - sr)} ${sy} Q ${sx} ${sy} ${sx} ${round(sy - sr)} Z`;
  return [
    {
      id: `${id}-bg`,
      kind: "path",
      attrs: {
        d,
        fill: paper,
        stroke: paper,
        "stroke-width": round(Math.max(3.2, sr * 0.45)),
        "stroke-linejoin": "round",
        opacity: op,
      },
    },
    {
      id,
      kind: "path",
      attrs: { d, fill, opacity: op },
    },
  ];
}

function beadShapes(
  id: string,
  x: number,
  y: number,
  r: number,
  fill: string,
  paper: string,
  opacity = 1,
): Shape[] {
  const sr = round(r);
  if (sr < 0.8 || opacity <= 0.02) return [];
  const sx = round(x);
  const sy = round(y);
  const op = round(opacity);
  return [
    {
      id: `${id}-bg`,
      kind: "ellipse",
      attrs: {
        cx: sx,
        cy: sy,
        rx: round(sr + 2.8),
        ry: round(sr + 2.8),
        fill: paper,
        opacity: op,
      },
    },
    {
      id,
      kind: "ellipse",
      attrs: { cx: sx, cy: sy, rx: sr, ry: sr, fill, opacity: op },
    },
  ];
}

/** Seamless, infinitely looping 3D-layered effects that preserve the user's chosen character contour and accessories. */
export function renderActionFx(
  stateId: string,
  time: number,
  duration: number,
  paper: string,
  bodyWidth = 1,
  bodyHeight = 1,
  mounts?: MountFrames,
): ActionFxLayer {
  if (!hasActionFx(stateId)) return EMPTY_FX;
  const d = Math.max(0.1, duration);
  const phase = (((time % d) + d) % d) / d;
  const angle = phase * TAU;
  const { cx, cy, scale } = bodyAnchor(mounts, bodyWidth, bodyHeight);

  switch (stateId) {
    case "orbit-warmup": {
      // 4 gyroscopic 3D orbital rings + 2 riding beads looping cleanly around the live character
      const rings = [
        {
          id: "fx-orbit-0",
          a: 126 * scale,
          k: 0.27,
          tilt: -0.42,
          turns: 1,
          offset: 0.1,
          sweep: 0.66,
          width: 6.4,
          tail: BLUE,
          head: SKY,
          bead: BLUE,
        },
        {
          id: "fx-orbit-1",
          a: 132 * scale,
          k: 0.32,
          tilt: 0.56,
          turns: -1,
          offset: 2.2,
          sweep: 0.6,
          width: 5.8,
          tail: GREEN,
          head: MINT,
          bead: null,
        },
        {
          id: "fx-orbit-2",
          a: 120 * scale,
          k: 0.22,
          tilt: 0.08,
          turns: 2,
          offset: 1.05,
          sweep: 0.52,
          width: 5.4,
          tail: AMBER,
          head: GOLD,
          bead: AMBER,
        },
        {
          id: "fx-orbit-3",
          a: 128 * scale,
          k: 0.34,
          tilt: -1.08,
          turns: 1,
          offset: 3.7,
          sweep: 0.56,
          width: 5.2,
          tail: BLUE,
          head: SKY,
          bead: null,
        },
      ];
      const behind: Shape[] = [];
      const front: Shape[] = [];
      const resources: SvgResource[] = [];
      for (const r of rings) {
        const arc = buildOrbitArc({
          id: r.id,
          a: r.a,
          k: r.k,
          tilt: r.tilt,
          spin: r.offset + angle * r.turns,
          sweep: r.sweep,
          width: r.width,
          cx,
          cy: cy + 4,
          tailColor: r.tail,
          headColor: r.head,
          tailOpacity: 0.12,
          headOpacity: 0.95,
        });
        resources.push(arc.resource);
        behind.push(...arc.behind);
        front.push(...arc.front);
        if (r.bead) {
          const bead = beadShapes(
            `${r.id}-bead`,
            arc.head.x,
            arc.head.y,
            4.2,
            r.bead,
            paper,
            arc.head.z < 0 ? 0.85 : 1,
          );
          if (arc.head.z < 0) behind.push(...bead);
          else front.push(...bead);
        }
      }
      return { behind, front, resources };
    }

    case "joy-twirl": {
      // 3 silky festive ribbons sweeping continuously behind and across the front of the twirling pet
      const ribbons = [
        {
          id: "fx-ribbon-0",
          a: 132 * scale,
          k: 0.24,
          tilt: -0.46,
          offset: -0.45,
          sweep: 0.45,
          width: 8.6,
          tail: BLUE,
          head: SKY,
          star: BLUE,
        },
        {
          id: "fx-ribbon-1",
          a: 120 * scale,
          k: 0.3,
          tilt: -0.34,
          offset: 1.65,
          sweep: 0.42,
          width: 7.8,
          tail: GREEN,
          head: MINT,
          star: GREEN,
        },
        {
          id: "fx-ribbon-2",
          a: 138 * scale,
          k: 0.19,
          tilt: -0.58,
          offset: 3.75,
          sweep: 0.4,
          width: 7.4,
          tail: AMBER,
          head: GOLD,
          star: AMBER,
        },
      ];
      const behind: Shape[] = [];
      const front: Shape[] = [];
      const resources: SvgResource[] = [];
      for (const r of ribbons) {
        const arc = buildOrbitArc({
          id: r.id,
          a: r.a,
          k: r.k,
          tilt: r.tilt,
          spin: r.offset + angle,
          sweep: r.sweep,
          width: r.width,
          cx,
          cy: cy - 2,
          tailColor: r.tail,
          headColor: r.head,
          tailOpacity: 0.06,
          headOpacity: 0.96,
        });
        resources.push(arc.resource);
        behind.push(...arc.behind);
        front.push(...arc.front);
        const star = sparkleShapes(
          `${r.id}-star`,
          arc.head.x,
          arc.head.y,
          7.2,
          r.star,
          paper,
          arc.head.z < 0 ? 0.85 : 1,
        );
        if (arc.head.z < 0) behind.push(...star);
        else front.push(...star);
      }
      return { behind, front, resources };
    }

    case "boot-pulse": {
      // Staggered dual-wave radial starburst + luminous expanding halo pulsing endlessly around the pet
      const behind: Shape[] = [];
      const front: Shape[] = [];
      const waves = [0, 0.5];
      for (let w = 0; w < waves.length; w++) {
        const u = (phase + waves[w]!) % 1;
        const ease = 1 - Math.pow(1 - u, 2.4);
        const fade = Math.sin(u * Math.PI);
        const ringR = round((82 + 60 * ease) * scale);
        behind.push({
          id: `fx-burst-ring-${w}`,
          kind: "ellipse",
          attrs: {
            cx: round(cx),
            cy: round(cy),
            rx: ringR,
            ry: round(ringR * 0.92),
            fill: "none",
            stroke: w === 0 ? BLUE : AMBER,
            "stroke-width": round(Math.max(1.6, 5.2 * (1 - u * 0.65))),
            opacity: round(fade * 0.52),
          },
        });
        const count = 6;
        for (let i = 0; i < count; i++) {
          const baseA = (i / count) * TAU + w * (Math.PI / count) - 0.35;
          const swirlA = baseA + ease * 0.32;
          const dist = (98 + 44 * ease) * scale;
          const px = cx + Math.cos(swirlA) * dist;
          const py = cy + Math.sin(swirlA) * dist * 0.88;
          const color = (i + w) % 2 === 0 ? AMBER : BLUE;
          const isStar = i % 2 === 0;
          const pop = Math.min(1, u * 4.5) * Math.min(1, (1 - u) * 2.4);
          const shapes = isStar
            ? sparkleShapes(
                `fx-burst-s-${w}-${i}`,
                px,
                py,
                9.8 * fade,
                color,
                paper,
                pop,
              )
            : beadShapes(
                `fx-burst-d-${w}-${i}`,
                px,
                py,
                4.8 * fade,
                color,
                paper,
                pop,
              );
          front.push(...shapes);
        }
      }
      return { behind, front, resources: [] };
    }

    case "dream-float": {
      // Glowing comet head + 3 tightly-bundled gradient tail ribbons orbiting continuously in 3D
      const behind: Shape[] = [];
      const front: Shape[] = [];
      const resources: SvgResource[] = [];
      // Align base phase so at posterTime (phase = 0.28) the tail wraps from behind the rim into a gleaming front comet head
      const baseSpin = -2.45 + angle;
      const strands = [
        {
          id: "fx-comet-0",
          a: 128 * scale,
          k: 0.24,
          tilt: 0.44,
          phaseDelta: 0,
          sweep: 0.54,
          width: 9.2,
          tail: BLUE,
          head: SKY,
        },
        {
          id: "fx-comet-1",
          a: 122 * scale,
          k: 0.28,
          tilt: 0.49,
          phaseDelta: 0.06,
          sweep: 0.48,
          width: 6.8,
          tail: BLUE,
          head: GOLD,
        },
        {
          id: "fx-comet-2",
          a: 134 * scale,
          k: 0.21,
          tilt: 0.39,
          phaseDelta: 0.11,
          sweep: 0.42,
          width: 5.6,
          tail: SKY,
          head: AMBER,
        },
      ];
      let headPt: OrbitPoint = { x: cx, y: cy, z: 1 };
      for (let i = 0; i < strands.length; i++) {
        const s = strands[i]!;
        const arc = buildOrbitArc({
          id: s.id,
          a: s.a,
          k: s.k,
          tilt: s.tilt,
          spin: baseSpin + s.phaseDelta,
          sweep: s.sweep,
          width: s.width,
          cx,
          cy,
          tailColor: s.tail,
          headColor: s.head,
          tailOpacity: 0.04,
          headOpacity: 0.96,
        });
        resources.push(arc.resource);
        behind.push(...arc.behind);
        front.push(...arc.front);
        if (i === 0) headPt = arc.head;
      }
      // Radiant comet head star + luminous core sorted at the exact 3D depth of the leading tip
      const headOpacity = headPt.z < 0 ? 0.85 : 1;
      const headShapes: Shape[] = [
        ...sparkleShapes(
          "fx-comet-flare",
          headPt.x,
          headPt.y,
          11.2,
          AMBER,
          paper,
          headOpacity,
        ),
        {
          id: "fx-comet-core",
          kind: "ellipse",
          attrs: {
            cx: round(headPt.x),
            cy: round(headPt.y),
            rx: 2.8,
            ry: 2.8,
            fill: paper,
            opacity: headOpacity,
          },
        },
      ];
      if (headPt.z < 0) behind.push(...headShapes);
      else front.push(...headShapes);
      return { behind, front, resources };
    }
  }
}
