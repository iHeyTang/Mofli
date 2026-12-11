import {
  clamp,
  defineResourcePack,
  type Attachment,
  type AttachmentContext,
  type FloatingKeyState,
  type HandPoseGuide,
  type PropStateSnapshot,
  type PropStateSpec,
  type Shape,
} from "@mofli/core";
import { buildKeycapGlyphPath } from "./keycap-glyphs.js";
import {
  definePropGamepad,
  definePropSynth,
  definePropBook,
  definePropMug,
  definePropMic,
  definePropMuyu,
  definePropCamera,
  propGamepad,
  propSynth,
  propBook,
  propMug,
  propMic,
  propMuyu,
  propCamera,
  type DefineExtraPropOptions,
} from "./props-extra.js";
export {
  definePropGamepad,
  definePropSynth,
  definePropBook,
  definePropMug,
  definePropMic,
  definePropMuyu,
  definePropCamera,
  propGamepad,
  propSynth,
  propBook,
  propMug,
  propMic,
  propMuyu,
  propCamera,
  type DefineExtraPropOptions,
};

export interface DeskPropTheme {
  id: string;
  name: string;
  /** Primary surface fill (e.g. keyboard/mouse body). */
  chassis: string;
  /** Primary bold outline & active accent stroke/fill. */
  chassisStroke: string;
  /** Secondary subtle fill for recessed wells / key blocks. */
  well: string;
  /** Keycap fill. */
  keycap: string;
  /** Active highlight fill for struck keys / clicks / privacy dot. */
  keyActive: string;
  /** Optional mouse body fill (defaults to chassis). */
  mouseBody?: string;
}

export const DESK_PROP_THEMES = {
  studio: {
    id: "studio",
    name: "Studio",
    chassis: "paper",
    chassisStroke: "ink",
    well: "ink",
    keycap: "paper",
    keyActive: "ink",
    mouseBody: "paper",
  },
  retro: {
    id: "retro",
    name: "Retro Cream",
    chassis: "#f4e9d6",
    chassisStroke: "#59483a",
    well: "#dfd0b8",
    keycap: "#fffaf0",
    keyActive: "#d96b52",
    mouseBody: "#fbf4e6",
  },
  midnight: {
    id: "midnight",
    name: "Midnight Slate",
    chassis: "#2a2f36",
    chassisStroke: "#111317",
    well: "#1b1f25",
    keycap: "#3b414b",
    keyActive: "#66c7a8",
    mouseBody: "#323842",
  },
} as const satisfies Record<string, DeskPropTheme>;

export type DeskPropThemeId = keyof typeof DESK_PROP_THEMES;

const r2 = (n: number) => Math.round(n * 100) / 100;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const u = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return u * u * (3 - 2 * u);
};

function propStateWeight(
  ps: PropStateSnapshot | undefined,
  ...ids: string[]
): number {
  if (!ps?.active) return 0;
  let w = 0;
  if (ids.includes(ps.state)) w += ps.blend;
  if (ps.previousState && ids.includes(ps.previousState)) w += 1 - ps.blend;
  return clamp(w * ps.intensity, 0, 1);
}

const SYNTH_KEY_LABELS = [
  "A",
  "S",
  "D",
  "F",
  "J",
  "K",
  "L",
  "E",
  "R",
  "T",
  "N",
  "O",
  "␣",
  "↵",
] as const;

/**
 * Deterministically synthesize floating keycaps from continuous C1 propState.phase
 * so downstream hosts calling setPropState("slow" | "rapid") see distinct keycap density
 * with zero backward jumps across tempo transitions.
 */
function synthesizeFloatingKeys(
  ps: PropStateSnapshot | undefined,
  weight: number,
  eventsPerCycle: number,
  lifetimeEvents: number,
): FloatingKeyState[] {
  if (!ps?.active || weight <= 0.06 || ps.elapsed <= 0.01) return [];
  const u = ps.phase * eventsPerCycle;
  const head = Math.floor(u);
  const maxSpan = Math.max(1, Math.min(6, Math.ceil(lifetimeEvents) + 1));
  const start = Math.max(0, head - maxSpan + 1);
  const out: FloatingKeyState[] = [];
  for (let idx = start; idx <= head; idx++) {
    const ageEvents = u - idx;
    const progress = ageEvents / Math.max(0.25, lifetimeEvents);
    if (progress < 0 || progress >= 1) continue;
    const hand: "left" | "right" = idx % 2 === 0 ? "left" : "right";
    const label = SYNTH_KEY_LABELS[idx % SYNTH_KEY_LABELS.length]!;
    const accent =
      label === "␣" ? "space" : label === "↵" ? "confirm" : "normal";
    const spread = ((idx * 37) % 11) / 10 - 0.5;
    const x =
      accent === "space"
        ? 0
        : hand === "left"
          ? -0.45 + spread * 0.65
          : 0.45 + spread * 0.65;
    const y = (((idx * 19) % 7) / 6 - 0.5) * 0.9;
    out.push({
      id: 10000 + idx,
      hand,
      pos: { x: clamp(x, -0.95, 0.95), y: clamp(y, -0.7, 0.7) },
      accent,
      label,
      age: ageEvents * 0.16,
      duration: lifetimeEvents * 0.16,
      progress,
    });
  }
  return out;
}

/** Clean rounded 2.5D trapezoid SVG path. */
function roundedTrapPath(
  cx: number,
  topY: number,
  botY: number,
  topHalfW: number,
  botHalfW: number,
  rad: number,
): string {
  const r = Math.min(rad, topHalfW * 0.45, (botY - topY) * 0.45);
  const xTL = cx - topHalfW;
  const xTR = cx + topHalfW;
  const xBL = cx - botHalfW;
  const xBR = cx + botHalfW;
  const dx = botHalfW - topHalfW;
  const dy = Math.max(1e-4, botY - topY);
  const sideLen = Math.hypot(dx, dy);
  const ux = (dx / sideLen) * r;
  const uy = (dy / sideLen) * r;
  return [
    `M ${r2(xTL + r)} ${r2(topY)}`,
    `L ${r2(xTR - r)} ${r2(topY)}`,
    `Q ${r2(xTR)} ${r2(topY)} ${r2(xTR + ux)} ${r2(topY + uy)}`,
    `L ${r2(xBR - ux)} ${r2(botY - uy)}`,
    `Q ${r2(xBR)} ${r2(botY)} ${r2(xBR - r)} ${r2(botY)}`,
    `L ${r2(xBL + r)} ${r2(botY)}`,
    `Q ${r2(xBL)} ${r2(botY)} ${r2(xBL + ux)} ${r2(botY - uy)}`,
    `L ${r2(xTL - ux)} ${r2(topY + uy)}`,
    `Q ${r2(xTL)} ${r2(topY)} ${r2(xTL + r)} ${r2(topY)} Z`,
  ].join(" ");
}

/** Resolve minimal monochrome token or custom hex against optional theme. */
function resolveThemeColors(theme: DeskPropTheme, context: AttachmentContext) {
  const isMono = theme.chassis === "paper" && theme.chassisStroke === "ink";
  const accent = context.palette?.accent;
  const stroke = isMono ? "ink" : theme.chassisStroke;
  const fill = isMono ? "paper" : theme.chassis;
  const active = isMono ? "ink" : (accent ?? theme.keyActive);
  const mouseFill = isMono ? "paper" : (theme.mouseBody ?? theme.chassis);
  return { isMono, stroke, fill, active, mouseFill };
}

interface MinimalKeyBlock {
  id: string;
  row: number;
  u0: number;
  u1: number;
  nx: number;
  ny: number;
  role: "key" | "space";
}

// 11 clean, iconic key blocks (4 + 4 + 3) instead of 40 noisy micro-rectangles
const MINIMAL_KEY_BLOCKS: MinimalKeyBlock[] = [
  // Row 0 (4 crisp key capsules)
  { id: "kb-b0", row: 0, u0: 0.0, u1: 0.23, nx: -0.76, ny: -0.55, role: "key" },
  { id: "kb-b1", row: 0, u0: 0.26, u1: 0.49, nx: -0.25, ny: -0.55, role: "key" },
  { id: "kb-b2", row: 0, u0: 0.52, u1: 0.74, nx: 0.26, ny: -0.55, role: "key" },
  { id: "kb-b3", row: 0, u0: 0.77, u1: 1.0, nx: 0.77, ny: -0.55, role: "key" },
  // Row 1 (4 crisp key capsules)
  { id: "kb-b4", row: 1, u0: 0.0, u1: 0.22, nx: -0.78, ny: 0.05, role: "key" },
  { id: "kb-b5", row: 1, u0: 0.25, u1: 0.48, nx: -0.27, ny: 0.05, role: "key" },
  { id: "kb-b6", row: 1, u0: 0.51, u1: 0.73, nx: 0.24, ny: 0.05, role: "key" },
  { id: "kb-b7", row: 1, u0: 0.76, u1: 1.0, nx: 0.76, ny: 0.05, role: "key" },
  // Row 2 (left mod + wide spacebar + right mod)
  { id: "kb-b8", row: 2, u0: 0.0, u1: 0.22, nx: -0.78, ny: 0.72, role: "key" },
  { id: "kb-sp", row: 2, u0: 0.25, u1: 0.75, nx: 0.0, ny: 0.72, role: "space" },
  { id: "kb-b9", row: 2, u0: 0.78, u1: 1.0, nx: 0.78, ny: 0.72, role: "key" },
];

function blockHit(
  block: MinimalKeyBlock,
  context: AttachmentContext,
  blockIndex: number,
): number {
  const inp = context.input;
  if (inp && inp.privacy > 0.25) return 0;
  let v = 0;
  if (inp?.active) {
    if (inp.keyHighlight > 0.05 && inp.lastKeyPos) {
      if (inp.lastKeyAccent === "space" && block.role === "space") {
        v = Math.max(v, inp.keyHighlight);
      } else if (inp.lastKeyAccent === "confirm" && block.id === "kb-b7") {
        v = Math.max(v, inp.keyHighlight);
      } else {
        const dx = Math.abs(inp.lastKeyPos.x - block.nx) / 0.42;
        const dy = Math.abs(inp.lastKeyPos.y - block.ny) / 0.55;
        const d = Math.hypot(dx, dy);
        if (d < 1) v = Math.max(v, inp.keyHighlight * (1 - d));
      }
    }
    for (const h of [inp.leftHand, inp.rightHand]) {
      if (h.mode !== "key" || h.press < 0.08) continue;
      const dx = Math.abs(h.x - block.nx) / 0.42;
      const dy = Math.abs(h.y - block.ny) / 0.55;
      const d = Math.hypot(dx, dy);
      if (d < 1) v = Math.max(v, h.press * (1 - d));
    }
  }
  const ps = context.propState;
  const typeW = propStateWeight(ps, "slow", "rapid");
  if (ps?.active && typeW > 0.05) {
    const rapidW = propStateWeight(ps, "rapid");
    const step = ps.phase * 2;
    const idx = Math.floor(step);
    const frac = step - idx;
    const hitA = (idx * 5 + 1) % MINIMAL_KEY_BLOCKS.length;
    const hitB = ((idx - 1) * 5 + 3) % MINIMAL_KEY_BLOCKS.length;
    const pulse = Math.sin(clamp(frac / 0.72, 0, 1) * Math.PI);
    if (blockIndex === hitA) {
      v = Math.max(v, pulse * lerp(0.72, 1.0, rapidW) * typeW);
    } else if (rapidW > 0.2 && blockIndex === hitB && frac < 0.45) {
      v = Math.max(v, (1 - frac / 0.45) * 0.75 * rapidW * typeW);
    }
  }
  return clamp(v, 0, 1);
}

function buildMinimalKeyboard(
  theme: DeskPropTheme,
  context: AttachmentContext,
  s: number,
  offsetX: number,
): Shape[] {
  const { isMono, stroke, fill, active } = resolveThemeColors(theme, context);
  const ps = context.propState;
  const privacy = context.input?.privacy ?? 0;
  const typeW = privacy <= 0.3 ? propStateWeight(ps, "slow", "rapid") : 0;
  const rapidW = privacy <= 0.3 ? propStateWeight(ps, "rapid") : 0;
  const stateRecoil =
    ps?.active && typeW > 0.05
      ? Math.abs(Math.sin(ps.phase * Math.PI * 2)) *
        lerp(0.28, 0.95, rapidW) *
        typeW
      : 0;
  const recoil = Math.max(context.input?.deskRecoil ?? 0, stateRecoil) * 0.025 * s;
  const cx0 = offsetX * s;
  const topY = -0.2 * s + recoil;
  const botY = 0.21 * s + recoil;
  const topHW = 0.68 * s;
  const botHW = 0.74 * s;

  const shapes: Shape[] = [
    // Bold clean chassis (single crisp silhouette, zero double-lip clutter)
    {
      id: "kb-chassis-top",
      kind: "path",
      surface: "none",
      attrs: {
        d: roundedTrapPath(cx0, topY, botY, topHW, botHW, 0.085 * s),
        fill,
        stroke,
        "stroke-width": r2(0.036 * s),
        "stroke-linejoin": "round",
      },
    },
  ];

  // 3 clean minimal capsule rows
  const padX = 0.085 * s;
  const wellTop = topY + 0.065 * s;
  const wellBot = botY - 0.065 * s;
  const gapY = 0.028 * s;
  const rowH = (wellBot - wellTop - gapY * 2) / 3;

  for (let bIdx = 0; bIdx < MINIMAL_KEY_BLOCKS.length; bIdx++) {
    const b = MINIMAL_KEY_BLOCKS[bIdx]!;
    const hit = blockHit(b, context, bIdx);
    const rTop = wellTop + b.row * (rowH + gapY) + hit * 0.012 * s;
    const rBot = rTop + rowH;
    const fTop = (rTop - topY) / Math.max(1e-4, botY - topY);
    const fBot = (rBot - topY) / Math.max(1e-4, botY - topY);
    const hwTop = lerp(topHW - padX, botHW - padX, fTop);
    const hwBot = lerp(topHW - padX, botHW - padX, fBot);
    const xTL = cx0 + lerp(-hwTop, hwTop, b.u0);
    const xTR = cx0 + lerp(-hwTop, hwTop, b.u1);
    const xBL = cx0 + lerp(-hwBot, hwBot, b.u0);
    const xBR = cx0 + lerp(-hwBot, hwBot, b.u1);
    const cx = (xTL + xTR + xBL + xBR) * 0.25;
    const isLit = hit > 0.25;

    shapes.push({
      id: b.id,
      kind: "path",
      surface: "none",
      attrs: {
        d: roundedTrapPath(
          cx,
          rTop,
          rBot,
          (xTR - xTL) * 0.5,
          (xBR - xBL) * 0.5,
          0.026 * s,
        ),
        fill: isLit ? active : isMono ? stroke : theme.keycap,
        opacity: isLit ? 0.92 : isMono ? 0.16 : 0.95,
      },
    });
  }

  // Minimal privacy dot on upper-right corner only when shielded
  if ((context.input?.privacy ?? 0) > 0.3) {
    shapes.push({
      id: "kb-privacy-dot",
      kind: "ellipse",
      surface: "none",
      attrs: {
        cx: r2(cx0 + topHW - 0.09 * s),
        cy: r2(topY + 0.05 * s),
        rx: r2(0.028 * s),
        ry: r2(0.024 * s),
        fill: active,
      },
    });
  }

  return shapes;
}

function buildMinimalMouse(
  theme: DeskPropTheme,
  context: AttachmentContext,
  s: number,
  offsetX: number,
  offsetY: number,
): Shape[] {
  const { stroke, active, mouseFill } = resolveThemeColors(theme, context);
  const inp = context.input;
  const ps = context.propState;
  const privacy = inp?.privacy ?? 0;
  const browseW = privacy <= 0.3 ? propStateWeight(ps, "browse") : 0;
  const livePtr = Boolean(inp?.active && inp.pointerWeight > 0.05);
  const theta = ps?.active ? ps.phase * Math.PI * 2 : 0;
  const ptrX = livePtr
    ? clamp(inp!.pointer.x, -1, 1)
    : browseW > 0.02
      ? Math.sin(theta * 0.5) * 0.78 * browseW
      : 0;
  const ptrY = livePtr
    ? clamp(inp!.pointer.y, -1, 1)
    : browseW > 0.02
      ? Math.sin(theta) * 0.55 * browseW
      : 0;
  const stateClick =
    !livePtr && browseW > 0.05
      ? Math.pow(Math.max(0, Math.sin(theta * 1.5)), 6) * 0.85 * browseW
      : 0;
  const leftPress = Math.max(
    inp?.active ? clamp(inp.pointerLeft, 0, 1) : 0,
    stateClick,
  );
  const rightPress = inp?.active ? clamp(inp.pointerRight, 0, 1) : 0;
  const stateScroll =
    !livePtr && browseW > 0.05 ? Math.sin(theta * 2) * 0.85 * browseW : 0;
  const scroll =
    inp?.active && Math.abs(inp.scrollPulse) > 0.05
      ? clamp(inp.scrollPulse, -1, 1)
      : stateScroll;

  const mx = (offsetX + ptrX * 0.055) * s;
  const my = (offsetY + ptrY * 0.05 + Math.max(leftPress, rightPress) * 0.012) * s;
  const mw = 0.155 * s;
  const mh = 0.195 * s;

  const pebblePath = [
    `M ${r2(mx)} ${r2(my - mh)}`,
    `C ${r2(mx + mw * 0.88)} ${r2(my - mh)} ${r2(mx + mw)} ${r2(my - mh * 0.32)} ${r2(mx + mw * 0.96)} ${r2(my + mh * 0.2)}`,
    `C ${r2(mx + mw * 0.9)} ${r2(my + mh * 0.8)} ${r2(mx + mw * 0.52)} ${r2(my + mh)} ${r2(mx)} ${r2(my + mh)}`,
    `C ${r2(mx - mw * 0.52)} ${r2(my + mh)} ${r2(mx - mw * 0.9)} ${r2(my + mh * 0.8)} ${r2(mx - mw * 0.96)} ${r2(my + mh * 0.2)}`,
    `C ${r2(mx - mw)} ${r2(my - mh * 0.32)} ${r2(mx - mw * 0.88)} ${r2(my - mh)} ${r2(mx)} ${r2(my - mh)} Z`,
  ].join(" ");

  return [
    // Single crisp minimal wireless mouse pebble (no busy mousepad clutter)
    {
      id: "ms-body",
      kind: "path",
      surface: "none",
      attrs: {
        d: pebblePath,
        fill: mouseFill,
        stroke,
        "stroke-width": r2(0.036 * s),
        "stroke-linejoin": "round",
      },
    },
    ...(leftPress > 0.08
      ? [
          {
            id: "ms-left-active",
            kind: "path" as const,
            surface: "none" as const,
            attrs: {
              d: `M ${r2(mx)} ${r2(my - mh * 0.92)} C ${r2(mx - mw * 0.78)} ${r2(my - mh * 0.9)} ${r2(mx - mw * 0.88)} ${r2(my - mh * 0.3)} ${r2(mx - mw * 0.86)} ${r2(my - mh * 0.06)} L ${r2(mx)} ${r2(my - mh * 0.06)} Z`,
              fill: active,
              opacity: r2(leftPress * 0.55),
            },
          },
        ]
      : []),
    ...(rightPress > 0.08
      ? [
          {
            id: "ms-right-active",
            kind: "path" as const,
            surface: "none" as const,
            attrs: {
              d: `M ${r2(mx)} ${r2(my - mh * 0.92)} C ${r2(mx + mw * 0.78)} ${r2(my - mh * 0.9)} ${r2(mx + mw * 0.88)} ${r2(my - mh * 0.3)} ${r2(mx + mw * 0.86)} ${r2(my - mh * 0.06)} L ${r2(mx)} ${r2(my - mh * 0.06)} Z`,
              fill: active,
              opacity: r2(rightPress * 0.55),
            },
          },
        ]
      : []),
    // Clean iconic scroll wheel pill
    {
      id: "ms-wheel",
      kind: "line",
      surface: "none",
      attrs: {
        x1: r2(mx),
        y1: r2(my - mh * 0.56 + scroll * 0.02 * s),
        x2: r2(mx),
        y2: r2(my - mh * 0.2 + scroll * 0.02 * s),
        stroke: active,
        "stroke-width": r2(0.036 * s),
        "stroke-linecap": "round",
      },
    },
  ];
}

function rotatedRoundedRectPath(
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  rad: number,
  rot = 0,
): string {
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  const r = Math.min(rad, hw * 0.48, hh * 0.48);
  const pt = (lx: number, ly: number) =>
    `${r2(cx + lx * cr - ly * sr)} ${r2(cy + lx * sr + ly * cr)}`;
  return [
    `M ${pt(-hw + r, -hh)}`,
    `L ${pt(hw - r, -hh)}`,
    `Q ${pt(hw, -hh)} ${pt(hw, -hh + r)}`,
    `L ${pt(hw, hh - r)}`,
    `Q ${pt(hw, hh)} ${pt(hw - r, hh)}`,
    `L ${pt(-hw + r, hh)}`,
    `Q ${pt(-hw, hh)} ${pt(-hw, hh - r)}`,
    `L ${pt(-hw, -hh + r)}`,
    `Q ${pt(-hw, -hh)} ${pt(-hw + r, -hh)} Z`,
  ].join(" ");
}

interface FloatingKeycapAnchor {
  originX: number;
  originY: number;
  spanX: number;
  spanY: number;
  riseTravel: number;
  stroke: string;
  fill?: string;
}

/**
 * Sculpted 3D floating keycap popups rendered in `stage.over-hands` for keyboard & laptop props.
 * Inspired by mofli-deskpet's tactile rising keycaps, rendered as pure monochrome SVG paths.
 */
function buildFloatingKeycaps(
  context: AttachmentContext,
  s: number,
  anchor: FloatingKeycapAnchor,
  syntheticKeys: readonly FloatingKeyState[] = [],
): (Shape & { slot?: string })[] {
  const inp = context.input;
  if (inp && inp.privacy > 0.3) return [];
  const liveKeys = inp?.active ? inp.floatingKeys : [];
  const keys = liveKeys.length > 0 ? liveKeys : syntheticKeys;
  if (!keys.length) {
    return [];
  }
  const stroke = anchor.stroke;
  const fill = anchor.fill ?? "paper";
  const shapes: (Shape & { slot?: string })[] = [];

  for (const fk of keys) {
    const u = clamp(fk.progress, 0, 1);
    const alpha =
      u < 0.08
        ? u / 0.08
        : u < 0.64
          ? 1
          : Math.pow(1 - (u - 0.64) / 0.36, 1.35);
    if (alpha <= 0.02) continue;

    // Springy pop-in with gentle overshoot + soft settling taper
    const popScale =
      u < 0.16
        ? 0.54 + (u / 0.16) * 0.58
        : u < 0.34
          ? 1.12 - ((u - 0.16) / 0.18) * 0.12
          : 1.0 - ((u - 0.34) / 0.66) * 0.1;

    const ease = 1 - Math.pow(1 - u, 3);
    const fan = Math.sin(fk.id * 2.35);
    const tilt = fan * 0.085 * ease;
    const cx =
      anchor.originX + fk.pos.x * anchor.spanX * s + fan * 0.055 * ease * s;
    const cy =
      anchor.originY +
      fk.pos.y * anchor.spanY * s -
      ease * anchor.riseTravel * s;

    const label =
      fk.label ??
      (fk.accent === "confirm"
        ? "↵"
        : fk.accent === "space"
          ? "␣"
          : fk.accent === "esc"
            ? "ESC"
            : "●");
    const isSpace = fk.accent === "space" || label === "␣";
    const isAccent = fk.accent === "confirm" || fk.accent === "esc";
    const charCount = Array.from(label).length;

    const baseW = isSpace
      ? 0.4
      : charCount >= 3
        ? 0.33
        : charCount === 2 || isAccent || label === "⌫"
          ? 0.28
          : 0.23;
    const baseH = isSpace ? 0.2 : 0.22;
    const hw = baseW * 0.5 * s * popScale;
    const hh = baseH * 0.5 * s * popScale;
    const rad = 0.052 * s * popScale;
    const skirtDrop = 0.036 * s * popScale;
    const sc = s * popScale;

    // 3D bottom skirt (solid dark ink for accent Enter/Esc, soft paper+tint for regular caps)
    const skirtCx = cx - Math.sin(tilt) * skirtDrop;
    const skirtCy = cy + Math.cos(tilt) * skirtDrop;
    const skirtPath = rotatedRoundedRectPath(
      skirtCx,
      skirtCy,
      hw,
      hh,
      rad,
      tilt,
    );
    const topPath = rotatedRoundedRectPath(cx, cy, hw, hh, rad, tilt);

    shapes.push({
      id: `fk-${fk.id}-skirt`,
      kind: "path",
      slot: "stage.over-hands",
      surface: "none",
      attrs: {
        d: skirtPath,
        fill: isAccent ? stroke : fill,
        stroke,
        "stroke-width": r2(0.024 * sc),
        "stroke-linejoin": "round",
        opacity: r2(alpha),
      },
    });

    if (!isAccent) {
      shapes.push({
        id: `fk-${fk.id}-skirt-tint`,
        kind: "path",
        slot: "stage.over-hands",
        surface: "none",
        attrs: {
          d: skirtPath,
          fill: stroke,
          opacity: r2(alpha * 0.18),
        },
      });
    }

    // Crisp top keycap face (always paper-filled so it pops clearly off dark fur & light skins)
    shapes.push({
      id: `fk-${fk.id}-top`,
      kind: "path",
      slot: "stage.over-hands",
      surface: "none",
      attrs: {
        d: topPath,
        fill,
        stroke,
        "stroke-width": r2(0.023 * sc),
        "stroke-linejoin": "round",
        opacity: r2(alpha),
      },
    });

    // Crisp geometric rounded-stroke vector legend
    const glyphH = (isSpace ? 0.105 : 0.112) * sc;
    const glyphSw = (charCount >= 3 ? 0.019 : 0.025) * sc;
    shapes.push({
      id: `fk-${fk.id}-glyph`,
      kind: "path",
      slot: "stage.over-hands",
      surface: "none",
      attrs: {
        d: buildKeycapGlyphPath(label, cx, cy, glyphH, tilt),
        fill: "none",
        stroke,
        "stroke-width": r2(glyphSw),
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: r2(alpha),
      },
    });
  }

  return shapes;
}

export interface DefineDeskSetupOptions {
  id: string;
  theme: DeskPropTheme;
  keyboard?: boolean;
  mouse?: boolean;
  /** Emit sculpted floating keycap popups above the keyboard on keystrokes (default true). */
  floatingKeys?: boolean;
  mount?: string;
  slot?: string;
}

/**
 * Create a minimalist reactive keyboard + mouse attachment on character.prop
 * with configurable visual theme tokens and matching HandPoseGuide.
 */
export function defineDeskSetup(options: DefineDeskSetupOptions): Attachment {
  const { id, theme } = options;
  const showKeyboard = options.keyboard !== false;
  const showMouse = options.mouse !== false;
  const both = showKeyboard && showMouse;
  const kbCenter = both ? -0.22 : 0;
  const msCenter = both ? 0.76 : 0;
  const mount = options.mount ?? "character.prop";

  const handGuide: HandPoseGuide = {
    mount,
    restStrength: 0.74,
    leftRest: showKeyboard
      ? { rest: { x: kbCenter - 0.28, y: -0.14 }, tilt: 0.14 }
      : { rest: { x: -0.58, y: -0.22 }, tilt: 0.12 },
    rightRest: showKeyboard
      ? { rest: { x: kbCenter + 0.28, y: -0.14 }, tilt: -0.14 }
      : { rest: { x: msCenter, y: -0.08 }, tilt: -0.1 },
    leftKey: {
      rest: { x: kbCenter - 0.26, y: -0.15 },
      span: { x: 0.28, y: 0.1 },
      tilt: 0.14,
      pressOffset: { x: 0, y: 0.15 },
    },
    rightKey: {
      rest: { x: kbCenter + 0.26, y: -0.15 },
      span: { x: 0.28, y: 0.1 },
      tilt: -0.14,
      pressOffset: { x: 0, y: 0.15 },
    },
    rightPointer: showMouse
      ? {
          rest: { x: msCenter, y: -0.06 },
          span: { x: 0.07, y: 0.06 },
          tilt: -0.08,
          pressOffset: { x: 0, y: 0.06 },
        }
      : {
          rest: { x: kbCenter + 0.34, y: -0.14 },
          span: { x: 0.12, y: 0.08 },
          pressOffset: { x: 0, y: 0.06 },
        },
  };

  const states: PropStateSpec[] = [
    ...(showKeyboard
      ? [
          {
            id: "slow",
            label: "Steady Typing",
            description: "Relaxed, unhurried typing cadence",
            petReaction: {
              headPitch: 0.28,
              headSway: 0.12,
              bodyBounce: 0.12,
              rhythmHz: 1.2,
              faceCue: "focused" as const,
              handDrive: 0.62,
              handPattern: "alternate" as const,
            },
          },
          {
            id: "rapid",
            label: "Rapid Burst",
            description: "High-speed intense typing burst",
            petReaction: {
              headPitch: 0.44,
              headSway: 0.34,
              bodyBounce: 0.54,
              rhythmHz: 4.6,
              faceCue: "strain" as const,
              handDrive: 1.0,
              handPattern: "alternate" as const,
            },
          },
        ]
      : []),
    ...(showMouse
      ? [
          {
            id: "browse",
            label: "Mouse Browsing",
            description: "Casual pointer gliding and scrolling",
            petReaction: {
              headPitch: 0.2,
              headSway: 0.16,
              bodyBounce: 0.08,
              rhythmHz: 0.9,
              faceCue: "neutral" as const,
              handDrive: 0.78,
              handPattern: "glide" as const,
            },
          },
        ]
      : []),
  ];

  return {
    id,
    mount,
    slot: options.slot ?? "stage.desk",
    handGuide,
    states,
    hitArea: both
      ? { x: 0.04, y: 0.01, width: 1.92, height: 0.56 }
      : showKeyboard
        ? { x: 0, y: 0.01, width: 1.54, height: 0.52 }
        : { x: 0, y: 0, width: 0.44, height: 0.48 },
    parameters: {
      size: { min: 0.75, max: 1.25, default: 1 },
    },
    sample(context, parameters): (Shape & { slot?: string })[] {
      const size = clamp(parameters.size ?? 1, 0.75, 1.25);
      const shapes: (Shape & { slot?: string })[] = [];
      if (showKeyboard) {
        shapes.push(...buildMinimalKeyboard(theme, context, size, kbCenter));
      }
      if (showMouse) {
        shapes.push(
          ...buildMinimalMouse(theme, context, size, msCenter, both ? 0.01 : 0),
        );
      }
      if (showKeyboard && options.floatingKeys !== false) {
        const { stroke, fill } = resolveThemeColors(theme, context);
        const typeW = propStateWeight(context.propState, "slow", "rapid");
        const rapidW = propStateWeight(context.propState, "rapid");
        const syntheticKeys = synthesizeFloatingKeys(
          context.propState,
          typeW,
          2,
          lerp(1.25, 4.0, rapidW),
        );
        shapes.push(
          ...buildFloatingKeycaps(
            context,
            size,
            {
              originX: kbCenter * size,
              originY: -0.24 * size,
              spanX: 0.44,
              spanY: 0.06,
              riseTravel: 0.56,
              stroke,
              fill,
            },
            syntheticKeys,
          ),
        );
      }

      return shapes;
    },
  };
}

export type DefineDeskPropOptions = Omit<DefineDeskSetupOptions, "keyboard" | "mouse">;

export function defineDeskKeyboard(options: DefineDeskPropOptions): Attachment {
  return defineDeskSetup({ ...options, keyboard: true, mouse: false });
}

export function defineDeskMouse(options: DefineDeskPropOptions): Attachment {
  return defineDeskSetup({ ...options, keyboard: false, mouse: true });
}

export interface DefineStagePropOptions {
  id: string;
  mount?: string;
  slot?: string;
  /** Optional override color (defaults to monochrome host "ink" / "paper"). */
  accent?: string;
  /** Emit sculpted floating keycap popups on keystrokes when supported (default true). */
  floatingKeys?: boolean;
}

/**
 * Minimalist reactive mini laptop on character.prop (true across-the-desk perspective):
 * the open screen faces the pet, so the viewer sees the sleek back lid tilted gently toward
 * the camera (wider at the top edge, tapering slightly inward toward the hinge), a slim
 * inward-tapered bottom chassis spine underneath (never protruding toward the viewer),
 * and the lid renders in `stage.over-hands` so the pet's 3D paws sit naturally BEHIND the
 * screen typing on the keyboard while peeking softly around the sides.
 */
export function defineDeskLaptop(options: DefineStagePropOptions): Attachment {
  const { id } = options;
  const mount = options.mount ?? "character.prop";

  const handGuide: HandPoseGuide = {
    mount,
    restStrength: 0.8,
    leftRest: { rest: { x: -0.56, y: -0.04 }, tilt: 0.16 },
    rightRest: { rest: { x: 0.56, y: -0.04 }, tilt: -0.16 },
    leftKey: {
      rest: { x: -0.55, y: -0.14 },
      span: { x: 0.1, y: 0.1 },
      tilt: 0.22,
      pressOffset: { x: 0.05, y: 0.18 },
    },
    rightKey: {
      rest: { x: 0.55, y: -0.14 },
      span: { x: 0.1, y: 0.1 },
      tilt: -0.22,
      pressOffset: { x: -0.05, y: 0.18 },
    },
    rightPointer: {
      rest: { x: 0.58, y: 0.02 },
      span: { x: 0.1, y: 0.07 },
      tilt: -0.12,
      pressOffset: { x: 0, y: 0.06 },
    },
  };

  const states: PropStateSpec[] = [
    {
      id: "slow",
      label: "Steady Typing",
      description: "Calm, focused laptop typing",
      petReaction: {
        headPitch: 0.26,
        headSway: 0.1,
        bodyBounce: 0.12,
        rhythmHz: 1.2,
        faceCue: "focused",
        handDrive: 0.6,
        handPattern: "alternate",
      },
    },
    {
      id: "rapid",
      label: "Rapid Burst",
      description: "Fast, intense laptop coding burst",
      petReaction: {
        headPitch: 0.42,
        headSway: 0.32,
        bodyBounce: 0.52,
        rhythmHz: 4.5,
        faceCue: "strain",
        handDrive: 1.0,
        handPattern: "alternate",
      },
    },
  ];

  return {
    id,
    mount,
    // Lid sits in front of the pet's paws (paws reach behind the screen to type on the keyboard!)
    slot: options.slot ?? "stage.over-hands",
    handGuide,
    states,
    hitArea: { x: 0, y: -0.06, width: 1.24, height: 0.66 },
    parameters: {
      size: { min: 0.75, max: 1.25, default: 1 },
    },
    sample(context, parameters): (Shape & { slot?: string })[] {
      const s = clamp(parameters.size ?? 1, 0.75, 1.25);
      const inkToken = options.accent ?? "ink";
      const inp = context.input;
      const ps = context.propState;
      const privacy = inp?.privacy ?? 0;
      const typeW = privacy <= 0.3 ? propStateWeight(ps, "slow", "rapid") : 0;
      const rapidW = privacy <= 0.3 ? propStateWeight(ps, "rapid") : 0;
      const stateRecoil =
        ps?.active && typeW > 0.05
          ? Math.abs(Math.sin(ps.phase * Math.PI * 2)) *
            lerp(0.28, 0.92, rapidW) *
            typeW
          : 0;
      const recoil = Math.max(inp?.deskRecoil ?? 0, stateRecoil) * 0.018 * s;
      const active = Boolean(inp?.active && privacy <= 0.3);
      const typing = Math.max(
        active ? clamp(inp!.typingEnergy, 0, 1) : 0,
        typeW * lerp(0.32, 0.96, rapidW),
      );
      const statePulse =
        ps?.active && typeW > 0.05
          ? (0.45 + 0.55 * Math.abs(Math.sin(ps.phase * Math.PI * 2))) *
            lerp(0.55, 1.0, rapidW) *
            typeW
          : 0;
      const glowPulse = Math.max(
        active ? Math.max(inp!.keyHighlight, typing * 0.7) : 0,
        statePulse,
      );

      // Independent concurrent expanding lid pulse rings per recent keystroke (accelerates with cadence, never resets)
      const lpWaveDur = lerp(0.52, 0.34, typing);
      const lpKeyPops = active ? inp!.floatingKeys.slice(-3) : [];
      const syntheticKeys =
        privacy <= 0.3
          ? synthesizeFloatingKeys(ps, typeW, 2, lerp(1.2, 3.9, rapidW))
          : [];

      // True across-the-desk perspective:
      // Open lid tilts ~18 deg toward viewer -> TOP edge is closer & WIDER, bottom hinge is NARROWER.
      const lidTop = -0.34 * s + recoil;
      const lidBot = 0.16 * s + recoil;
      const lidTopHW = 0.58 * s;
      const lidBotHW = 0.49 * s;
      // Slim recessed bottom chassis tucked strictly underneath the narrow hinge (never flaring forward!)
      const baseTop = lidBot;
      const baseBot = 0.225 * s + recoil;
      const baseTopHW = 0.48 * s;
      const baseBotHW = 0.43 * s;
      const emblemY = (lidTop + lidBot) * 0.5 - 0.01 * s;

      // Custom tapered lid path: softer rounded upper corners, crisper lower hinge corners
      const rTop = 0.075 * s;
      const rBot = 0.036 * s;
      const lidPath = [
        `M ${r2(-lidTopHW + rTop)} ${r2(lidTop)}`,
        `L ${r2(lidTopHW - rTop)} ${r2(lidTop)}`,
        `Q ${r2(lidTopHW)} ${r2(lidTop)} ${r2(lidTopHW - 0.012 * s)} ${r2(lidTop + rTop)}`,
        `L ${r2(lidBotHW + 0.006 * s)} ${r2(lidBot - rBot)}`,
        `Q ${r2(lidBotHW)} ${r2(lidBot)} ${r2(lidBotHW - rBot)} ${r2(lidBot)}`,
        `L ${r2(-lidBotHW + rBot)} ${r2(lidBot)}`,
        `Q ${r2(-lidBotHW)} ${r2(lidBot)} ${r2(-lidBotHW - 0.006 * s)} ${r2(lidBot - rBot)}`,
        `L ${r2(-lidTopHW + 0.012 * s)} ${r2(lidTop + rTop)}`,
        `Q ${r2(-lidTopHW)} ${r2(lidTop)} ${r2(-lidTopHW + rTop)} ${r2(lidTop)} Z`,
      ].join(" ");

      const shapes: (Shape & { slot?: string })[] = [
        // Slim inward-tapered bottom chassis resting on desk beneath hinge
        {
          id: "lp-base",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedTrapPath(0, baseTop, baseBot, baseTopHW, baseBotHW, 0.024 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.034 * s),
            "stroke-linejoin": "round",
          },
        },
        // Subtle recessed underside shadow tint on bottom chassis
        {
          id: "lp-base-tint",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedTrapPath(
              0,
              baseTop + 0.008 * s,
              baseBot - 0.008 * s,
              baseTopHW - 0.025 * s,
              baseBotHW - 0.025 * s,
              0.018 * s,
            ),
            fill: inkToken,
            opacity: 0.14,
          },
        },
        // Sleek paper back lid tilted gently toward the viewer (wider top -> narrower hinge)
        {
          id: "lp-deck",
          kind: "path",
          surface: "none",
          attrs: {
            d: lidPath,
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.036 * s),
            "stroke-linejoin": "round",
          },
        },
        // Crisp recessed center hinge clutch bar along the lid-to-base seam
        {
          id: "lp-hinge",
          kind: "line",
          surface: "none",
          attrs: {
            x1: r2(-0.18 * s),
            y1: r2(lidBot + 0.004 * s),
            x2: r2(0.18 * s),
            y2: r2(lidBot + 0.004 * s),
            stroke: inkToken,
            "stroke-width": r2(0.036 * s),
            "stroke-linecap": "round",
          },
        },
        // Subtle minimalist geometric ring emblem centered on the laptop lid (no competing face)
        {
          id: "lp-emblem-ring",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: 0,
            cy: r2(emblemY),
            rx: r2(0.062 * s),
            ry: r2(0.056 * s),
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2(0.026 * s),
            opacity: r2(privacy > 0.3 ? 0.25 : 0.72),
          },
        },
        // Gentle center status dot that lights up softly during typing
        {
          id: "lp-emblem-dot",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: 0,
            cy: r2(emblemY),
            rx: r2((0.02 + glowPulse * 0.01) * s),
            ry: r2((0.018 + glowPulse * 0.009) * s),
            fill: inkToken,
            opacity: r2(privacy > 0.3 ? 0.18 : 0.25 + glowPulse * 0.68),
          },
        },
      ];

      if (lpKeyPops.length > 0) {
        for (const fk of lpKeyPops) {
          if (fk.age < 0 || fk.age >= lpWaveDur) continue;
          const p = fk.age / lpWaveDur;
          const ease = 1 - Math.pow(1 - p, 3);
          const alpha =
            Math.sin(clamp(p / 0.14, 0, 1) * Math.PI * 0.5) *
            Math.pow(1 - p, 1.8) *
            0.46;
          if (alpha <= 0.015) continue;
          shapes.push({
            id: `lp-key-pulse-${fk.id}`,
            kind: "ellipse",
            surface: "none",
            attrs: {
              cx: 0,
              cy: r2(emblemY),
              rx: r2((0.068 + ease * 0.095) * s),
              ry: r2((0.062 + ease * 0.086) * s),
              fill: "none",
              stroke: inkToken,
              "stroke-width": r2(0.022 * (1 - p * 0.65) * s),
              opacity: r2(alpha),
            },
          });
        }
      } else if (ps?.active && typeW > 0.05 && privacy <= 0.3) {
        const ringCount = rapidW > 0.35 ? 2 : 1;
        for (let i = 0; i < ringCount; i++) {
          const p = (((ps.phase + i * 0.5) % 1) + 1) % 1;
          const ease = 1 - Math.pow(1 - p, 3);
          const alpha =
            Math.sin(clamp(p / 0.14, 0, 1) * Math.PI * 0.5) *
            Math.pow(1 - p, 1.8) *
            lerp(0.32, 0.52, rapidW) *
            typeW;
          if (alpha <= 0.015) continue;
          shapes.push({
            id: `lp-key-pulse-s${i}`,
            kind: "ellipse",
            surface: "none",
            attrs: {
              cx: 0,
              cy: r2(emblemY),
              rx: r2((0.068 + ease * 0.095) * s),
              ry: r2((0.062 + ease * 0.086) * s),
              fill: "none",
              stroke: inkToken,
              "stroke-width": r2(0.022 * (1 - p * 0.65) * s),
              opacity: r2(alpha),
            },
          });
        }
      }

      if (options.floatingKeys !== false) {
        shapes.push(
          ...buildFloatingKeycaps(
            context,
            s,
            {
              originX: 0,
              originY: lidTop - 0.02 * s,
              spanX: 0.44,
              spanY: 0.03,
              riseTravel: 0.46,
              stroke: inkToken,
              fill: "paper",
            },
            syntheticKeys,
          ),
        );
      }

      return shapes;
    },
  };
}

/**
 * Minimalist reactive drawing tablet + stylus on character.prop:
 * airy paper slab with bold ink outline (matching the keyboard's exact visual weight),
 * subtle tinted active drawing canvas, minimal dial, and a crisp paper-filled tapered stylus.
 */
export function defineDeskTablet(options: DefineStagePropOptions): Attachment {
  const { id } = options;
  const mount = options.mount ?? "character.prop";

  const handGuide: HandPoseGuide = {
    mount,
    restStrength: 0.84,
    leftRest: { rest: { x: -0.6, y: -0.04 }, tilt: 0.16 },
    rightRest: { rest: { x: 0.36, y: -0.11 }, tilt: -0.22 },
    leftKey: {
      rest: { x: -0.6, y: -0.02 },
      span: { x: 0.03, y: 0.09 },
      tilt: 0.18,
      pressOffset: { x: 0, y: 0.06 },
    },
    rightKey: {
      rest: { x: 0.24, y: -0.06 },
      span: { x: 0.28, y: 0.08 },
      tilt: -0.22,
      pressOffset: { x: 0, y: 0.05 },
    },
    rightPointer: {
      rest: { x: 0.26, y: -0.07 },
      span: { x: 0.36, y: 0.1 },
      tilt: -0.24,
      pressOffset: { x: 0, y: 0.05 },
    },
  };

  const states: PropStateSpec[] = [
    {
      id: "sketch",
      label: "Free Sketch",
      description: "Relaxed sweeping drawing strokes",
      petReaction: {
        headPitch: 0.28,
        headSway: 0.22,
        bodyBounce: 0.12,
        rhythmHz: 0.85,
        faceCue: "cozy",
        handDrive: 0.78,
        handPattern: "glide",
      },
    },
    {
      id: "detail",
      label: "Fine Inking",
      description: "Focused high-precision stylus detailing",
      petReaction: {
        headPitch: 0.44,
        headSway: 0.08,
        bodyBounce: 0.08,
        rhythmHz: 1.85,
        faceCue: "focused",
        handDrive: 0.95,
        handPattern: "glide",
      },
    },
  ];

  return {
    id,
    mount,
    slot: options.slot ?? "stage.desk",
    handGuide,
    states,
    hitArea: { x: 0, y: 0.0, width: 1.66, height: 0.54 },
    parameters: {
      size: { min: 0.75, max: 1.25, default: 1 },
    },
    sample(context, parameters): (Shape & { slot?: string })[] {
      const s = clamp(parameters.size ?? 1, 0.75, 1.25);
      const inkToken = options.accent ?? "ink";
      const inp = context.input;
      const ps = context.propState;
      const privacy = inp?.privacy ?? 0;
      const sketchW = privacy <= 0.3 ? propStateWeight(ps, "sketch") : 0;
      const detailW = privacy <= 0.3 ? propStateWeight(ps, "detail") : 0;
      const drawW = clamp(sketchW + detailW, 0, 1);
      const livePtr = Boolean(inp?.active && inp.pointerWeight > 0.05);
      const theta = ps?.active ? ps.phase * Math.PI * 2 : 0;
      const keyGlow = Math.max(
        inp?.active && privacy <= 0.3 ? inp.keyHighlight : 0,
        detailW * (0.45 + 0.35 * Math.sin(theta * 2)),
      );
      const stateX =
        sketchW * Math.sin(theta * 0.5) * 0.74 +
        detailW * (0.18 + Math.sin(theta) * 0.26);
      const stateY =
        sketchW * Math.sin(theta) * 0.45 +
        detailW * Math.cos(theta * 2) * 0.24;
      const ptrX = livePtr
        ? clamp(inp!.pointer.x, -1, 1)
        : drawW > 0.02
          ? lerp(0.12, stateX, drawW)
          : 0.12;
      const ptrY = livePtr
        ? clamp(inp!.pointer.y, -1, 1)
        : drawW > 0.02
          ? lerp(-0.02, stateY, drawW)
          : -0.02;
      const statePress =
        !livePtr && drawW > 0.05
          ? clamp(
              sketchW * (0.35 + 0.35 * Math.abs(Math.sin(theta * 0.5))) +
                detailW * 0.85,
              0,
              1,
            )
          : 0;
      const penPress = Math.max(
        inp?.active ? Math.max(inp.pointerLeft, inp.pointerRight) : 0,
        statePress,
      );

      const topY = -0.21 * s;
      const botY = 0.22 * s;
      const topHW = 0.74 * s;
      const botHW = 0.8 * s;

      const scrTop = topY + 0.058 * s;
      const scrBot = botY - 0.058 * s;
      const scrCx = 0.11 * s;
      const scrTopHW = 0.54 * s;
      const scrBotHW = 0.58 * s;
      const nibX = scrCx + ptrX * 0.34 * s;
      const nibY = (scrTop + scrBot) * 0.5 + ptrY * 0.1 * s;

      // Crisp paper-filled tapered stylus pen polygon (long enough so both nib & cap peek cleanly around the paw)
      const px = nibX;
      const py = nibY + penPress * 0.012 * s;
      const dx = 0.45 * s;
      const dy = -0.32 * s;
      const len = Math.hypot(dx, dy);
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const wBase = 0.038 * s;
      const tipJoint = 0.095 * s;
      const penPath = [
        `M ${r2(px)} ${r2(py)}`,
        `L ${r2(px + ux * tipJoint + nx * wBase)} ${r2(py + uy * tipJoint + ny * wBase)}`,
        `L ${r2(px + dx + nx * wBase)} ${r2(py + dy + ny * wBase)}`,
        `Q ${r2(px + dx + ux * wBase * 1.15)} ${r2(py + dy + uy * wBase * 1.15)} ${r2(px + dx - nx * wBase)} ${r2(py + dy - ny * wBase)}`,
        `L ${r2(px + ux * tipJoint - nx * wBase)} ${r2(py + uy * tipJoint - ny * wBase)} Z`,
      ].join(" ");

      const shapes: (Shape & { slot?: string })[] = [
        // Airy paper tablet frame with bold ink outline (exact same family as Mechanical Desk)
        {
          id: "tb-body",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedTrapPath(0, topY, botY, topHW, botHW, 0.085 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.036 * s),
            "stroke-linejoin": "round",
          },
        },
        // Minimal left dial circle + 2 neat shortcut ticks
        {
          id: "tb-dial",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(-0.58 * s),
            cy: r2(-0.055 * s),
            rx: r2(0.062 * s),
            ry: r2(0.05 * s),
            fill: keyGlow > 0.25 ? inkToken : "none",
            stroke: inkToken,
            "stroke-width": r2(0.026 * s),
            opacity: keyGlow > 0.25 ? 0.85 : 0.72,
          },
        },
        {
          id: "tb-btn-1",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(-0.59 * s),
            cy: r2(0.06 * s),
            rx: r2(0.022 * s),
            ry: r2(0.019 * s),
            fill: inkToken,
            opacity: keyGlow > 0.25 ? 0.9 : 0.45,
          },
        },
        {
          id: "tb-btn-2",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(-0.6 * s),
            cy: r2(0.125 * s),
            rx: r2(0.022 * s),
            ry: r2(0.019 * s),
            fill: inkToken,
            opacity: 0.45,
          },
        },
        // Soft tinted active drawing zone inside the paper tablet
        {
          id: "tb-screen",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedTrapPath(
              scrCx,
              scrTop,
              scrBot,
              scrTopHW,
              scrBotHW,
              0.04 * s,
            ),
            fill: inkToken,
            opacity: privacy > 0.3 ? 0.22 : 0.08,
          },
        },
      ];

      if (privacy > 0.3) {
        shapes.push({
          id: "tb-privacy-dot",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(scrCx),
            cy: r2((scrTop + scrBot) * 0.5),
            rx: r2(0.048 * s),
            ry: r2(0.042 * s),
            fill: inkToken,
            opacity: 0.9,
          },
        });
      } else {
        shapes.push({
          id: "tb-sketch-stroke",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(scrCx - 0.36 * s)} ${r2(scrBot - 0.07 * s)} C ${r2(scrCx - 0.16 * s)} ${r2(scrTop + 0.06 * s)} ${r2(scrCx + 0.04 * s)} ${r2(scrBot - 0.03 * s)} ${r2(nibX)} ${r2(nibY)}`,
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2((0.024 + penPress * 0.018) * s),
            "stroke-linecap": "round",
            opacity: r2(0.72 + penPress * 0.22),
          },
        });
        if (penPress > 0.15) {
          shapes.push({
            id: "tb-nib-dot",
            kind: "ellipse",
            surface: "none",
            attrs: {
              cx: r2(nibX),
              cy: r2(nibY),
              rx: r2((0.02 + penPress * 0.012) * s),
              ry: r2((0.02 + penPress * 0.012) * s),
              fill: inkToken,
              opacity: r2(penPress * 0.85),
            },
          });
        }
      }

      // Crisp paper-filled tapered stylus pen held in paw (above body & collar, gripped underneath paw)
      shapes.push(
        {
          id: "tb-pen-body",
          kind: "path",
          slot: "stage.under-hands",
          surface: "none",
          attrs: {
            d: penPath,
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.032 * s),
            "stroke-linejoin": "round",
          },
        },
        {
          id: "tb-pen-grip",
          kind: "line",
          slot: "stage.under-hands",
          surface: "none",
          attrs: {
            x1: r2(px + ux * tipJoint + nx * wBase * 0.85),
            y1: r2(py + uy * tipJoint + ny * wBase * 0.85),
            x2: r2(px + ux * tipJoint - nx * wBase * 0.85),
            y2: r2(py + uy * tipJoint - ny * wBase * 0.85),
            stroke: inkToken,
            "stroke-width": r2(0.022 * s),
          },
        },
      );

      return shapes;
    },
  };
}

/**
 * Minimalist reactive acoustic guitar held diagonally across the pet's belly on character.prop:
 * graceful smooth paper-filled figure-8 body, paper-filled neck & rounded headstock (zero bloated halo),
 * clearly visible sound hole beside the strumming paw, and 2 delicate strings.
 */
export function definePropGuitar(options: DefineStagePropOptions): Attachment {
  const { id } = options;
  const mount = options.mount ?? "character.prop";

  // Position right paw over the lower bout/bridge so the iconic sound hole stays 100% unobstructed!
  const handGuide: HandPoseGuide = {
    mount,
    restStrength: 1.0,
    leftRest: { rest: { x: -0.5, y: -0.62 }, tilt: 0.42 },
    rightRest: { rest: { x: 0.47, y: -0.24 }, tilt: -0.24 },
    leftKey: {
      rest: { x: -0.52, y: -0.63 },
      span: { x: 0.26, y: 0.13 },
      tilt: 0.44,
      pressOffset: { x: -0.02, y: 0.05 },
    },
    rightKey: {
      rest: { x: 0.45, y: -0.32 },
      span: { x: 0.04, y: 0.05 },
      tilt: -0.3,
      pressOffset: { x: 0.06, y: 0.22 },
    },
    rightPointer: {
      rest: { x: 0.46, y: -0.24 },
      span: { x: 0.06, y: 0.14 },
      tilt: -0.24,
      pressOffset: { x: 0.04, y: 0.12 },
    },
  };

  const states: PropStateSpec[] = [
    {
      id: "gentle",
      label: "Gentle Strum",
      description: "Warm, unhurried acoustic strumming",
      petReaction: {
        headPitch: 0.12,
        headSway: 0.34,
        bodyBounce: 0.22,
        rhythmHz: 1.25,
        faceCue: "cozy",
        handDrive: 0.65,
        handPattern: "strum",
      },
    },
    {
      id: "solo",
      label: "Upbeat Solo",
      description: "Energetic rapid acoustic solo",
      petReaction: {
        headPitch: 0.08,
        headSway: 0.64,
        bodyBounce: 0.58,
        rhythmHz: 3.4,
        faceCue: "excited",
        handDrive: 1.0,
        handPattern: "strum",
      },
    },
  ];

  return {
    id,
    mount,
    slot: options.slot ?? "stage.under-hands",
    handGuide,
    states,
    hitArea: { x: 0.05, y: -0.34, width: 1.48, height: 0.86 },
    parameters: {
      size: { min: 0.75, max: 1.25, default: 1 },
    },
    sample(context, parameters): (Shape & { slot?: string })[] {
      const s = clamp(parameters.size ?? 1, 0.75, 1.25);
      const inkToken = options.accent ?? "ink";
      const inp = context.input;
      const ps = context.propState;
      const privacy = inp?.privacy ?? 0;
      const activeAudio = Boolean(inp?.active && privacy <= 0.3);
      const gentleW = privacy <= 0.3 ? propStateWeight(ps, "gentle") : 0;
      const soloW = privacy <= 0.3 ? propStateWeight(ps, "solo") : 0;
      const strumStateW = clamp(gentleW + soloW, 0, 1);
      const keyPops = activeAudio ? inp!.floatingKeys : [];
      // Prefer right-hand / two-hand strums so left-hand fret slides don't cut off outgoing waves,
      // while still reacting smoothly if the user only types left-hand keys.
      const rightStrums = keyPops.filter((fk) => fk.hand !== "left");
      const activeStrums = rightStrums.length > 0 ? rightStrums : keyPops;
      const typing = activeAudio ? clamp(inp!.typingEnergy, 0, 1) : 0;
      const keyHighlight = activeAudio ? clamp(inp!.keyHighlight, 0, 1) : 0;
      const ptrBurst = activeAudio
        ? Math.max(inp!.pointerLeft, inp!.pointerRight, Math.abs(inp!.scrollPulse))
        : 0;
      const ptrFade =
        activeAudio && inp!.sincePointer < 0.52
          ? 1 - smoothstep(0.22, 0.52, inp!.sincePointer)
          : 0;
      const frenzy = clamp(
        Math.max(
          activeAudio
            ? Math.max(
                typing,
                Math.max(0, activeStrums.length - 1) * 0.28,
                ptrBurst * 0.85,
                ptrFade * 0.35,
              )
            : 0,
          soloW * 0.92 + gentleW * 0.18,
        ),
        0,
        1,
      );
      const smoothFrenzy = frenzy * frenzy * (3 - 2 * frenzy);
      const grooveEnergy = clamp(
        Math.max(
          activeAudio
            ? Math.max(typing, keyHighlight * 0.85, ptrBurst, ptrFade * 0.45)
            : 0,
          strumStateW * lerp(0.55, 1.0, soloW),
        ),
        0,
        1,
      );
      const latestPluckAge =
        activeStrums.length > 0
          ? activeStrums[activeStrums.length - 1]!.age
          : Infinity;
      const singleWeight =
        clamp(1 - smoothFrenzy * 1.4, 0, 1) *
        (1 - clamp(ptrFade * 2, 0, 1)) *
        (1 - clamp(strumStateW * 1.6, 0, 1));

      const ang = 0.435; // ~25 deg
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const bx = 0.21 * s;
      const by = -0.3 * s;
      // Supple damped wood-body bounce on single plucks, blending smoothly into continuous groove on rapid strumming/pointer motion
      const singleRock =
        latestPluckAge >= 0 && latestPluckAge < 1.2
          ? Math.exp(-latestPluckAge * 6.0) * Math.sin(latestPluckAge * 15) * 0.024 * s
          : 0;
      const grooveRock =
        lerp(Math.sin(context.time * 10), Math.sin(context.time * 18), smoothFrenzy) *
        (0.015 + smoothFrenzy * 0.013) *
        grooveEnergy *
        s;
      const rock = singleRock * singleWeight + grooveRock * (1 - singleWeight * 0.7);
      const pt = (u: number, v: number): [number, number] => [
        r2(bx + (u * ca - v * sa) * s),
        r2(by + (u * sa + v * ca) * s + rock),
      ];
      const pStr = (u: number, v: number) => {
        const [x, y] = pt(u, v);
        return `${x} ${y}`;
      };

      // Smooth tangent-continuous acoustic guitar silhouette (upper bout -> soft waist -> generous lower bout)
      const bodyPath = [
        `M ${pStr(-0.36, -0.06)}`,
        `C ${pStr(-0.36, -0.25)} ${pStr(-0.18, -0.3)} ${pStr(-0.04, -0.22)}`,
        `C ${pStr(0.03, -0.18)} ${pStr(0.08, -0.18)} ${pStr(0.14, -0.26)}`,
        `C ${pStr(0.24, -0.38)} ${pStr(0.49, -0.35)} ${pStr(0.51, 0)}`,
        `C ${pStr(0.49, 0.35)} ${pStr(0.24, 0.38)} ${pStr(0.14, 0.26)}`,
        `C ${pStr(0.08, 0.18)} ${pStr(0.03, 0.18)} ${pStr(-0.04, 0.22)}`,
        `C ${pStr(-0.18, 0.3)} ${pStr(-0.36, 0.25)} ${pStr(-0.36, 0.06)}`,
        `Z`,
      ].join(" ");

      // Clean paper-filled neck & rounded headstock (same clean stroke language as keyboard, zero bloated halo!)
      const neckPath = [
        `M ${pStr(-0.32, -0.056)}`,
        `L ${pStr(-1.08, -0.05)}`,
        `L ${pStr(-1.14, -0.095)}`,
        `Q ${pStr(-1.26, -0.12)} ${pStr(-1.31, -0.065)}`,
        `Q ${pStr(-1.33, 0)} ${pStr(-1.31, 0.065)}`,
        `Q ${pStr(-1.26, 0.12)} ${pStr(-1.14, 0.095)}`,
        `L ${pStr(-1.08, 0.05)}`,
        `L ${pStr(-0.32, 0.056)} Z`,
      ].join(" ");

      const [shX, shY] = pt(-0.03, 0);
      // Elastic sound-chamber breath right when the strings are plucked, sustaining smoothly during fast strums
      const singleBreath =
        latestPluckAge >= 0 && latestPluckAge < 0.32
          ? Math.exp(-latestPluckAge * 12) * Math.sin(latestPluckAge * 26) * 0.09
          : 0;
      const grooveBreath =
        lerp(Math.sin(context.time * 16), Math.sin(context.time * 26), smoothFrenzy) *
        (0.045 + smoothFrenzy * 0.04) *
        grooveEnergy;
      const holeBreath =
        1 + singleBreath * singleWeight + grooveBreath * (1 - singleWeight * 0.7);

      const shapes: Shape[] = [
        // Paper-filled neck + rounded headstock with crisp ink outline
        {
          id: "gt-neck",
          kind: "path",
          surface: "none",
          attrs: {
            d: neckPath,
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.034 * s),
            "stroke-linejoin": "round",
          },
        },
        // Nut line separating neck and headstock
        {
          id: "gt-nut",
          kind: "line",
          surface: "none",
          attrs: {
            x1: pt(-1.08, -0.048)[0],
            y1: pt(-1.08, -0.048)[1],
            x2: pt(-1.08, 0.048)[0],
            y2: pt(-1.08, 0.048)[1],
            stroke: inkToken,
            "stroke-width": r2(0.024 * s),
          },
        },
        // Graceful smooth paper-filled acoustic guitar body
        {
          id: "gt-body",
          kind: "path",
          surface: "none",
          attrs: {
            d: bodyPath,
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.036 * s),
            "stroke-linejoin": "round",
          },
        },
        // Iconic circular sound hole with subtle organic pluck resonance
        {
          id: "gt-soundhole",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: shX,
            cy: shY,
            rx: r2(0.105 * holeBreath * s),
            ry: r2(0.105 * holeBreath * s),
            fill: inkToken,
          },
        },
        // Clean minimal bridge bar
        {
          id: "gt-bridge",
          kind: "line",
          surface: "none",
          attrs: {
            x1: pt(0.24, -0.1)[0],
            y1: pt(0.24, -0.1)[1],
            x2: pt(0.24, 0.1)[0],
            y2: pt(0.24, 0.1)[1],
            stroke: inkToken,
            "stroke-width": r2(0.038 * s),
            "stroke-linecap": "round",
          },
        },
        // 2 delicate crisp strings with natural damped harmonic twang & continuous rapid-strum shimmer
        ...[-0.02, 0.02].map((vStr, idx): Shape => {
          const singleVib =
            latestPluckAge >= 0 && latestPluckAge < 1.05
              ? Math.exp(-latestPluckAge * 4.5) *
                Math.sin(latestPluckAge * 42 + idx * 1.5) *
                0.028
              : 0;
          const grooveVib =
            lerp(
              Math.sin(context.time * 36 + idx * 1.5),
              Math.sin(context.time * 52 + idx * 2.1),
              smoothFrenzy,
            ) *
            (0.018 + smoothFrenzy * 0.015) *
            grooveEnergy;
          const vib = singleVib * singleWeight + grooveVib * (1 - singleWeight * 0.7);
          const [x0, y0] = pt(-1.06, vStr);
          const [xm, ym] = pt(-0.02, vStr + vib);
          const [x1, y1] = pt(0.24, vStr * 1.35);
          return {
            id: `gt-string-${idx}`,
            kind: "path",
            surface: "none",
            attrs: {
              d: `M ${x0} ${y0} Q ${xm} ${ym} ${x1} ${y1}`,
              fill: "none",
              stroke: inkToken,
              "stroke-width": r2(0.011 * s),
              opacity: 0.42,
            },
          };
        }),
      ];

      // Organic concurrent outward-expanding acoustic wave arcs radiating from the sound hole
      interface GuitarWave {
        id: string;
        p: number;
        maxR: number;
        maxAlpha: number;
        maxSw: number;
        swaySeed: number;
      }
      const waves: GuitarWave[] = [];
      const waveDur = lerp(0.56, 0.32, smoothFrenzy);
      const recentStrums = activeStrums.slice(-4);

      for (const fk of recentStrums) {
        if (fk.age > 0 && fk.age < waveDur) {
          waves.push({
            id: `gt-wave-k${fk.id}`,
            p: fk.age / waveDur,
            maxR: 0.25 + smoothFrenzy * 0.04,
            maxAlpha: 0.62,
            maxSw: 0.024,
            swaySeed: fk.id * 1.7,
          });
        }
        if (recentStrums.length <= 2) {
          const echoAge = fk.age - 0.13;
          if (echoAge > 0 && echoAge < 0.64) {
            waves.push({
              id: `gt-wave-k${fk.id}e`,
              p: echoAge / 0.64,
              maxR: 0.3,
              maxAlpha: 0.44,
              maxSw: 0.018,
              swaySeed: fk.id * 1.7 + 1.9,
            });
          }
        }
      }

      // Continuous phase-locked acoustic waves on mouse movement/click/scroll (never freezes at 0!)
      if (ptrFade > 0.03 && waves.length < 2) {
        const count = ptrBurst > 0.14 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const p = (((context.time * 1.9 + i * 0.5) % 1) + 1) % 1;
          waves.push({
            id: `gt-wave-p${i}`,
            p,
            maxR: 0.26,
            maxAlpha: 0.56 * ptrFade,
            maxSw: 0.022,
            swaySeed: i * 1.9,
          });
        }
      }

      // State-driven phase-locked acoustic waves (gentle warm ripple vs solo multi-wave!)
      if (ps?.active && strumStateW > 0.04 && waves.length === 0) {
        const count = soloW > 0.35 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const p = (((ps.phase + i * 0.5) % 1) + 1) % 1;
          waves.push({
            id: `gt-wave-s${i}`,
            p,
            maxR: lerp(0.24, 0.31, soloW),
            maxAlpha: lerp(0.5, 0.66, soloW) * strumStateW,
            maxSw: lerp(0.02, 0.026, soloW),
            swaySeed: i * 2.1 + 0.7,
          });
        }
      }

      const arcDirections = [
        { key: "lo", centerAngle: 1.72 }, // downward-left into open canvas below guitar waist
        { key: "hi", centerAngle: -1.42 }, // upward-right across guitar waist
      ] as const;

      for (const w of waves) {
        const p = w.p;
        // Fast soft attack + long organic decay (never blinks on/off abruptly)
        const attack = Math.sin(clamp(p / 0.14, 0, 1) * Math.PI * 0.5);
        const decay = Math.pow(1 - p, 1.85);
        const alpha = attack * decay * w.maxAlpha;
        if (alpha <= 0.015) continue;

        // Cubic ease-out expansion starting right at the sound hole rim
        const ease = 1 - Math.pow(1 - p, 3);
        const rLocal = 0.118 + ease * w.maxR;
        const halfSpan = 0.44 + ease * 0.26;
        const sw = w.maxSw * (1 - p * 0.66);
        const rSvg = r2(rLocal * s);

        for (const dir of arcDirections) {
          const sway = Math.sin(context.time * 8 + w.swaySeed) * 0.035;
          const a0 = dir.centerAngle - halfSpan + sway;
          const a1 = dir.centerAngle + halfSpan + sway;
          const [ax0, ay0] = pt(
            -0.03 + Math.cos(a0) * rLocal,
            Math.sin(a0) * rLocal,
          );
          const [ax1, ay1] = pt(
            -0.03 + Math.cos(a1) * rLocal,
            Math.sin(a1) * rLocal,
          );
          shapes.push({
            id: `${w.id}-${dir.key}`,
            kind: "path",
            surface: "none",
            attrs: {
              d: `M ${ax0} ${ay0} A ${rSvg} ${rSvg} 0 0 1 ${ax1} ${ay1}`,
              fill: "none",
              stroke: inkToken,
              "stroke-width": r2(sw * s),
              "stroke-linecap": "round",
              opacity: r2(alpha),
            },
          });
        }
      }

      return shapes;
    },
  };
}

/** Curated built-in minimalist monochrome interactive props on character.prop. */
export const deskWorkstation = defineDeskSetup({
  id: "desk-workstation",
  theme: DESK_PROP_THEMES.studio,
});
export const deskLaptop = defineDeskLaptop({
  id: "desk-laptop",
});
export const deskTablet = defineDeskTablet({
  id: "desk-tablet",
});
export const propGuitar = definePropGuitar({
  id: "prop-guitar",
});

/** Additional themed desk workstation presets available via SDK import. */
export const deskStudio = deskWorkstation;
export const deskRetro = defineDeskSetup({
  id: "desk-retro",
  theme: DESK_PROP_THEMES.retro,
});
export const deskMidnight = defineDeskSetup({
  id: "desk-midnight",
  theme: DESK_PROP_THEMES.midnight,
});

export const deskProps = [
  { name: "Mechanical Desk", attachment: deskWorkstation },
  { name: "Mini Laptop", attachment: deskLaptop },
  { name: "Drawing Tablet", attachment: deskTablet },
  { name: "Acoustic Guitar", attachment: propGuitar },
  { name: "Retro Gamepad", attachment: propGamepad },
  { name: "Mini Synth", attachment: propSynth },
  { name: "Open Book", attachment: propBook },
  { name: "Warm Mug", attachment: propMug },
  { name: "Studio Mic", attachment: propMic },
  { name: "Wooden Fish", attachment: propMuyu },
  { name: "Retro Camera", attachment: propCamera },
] as const;

export const deskPack = defineResourcePack({
  id: "mofli.desk",
  version: 1,
  attachments: [...deskProps],
});

export default deskPack;
