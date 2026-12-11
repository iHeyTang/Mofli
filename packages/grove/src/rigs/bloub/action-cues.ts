import type { MountFrames, Shape } from "@mofli/core";
import { NOTIF_BLUE } from "./vendor/decor.js";

export const ACTION_CUE_IDS = [
  "focus-pulse",
  "work-pump",
  "victory-hop",
  "startled-recoil",
  "idea-rise",
  "question-peek",
  "doze-nod",
  "cuddle-lean",
  "happy-dance",
  "wake-shake",
  "sorry-bow",
] as const;

export type ActionCueId = (typeof ACTION_CUE_IDS)[number];

const ACTION_CUE_SET = new Set<string>(ACTION_CUE_IDS);

export function hasActionCue(stateId: string): stateId is ActionCueId {
  return ACTION_CUE_SET.has(stateId);
}

const TAU = Math.PI * 2;
// Disciplined 4-color semantic palette calibrated directly to Bloub's iconic NOTIF_BLUE (#2496e8)
const BLUE = NOTIF_BLUE;
const GREEN = "#24b463";
const RED = "#f04842";
const AMBER = "#f5a623";

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
const round = (n: number) => Math.round(n * 100) / 100;

interface RimAnchors {
  rx: number;
  ry: number;
  lx: number;
  ly: number;
  nx: number;
  ny: number;
}

function rimAnchors(
  mounts: MountFrames | undefined,
  bodyWidth: number,
  bodyHeight: number,
): RimAnchors {
  const sideR = mounts?.["head.sides"]?.members?.right?.matrix;
  const sideL = mounts?.["head.sides"]?.members?.left?.matrix;
  const crown = mounts?.["head.crown"]?.matrix;
  const rx = sideR ? sideR[4] : 68 * bodyWidth;
  const ry = sideR ? sideR[5] : -62 * bodyHeight;
  const lx = sideL ? sideL[4] : -68 * bodyWidth;
  const ly = sideL ? sideL[5] : -62 * bodyHeight;
  const cx = crown ? crown[4] : (rx + lx) / 2;
  const cy = crown ? crown[5] + 72 * bodyHeight : (ry + ly) / 2 + 62 * bodyHeight;
  const dx = rx - cx;
  const dy = ry - cy;
  const len = Math.hypot(dx, dy) || 1;
  return { rx, ry, lx, ly, nx: dx / len, ny: dy / len };
}

function badgeCircle(
  prefix: string,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  paper: string,
): Shape[] {
  const x = round(cx);
  const y = round(cy);
  const haloR = round(r + 5.6);
  const badgeR = round(r);
  return [
    {
      id: `${prefix}-halo`,
      kind: "ellipse",
      attrs: { cx: x, cy: y, rx: haloR, ry: haloR, fill: paper },
    },
    {
      id: `${prefix}-badge`,
      kind: "ellipse",
      attrs: { cx: x, cy: y, rx: badgeR, ry: badgeR, fill },
    },
  ];
}

/** Precision 6-tooth gear with smooth rounded lobes, rendered in pure white inside its rim badge. */
function smoothGearPath(cx: number, cy: number, rot: number): string {
  const teeth = 6;
  const rIn = 7.4;
  const rOut = 11.4;
  const segs = teeth * 8;
  const pts: [number, number][] = [];
  for (let i = 0; i < segs; i++) {
    const u = (i % 8) / 8;
    const a = rot + (i / segs) * TAU;
    // Smooth raised-cosine tooth profile for machined rounded teeth
    const tooth =
      u < 0.15
        ? 0.5 - 0.5 * Math.cos((u / 0.15) * Math.PI)
        : u < 0.48
          ? 1
          : u < 0.63
            ? 0.5 + 0.5 * Math.cos(((u - 0.48) / 0.15) * Math.PI)
            : 0;
    const r = rIn + (rOut - rIn) * tooth;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return (
    pts
      .map(
        ([x, y], i) => `${i === 0 ? "M" : "L"} ${round(x)} ${round(y)}`,
      )
      .join(" ") + " Z"
  );
}

/** Crisp rim-anchored signifiers layered above head.overlay so accessories never occlude cues. */
export function renderActionCue(
  stateId: string,
  time: number,
  duration: number,
  _ink: string,
  paper: string,
  bodyWidth = 1,
  bodyHeight = 1,
  mounts?: MountFrames,
  lookX = 0,
): Shape[] {
  if (!hasActionCue(stateId)) return [];
  const d = Math.max(0.1, duration);
  const phase = (((time % d) + d) % d) / d;
  const angle = phase * TAU;
  const rim = rimAnchors(mounts, bodyWidth, bodyHeight);
  // Standard carved-rim badge spot matching Bloub's iconic notify blue dot (-44 deg on live contour)
  const bx = clamp(rim.rx + rim.nx * 6, -124, 124);
  const by = clamp(rim.ry + rim.ny * 6, -124, 118);

  switch (stateId) {
    case "focus-pulse": {
      // Solid slate-blue speech-pill badge nestled at the upper-right rim with 3 rippling white dots
      const bob = Math.sin(angle) * 2.0;
      const px = clamp(rim.rx + rim.nx * 16, -112, 114);
      const py = clamp(rim.ry + rim.ny * 16 - bob, -124, 110);
      const tx = round(clamp(rim.rx + rim.nx * 1.5, -128, 128));
      const ty = round(clamp(rim.ry + rim.ny * 1.5, -128, 124));
      const pillD = `M ${round(px - 12)} ${round(py - 14)} L ${round(px + 12)} ${round(py - 14)} A 14 14 0 0 1 ${round(px + 12)} ${round(py + 14)} L ${round(px - 12)} ${round(py + 14)} A 14 14 0 0 1 ${round(px - 12)} ${round(py - 14)} Z`;
      const dots: Shape[] = [-10, 0, 10].map((dx, i) => {
        const w = Math.max(0, Math.sin(angle - i * 0.9));
        const r = round(3.3 + w * 0.85);
        return {
          id: `cue-think-dot-${i}`,
          kind: "ellipse",
          attrs: {
            cx: round(px + dx),
            cy: round(py - w * 2.8),
            rx: r,
            ry: r,
            fill: paper,
            opacity: round(0.65 + 0.35 * w),
          },
        };
      });
      return [
        {
          id: "cue-think-tail-halo",
          kind: "ellipse",
          attrs: { cx: tx, cy: ty, rx: 10, ry: 10, fill: paper },
        },
        {
          id: "cue-think-pill-halo",
          kind: "path",
          attrs: {
            d: pillD,
            fill: paper,
            stroke: paper,
            "stroke-width": 11,
            "stroke-linejoin": "round",
          },
        },
        {
          id: "cue-think-tail",
          kind: "ellipse",
          attrs: { cx: tx, cy: ty, rx: 5.5, ry: 5.5, fill: BLUE },
        },
        {
          id: "cue-think-pill",
          kind: "path",
          attrs: { d: pillD, fill: BLUE },
        },
        ...dots,
      ];
    }

    case "work-pump": {
      // Steel-teal rim badge containing a silky-smooth rotating white 6-tooth gear
      const pulse = 1 + 0.045 * Math.sin(angle * 2);
      const r = 19 * pulse;
      const gx = round(bx);
      const gy = round(by);
      const rot = phase * TAU;
      return [
        ...badgeCircle("cue-work", gx, gy, r, BLUE, paper),
        {
          id: "cue-work-gear",
          kind: "path",
          attrs: { d: smoothGearPath(gx, gy, rot), fill: paper },
        },
        {
          id: "cue-work-hub",
          kind: "ellipse",
          attrs: { cx: gx, cy: gy, rx: 4, ry: 4, fill: BLUE },
        },
      ];
    }

    case "victory-hop": {
      // Fern-emerald rim badge with crisp white checkmark + twin delicate sparkles
      const cx = round(bx);
      const cy = round(by - 2);
      const r = 18.8 * (0.97 + 0.07 * Math.max(0, Math.sin(angle)));
      const sparkScale = 0.65 + 0.35 * Math.sin(angle * 2);
      const star = (id: string, sx: number, sy: number, sr: number): Shape[] => {
        const d = `M ${round(sx)} ${round(sy - sr)} Q ${round(sx)} ${round(sy)} ${round(sx + sr)} ${round(sy)} Q ${round(sx)} ${round(sy)} ${round(sx)} ${round(sy + sr)} Q ${round(sx)} ${round(sy)} ${round(sx - sr)} ${round(sy)} Q ${round(sx)} ${round(sy)} ${round(sx)} ${round(sy - sr)} Z`;
        return [
          {
            id: `${id}-bg`,
            kind: "path",
            attrs: {
              d,
              fill: paper,
              stroke: paper,
              "stroke-width": 4.2,
              "stroke-linejoin": "round",
            },
          },
          { id, kind: "path", attrs: { d, fill: GREEN } },
        ];
      };
      return [
        ...badgeCircle("cue-done", cx, cy, r, GREEN, paper),
        {
          id: "cue-done-check",
          kind: "path",
          attrs: {
            d: `M ${round(cx - r * 0.4)} ${round(cy + r * 0.02)} L ${round(cx - r * 0.08)} ${round(cy + r * 0.34)} L ${round(cx + r * 0.44)} ${round(cy - r * 0.3)}`,
            fill: "none",
            stroke: paper,
            "stroke-width": 4.5,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          },
        },
        ...star("cue-done-spark-1", clamp(cx + r + 8, -142, 142), clamp(cy - r + 2, -142, 142), 5.8 * sparkScale),
        ...star("cue-done-spark-2", clamp(cx - r - 6, -142, 142), clamp(cy - r - 5, -142, 142), 4.2 * (1.3 - sparkScale)),
      ];
    }

    case "startled-recoil": {
      // Coral-red rim badge with crisp white exclamation mark + urgent micro-jitter
      const jitter = Math.sin(angle * 4) * 2.2;
      const cx = round(clamp(bx + jitter, -126, 126));
      const cy = round(by);
      const r = 18.8 * (0.97 + 0.06 * Math.abs(Math.sin(angle * 2)));
      return [
        ...badgeCircle("cue-error", cx, cy, r, RED, paper),
        {
          id: "cue-error-stem",
          kind: "path",
          attrs: {
            d: `M ${cx} ${round(cy - r * 0.47)} L ${cx} ${round(cy + r * 0.08)}`,
            fill: "none",
            stroke: paper,
            "stroke-width": 4.6,
            "stroke-linecap": "round",
          },
        },
        {
          id: "cue-error-dot",
          kind: "ellipse",
          attrs: {
            cx,
            cy: round(cy + r * 0.42),
            rx: 2.7,
            ry: 2.7,
            fill: paper,
          },
        },
      ];
    }

    case "idea-rise": {
      // Luminous warm-gold circular rim badge with sculpted minimalist white lightbulb + pulsing rays
      const cx = round(clamp(rim.rx + rim.nx * 8, -120, 120));
      const cy = round(clamp(rim.ry + rim.ny * 8 - Math.max(0, Math.sin(angle)) * 4, -120, 114));
      const r = 19.5 * (0.97 + 0.06 * Math.max(0, Math.sin(angle)));
      const rayPulse = 0.65 + 0.35 * Math.sin(angle * 2);
      const rayAngles = [-122, -88, -54, -20, 14];
      const rays: Shape[] = rayAngles.flatMap((deg, i) => {
        const rad = (deg * Math.PI) / 180;
        const r1 = r + 7.5;
        const r2 = r + 7.5 + 6.5 * rayPulse;
        const d = `M ${round(cx + Math.cos(rad) * r1)} ${round(cy + Math.sin(rad) * r1)} L ${round(cx + Math.cos(rad) * r2)} ${round(cy + Math.sin(rad) * r2)}`;
        return [
          {
            id: `cue-idea-ray-bg-${i}`,
            kind: "path" as const,
            attrs: {
              d,
              fill: "none",
              stroke: paper,
              "stroke-width": 6.4,
              "stroke-linecap": "round",
            },
          },
          {
            id: `cue-idea-ray-${i}`,
            kind: "path" as const,
            attrs: {
              d,
              fill: "none",
              stroke: AMBER,
              "stroke-width": 3.1,
              "stroke-linecap": "round",
            },
          },
        ];
      });
      // Sculpted SF-Symbol style white lightbulb inside the gold badge
      const bulbD = `M ${round(cx - 4.5)} ${round(cy + 4.4)} C ${round(cx - 5)} ${round(cy + 1.8)} ${round(cx - 8.2)} ${round(cy - 0.5)} ${round(cx - 8.2)} ${round(cy - 4.4)} A 8.2 8.2 0 1 1 ${round(cx + 8.2)} ${round(cy - 4.4)} C ${round(cx + 8.2)} ${round(cy - 0.5)} ${round(cx + 5)} ${round(cy + 1.8)} ${round(cx + 4.5)} ${round(cy + 4.4)} Z`;
      return [
        ...rays,
        ...badgeCircle("cue-idea", cx, cy, r, AMBER, paper),
        {
          id: "cue-idea-bulb",
          kind: "path",
          attrs: { d: bulbD, fill: paper },
        },
        {
          id: "cue-idea-base-1",
          kind: "path",
          attrs: {
            d: `M ${round(cx - 4)} ${round(cy + 7.4)} L ${round(cx + 4)} ${round(cy + 7.4)}`,
            fill: "none",
            stroke: paper,
            "stroke-width": 2.6,
            "stroke-linecap": "round",
          },
        },
        {
          id: "cue-idea-base-2",
          kind: "path",
          attrs: {
            d: `M ${round(cx - 2.4)} ${round(cy + 10.6)} L ${round(cx + 2.4)} ${round(cy + 10.6)}`,
            fill: "none",
            stroke: paper,
            "stroke-width": 2.4,
            "stroke-linecap": "round",
          },
        },
      ];
    }

    case "question-peek": {
      // Soft lavender circular rim badge with refined plump white '?' tilting with the pet
      const cx = round(bx);
      const cy = round(by);
      const r = 19;
      const tilt = -0.1 + Math.sin(angle) * 0.14;
      const c = Math.cos(tilt);
      const s = Math.sin(tilt);
      const xform: [number, number, number, number, number, number] = [
        round(c),
        round(s),
        round(-s),
        round(c),
        cx,
        cy,
      ];
      return [
        ...badgeCircle("cue-q", cx, cy, r, BLUE, paper),
        {
          id: "cue-q-curve",
          kind: "path",
          attrs: {
            d: "M -4.4 -5.4 C -4.4 -10.4 4.8 -10.4 4.8 -5.2 C 4.8 -1.4 0 -1.2 0 2.6",
            fill: "none",
            stroke: paper,
            "stroke-width": 3.9,
            "stroke-linecap": "round",
          },
          transform: xform,
        },
        {
          id: "cue-q-dot",
          kind: "ellipse",
          attrs: { cx: 0, cy: 8.6, rx: 2.4, ry: 2.4, fill: paper },
          transform: xform,
        },
      ];
    }

    case "doze-nod": {
      // Soft slate-blue rounded Z & z exhaling directly off the upper-right rim on breathing rhythm
      const makeZ = (
        id: string,
        x: number,
        y: number,
        size: number,
        opacity: number,
      ): Shape[] => {
        const d = `M ${round(x - size)} ${round(y - size)} L ${round(x + size)} ${round(y - size)} L ${round(x - size)} ${round(y + size)} L ${round(x + size)} ${round(y + size)}`;
        return [
          {
            id: `${id}-bg`,
            kind: "path",
            attrs: {
              d,
              fill: "none",
              stroke: paper,
              "stroke-width": round(size * 0.95 + 5.6),
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
              opacity: round(opacity),
            },
          },
          {
            id,
            kind: "path",
            attrs: {
              d,
              fill: "none",
              stroke: BLUE,
              "stroke-width": round(size * 0.44 + 1.8),
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
              opacity: round(opacity),
            },
          },
        ];
      };
      const drift1 = (0.5 - 0.5 * Math.cos(angle)) * 8;
      const drift2 = (0.5 - 0.5 * Math.cos(angle - 1.3)) * 9;
      return [
        ...makeZ(
          "cue-z-small",
          clamp(rim.rx + rim.nx * 5 + drift1 * 0.35, -130, 128),
          clamp(rim.ry + rim.ny * 5 - drift1, -132, 120),
          6.2,
          0.92,
        ),
        ...makeZ(
          "cue-z-big",
          clamp(rim.rx + rim.nx * 24 + 10 + drift2 * 0.45, -130, 134),
          clamp(rim.ry + rim.ny * 24 - 10 - drift2, -138, 120),
          9.2,
          1,
        ),
      ];
    }

    case "cuddle-lean": {
      // Plump glossy coral-pink hearts with tiny white highlights rising off the leaning rim
      const heart = (
        id: string,
        hx: number,
        hy: number,
        sc: number,
        rot: number,
      ): Shape[] => {
        const c = Math.cos(rot) * sc;
        const s = Math.sin(rot) * sc;
        const d =
          "M 0 11 C -4 7 -13 2 -13 -5 C -13 -11 -7 -14 -2 -10 L 0 -7 L 2 -10 C 7 -14 13 -11 13 -5 C 13 2 4 7 0 11 Z";
        const xform: [number, number, number, number, number, number] = [
          round(c),
          round(s),
          round(-s),
          round(c),
          round(hx),
          round(hy),
        ];
        return [
          {
            id: `${id}-bg`,
            kind: "path",
            attrs: {
              d,
              fill: paper,
              stroke: paper,
              "stroke-width": 8.2,
              "stroke-linejoin": "round",
            },
            transform: xform,
          },
          {
            id,
            kind: "path",
            attrs: { d, fill: RED },
            transform: xform,
          },
          {
            id: `${id}-shine`,
            kind: "path",
            attrs: {
              d: "M -7.5 -6.5 Q -6.8 -9.2 -4.2 -9",
              fill: "none",
              stroke: paper,
              "stroke-width": 2.1,
              "stroke-linecap": "round",
            },
            transform: xform,
          },
        ];
      };
      const bob1 = Math.sin(angle) * 5;
      const bob2 = Math.sin(angle - 1.5) * 4.5;
      const leanLeft = lookX < -0.04;
      const ax = leanLeft ? rim.lx : rim.rx;
      const ay = leanLeft ? rim.ly : rim.ry;
      const anx = leanLeft ? -Math.abs(rim.nx) : rim.nx;
      const dir = leanLeft ? -1 : 1;
      return [
        ...heart(
          "cue-heart-1",
          clamp(ax + anx * 9, -126, 126),
          clamp(ay + rim.ny * 9 - bob1, -126, 118),
          1.12,
          0.14 * dir,
        ),
        ...heart(
          "cue-heart-2",
          clamp(ax + anx * 28 + 10 * dir, -132, 134),
          clamp(ay + rim.ny * 28 - 8 - bob2, -136, 118),
          0.74,
          -0.16 * dir,
        ),
      ];
    }

    case "happy-dance": {
      // Beamed double note (♫) on right & single note (♪) on left bouncing in alternating beat
      const beatR = Math.max(0, Math.sin(angle)) * 8;
      const beatL = Math.max(0, -Math.sin(angle)) * 8;
      const rx = round(clamp(rim.rx + rim.nx * 14, -118, 122));
      const ry = round(clamp(rim.ry + rim.ny * 14 - beatR, -128, 110));
      const lx = round(clamp(rim.lx - 15, -126, 118));
      const ly = round(clamp(rim.ly - 12 - beatL, -126, 110));
      const xformR: [number, number, number, number, number, number] = [
        0.99,
        0.1,
        -0.1,
        0.99,
        rx,
        ry,
      ];
      const xformL: [number, number, number, number, number, number] = [
        0.9,
        -0.14,
        0.14,
        0.9,
        lx,
        ly,
      ];
      const beamed = "M -5 9 L -5 -11 L 11 -14 L 11 6";
      const single = "M 3 8 L 3 -13 C 9 -12 13 -8 12 -2";
      return [
        // Right beamed double note (♫)
        {
          id: "cue-note-r-bg",
          kind: "path",
          attrs: {
            d: beamed,
            fill: "none",
            stroke: paper,
            "stroke-width": 10.5,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          },
          transform: xformR,
        },
        {
          id: "cue-note-r-h1-bg",
          kind: "ellipse",
          attrs: { cx: -9.5, cy: 9.5, rx: 9.5, ry: 7.5, fill: paper },
          transform: xformR,
        },
        {
          id: "cue-note-r-h2-bg",
          kind: "ellipse",
          attrs: { cx: 6.5, cy: 6.5, rx: 9.5, ry: 7.5, fill: paper },
          transform: xformR,
        },
        {
          id: "cue-note-r-beam",
          kind: "path",
          attrs: {
            d: beamed,
            fill: "none",
            stroke: BLUE,
            "stroke-width": 4.2,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          },
          transform: xformR,
        },
        {
          id: "cue-note-r-h1",
          kind: "ellipse",
          attrs: { cx: -9.5, cy: 9.5, rx: 5.8, ry: 4.3, fill: BLUE },
          transform: xformR,
        },
        {
          id: "cue-note-r-h2",
          kind: "ellipse",
          attrs: { cx: 6.5, cy: 6.5, rx: 5.8, ry: 4.3, fill: BLUE },
          transform: xformR,
        },
        // Left single note (♪)
        {
          id: "cue-note-l-bg",
          kind: "path",
          attrs: {
            d: single,
            fill: "none",
            stroke: paper,
            "stroke-width": 10,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          },
          transform: xformL,
        },
        {
          id: "cue-note-l-h-bg",
          kind: "ellipse",
          attrs: { cx: -2.5, cy: 8.5, rx: 9.8, ry: 7.8, fill: paper },
          transform: xformL,
        },
        {
          id: "cue-note-l-stem",
          kind: "path",
          attrs: {
            d: single,
            fill: "none",
            stroke: BLUE,
            "stroke-width": 4.2,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          },
          transform: xformL,
        },
        {
          id: "cue-note-l-head",
          kind: "ellipse",
          attrs: { cx: -2.5, cy: 8.5, rx: 6, ry: 4.5, fill: BLUE },
          transform: xformL,
        },
      ];
    }

    case "wake-shake": {
      // Classic crimson comic anger vein (💢) embedded right on the upper-right temple rim!
      const vx = round(clamp(rim.rx - rim.nx * 5, -124, 124));
      const vy = round(clamp(rim.ry - rim.ny * 5, -124, 118));
      const pulse = 0.94 + 0.16 * Math.abs(Math.sin(angle * 2));
      const xform: [number, number, number, number, number, number] = [
        round(pulse),
        0,
        0,
        round(pulse),
        vx,
        vy,
      ];
      const arcs = [
        "M -12 -3 Q -3 -3 -3 -12",
        "M 12 -3 Q 3 -3 3 -12",
        "M -12 3 Q -3 3 -3 12",
        "M 12 3 Q 3 3 3 12",
      ];
      return [
        ...arcs.map((d, i) => ({
          id: `cue-anger-bg-${i}`,
          kind: "path" as const,
          attrs: {
            d,
            fill: "none",
            stroke: paper,
            "stroke-width": 10.5,
            "stroke-linecap": "round",
          },
          transform: xform,
        })),
        ...arcs.map((d, i) => ({
          id: `cue-anger-${i}`,
          kind: "path" as const,
          attrs: {
            d,
            fill: "none",
            stroke: RED,
            "stroke-width": 4.6,
            "stroke-linecap": "round",
          },
          transform: xform,
        })),
      ];
    }

    case "sorry-bow": {
      // Glossy borderless sky-blue sweatdrop perched right on the right temple rim, sliding smoothly down
      const slide = (0.5 - 0.5 * Math.cos(angle)) * 13;
      const sx = round(clamp(rim.rx + rim.nx * 2 + 5, -124, 126));
      const sy = round(clamp(rim.ry + rim.ny * 2 + 12 + slide, -110, 118));
      const dropD = `M ${sx} ${round(sy - 16)} C ${round(sx + 7.5)} ${round(sy - 4.5)} ${round(sx + 11.2)} ${round(sy + 3.5)} ${round(sx + 11.2)} ${round(sy + 8.5)} A 11.2 11.2 0 1 1 ${round(sx - 11.2)} ${round(sy + 8.5)} C ${round(sx - 11.2)} ${round(sy + 3.5)} ${round(sx - 7.5)} ${round(sy - 4.5)} ${sx} ${round(sy - 16)} Z`;
      return [
        {
          id: "cue-sweat-halo",
          kind: "path",
          attrs: {
            d: dropD,
            fill: paper,
            stroke: paper,
            "stroke-width": 9.5,
            "stroke-linejoin": "round",
          },
        },
        {
          id: "cue-sweat-drop",
          kind: "path",
          attrs: { d: dropD, fill: BLUE },
        },
        {
          id: "cue-sweat-shine",
          kind: "path",
          attrs: {
            d: `M ${round(sx - 5.2)} ${round(sy + 4.8)} Q ${round(sx - 5)} ${round(sy + 10.6)} ${round(sx - 1.2)} ${round(sy + 12.6)}`,
            fill: "none",
            stroke: paper,
            "stroke-width": 2.9,
            "stroke-linecap": "round",
          },
        },
      ];
    }
  }
}
