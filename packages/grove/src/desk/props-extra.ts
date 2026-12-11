import {
  clamp,
  type Attachment,
  type FloatingKeyState,
  type HandPoseGuide,
  type PropStateSnapshot,
  type PropStateSpec,
  type Shape,
} from "@mofli/core";

const r2 = (n: number) => Math.round(n * 1000) / 1000;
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

function synthesizeExtraPops(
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
    const x = hand === "left" ? -0.6 + ((idx * 17) % 5) * 0.12 : 0.25 + ((idx * 13) % 5) * 0.15;
    const y = (((idx * 23) % 5) / 4 - 0.5) * 0.9;
    out.push({
      id: 20000 + idx,
      hand,
      pos: { x: clamp(x, -0.95, 0.95), y: clamp(y, -0.8, 0.8) },
      accent: idx % 5 === 0 ? "confirm" : "normal",
      label: idx % 5 === 0 ? "★" : undefined,
      age: ageEvents * 0.16,
      duration: lifetimeEvents * 0.16,
      progress,
    });
  }
  return out;
}

export interface DefineExtraPropOptions {
  id: string;
  mount?: string;
  slot?: string;
  /** Optional override color (defaults to monochrome host "ink" / "paper"). */
  accent?: string;
}

function roundedTrapPath(
  cx: number,
  topY: number,
  botY: number,
  topHW: number,
  botHW: number,
  radius: number,
): string {
  const rad = Math.min(radius, (botY - topY) * 0.45, topHW * 0.45, botHW * 0.45);
  const dx = botHW - topHW;
  const dy = Math.max(1e-4, botY - topY);
  const len = Math.hypot(dx, dy) || 1;
  const sx = (dx / len) * rad;
  const sy = (dy / len) * rad;
  return [
    `M ${r2(cx - topHW + rad)} ${r2(topY)}`,
    `L ${r2(cx + topHW - rad)} ${r2(topY)}`,
    `Q ${r2(cx + topHW)} ${r2(topY)} ${r2(cx + topHW + sx)} ${r2(topY + sy)}`,
    `L ${r2(cx + botHW - sx)} ${r2(botY - sy)}`,
    `Q ${r2(cx + botHW)} ${r2(botY)} ${r2(cx + botHW - rad)} ${r2(botY)}`,
    `L ${r2(cx - botHW + rad)} ${r2(botY)}`,
    `Q ${r2(cx - botHW)} ${r2(botY)} ${r2(cx - botHW + sx)} ${r2(botY - sy)}`,
    `L ${r2(cx - topHW - sx)} ${r2(topY + sy)}`,
    `Q ${r2(cx - topHW)} ${r2(topY)} ${r2(cx - topHW + rad)} ${r2(topY)} Z`,
  ].join(" ");
}

function roundedRectPath(
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  rad: number,
): string {
  const r = Math.min(rad, hw * 0.48, hh * 0.48);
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

/** Smooth rotated ellipse path (for tilted musical noteheads and sculpted highlights). */
function tiltedEllipsePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number,
): string {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = 0.55228475;
  const pt = (lx: number, ly: number) =>
    `${r2(cx + lx * c - ly * s)} ${r2(cy + lx * s + ly * c)}`;
  return [
    `M ${pt(rx, 0)}`,
    `C ${pt(rx, ry * k)} ${pt(rx * k, ry)} ${pt(0, ry)}`,
    `C ${pt(-rx * k, ry)} ${pt(-rx, ry * k)} ${pt(-rx, 0)}`,
    `C ${pt(-rx, -ry * k)} ${pt(-rx * k, -ry)} ${pt(0, -ry)}`,
    `C ${pt(rx * k, -ry)} ${pt(rx, -ry * k)} ${pt(rx, 0)} Z`,
  ].join(" ");
}

/** Crisp sculpted 4- or 5-point star with smooth concave waist. */
function starPath(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  points: number,
  rot = -Math.PI / 2,
): string {
  const cmds: string[] = [];
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const a = rot + (i * Math.PI) / points;
    const rad = i % 2 === 0 ? rOuter : rInner;
    const x = r2(cx + Math.cos(a) * rad);
    const y = r2(cy + Math.sin(a) * rad);
    cmds.push(`${i === 0 ? "M" : "L"} ${x} ${y}`);
  }
  return `${cmds.join(" ")} Z`;
}

/** Crisp sculpted rounded D-pad cross polygon (in controller local space via transform fn). */
function dpadCrossPath(
  pt: (lx: number, ly: number) => [number, number],
  cx: number,
  cy: number,
  arm: number,
  halfT: number,
  rad: number,
): string {
  const p = (lx: number, ly: number) => {
    const [x, y] = pt(cx + lx, cy + ly);
    return `${x} ${y}`;
  };
  const r = Math.min(rad, halfT * 0.65, (arm - halfT) * 0.45);
  return [
    `M ${p(-halfT + r, -arm)}`,
    `L ${p(halfT - r, -arm)}`,
    `Q ${p(halfT, -arm)} ${p(halfT, -arm + r)}`,
    `L ${p(halfT, -halfT)}`,
    `L ${p(arm - r, -halfT)}`,
    `Q ${p(arm, -halfT)} ${p(arm, -halfT + r)}`,
    `L ${p(arm, halfT - r)}`,
    `Q ${p(arm, halfT)} ${p(arm - r, halfT)}`,
    `L ${p(halfT, halfT)}`,
    `L ${p(halfT, arm - r)}`,
    `Q ${p(halfT, arm)} ${p(halfT - r, arm)}`,
    `L ${p(-halfT + r, arm)}`,
    `Q ${p(-halfT, arm)} ${p(-halfT, arm - r)}`,
    `L ${p(-halfT, halfT)}`,
    `L ${p(-arm + r, halfT)}`,
    `Q ${p(-arm, halfT)} ${p(-arm, halfT - r)}`,
    `L ${p(-arm, -halfT + r)}`,
    `Q ${p(-arm, -halfT)} ${p(-arm + r, -halfT)}`,
    `L ${p(-halfT, -halfT)}`,
    `L ${p(-halfT, -arm + r)}`,
    `Q ${p(-halfT, -arm)} ${p(-halfT + r, -arm)} Z`,
  ].join(" ");
}

/** Solid engraved-style musical note (`eighth` ♪ or `beamed` ♫) — zero stick-figure polylines. */
function buildEngravedNoteShapes(
  idPrefix: string,
  kind: "eighth" | "beamed",
  cx: number,
  cy: number,
  size: number,
  tilt: number,
  inkToken: string,
  alpha: number,
): (Shape & { slot?: string })[] {
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const tp = (lx: number, ly: number): [number, number] => [
    r2(cx + (lx * ct - ly * st) * size),
    r2(cy + (lx * st + ly * ct) * size),
  ];
  const pStr = (lx: number, ly: number) => {
    const [x, y] = tp(lx, ly);
    return `${x} ${y}`;
  };

  let solidD: string;
  if (kind === "eighth") {
    const [hx, hy] = tp(-0.18, 0.42);
    const head = tiltedEllipsePath(hx, hy, 0.34 * size, 0.23 * size, tilt - 0.42);
    // Stem + graceful tapered flag joined into one solid calligraphy silhouette
    const stemFlag = [
      `M ${pStr(0.06, 0.36)}`,
      `L ${pStr(0.06, -0.78)}`,
      `L ${pStr(0.18, -0.78)}`,
      `C ${pStr(0.24, -0.58)} ${pStr(0.68, -0.42)} ${pStr(0.62, -0.02)}`,
      `C ${pStr(0.58, 0.14)} ${pStr(0.46, 0.22)} ${pStr(0.38, 0.24)}`,
      `C ${pStr(0.46, 0.08)} ${pStr(0.48, -0.08)} ${pStr(0.42, -0.22)}`,
      `C ${pStr(0.34, -0.36)} ${pStr(0.22, -0.40)} ${pStr(0.18, -0.42)}`,
      `L ${pStr(0.18, 0.36)} Z`,
    ].join(" ");
    solidD = `${head} ${stemFlag}`;
  } else {
    const [h1x, h1y] = tp(-0.46, 0.44);
    const [h2x, h2y] = tp(0.36, 0.30);
    const head1 = tiltedEllipsePath(h1x, h1y, 0.3 * size, 0.21 * size, tilt - 0.38);
    const head2 = tiltedEllipsePath(h2x, h2y, 0.3 * size, 0.21 * size, tilt - 0.38);
    // Twin stems + crisp slanted top beam
    const frame = [
      `M ${pStr(-0.24, 0.38)}`,
      `L ${pStr(-0.24, -0.62)}`,
      `L ${pStr(0.66, -0.78)}`,
      `L ${pStr(0.66, 0.24)}`,
      `L ${pStr(0.54, 0.24)}`,
      `L ${pStr(0.54, -0.52)}`,
      `L ${pStr(-0.12, -0.40)}`,
      `L ${pStr(-0.12, 0.38)} Z`,
    ].join(" ");
    solidD = `${head1} ${head2} ${frame}`;
  }

  return [
    {
      id: `${idPrefix}-halo`,
      kind: "path",
      slot: "stage.over-hands",
      surface: "none",
      attrs: {
        d: solidD,
        fill: "paper",
        stroke: "paper",
        "stroke-width": r2(0.28 * size),
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
        opacity: r2(alpha * 0.92),
      },
    },
    {
      id: idPrefix,
      kind: "path",
      slot: "stage.over-hands",
      surface: "none",
      attrs: {
        d: solidD,
        fill: inkToken,
        opacity: r2(alpha),
      },
    },
  ];
}

/**
 * 1. Sculpted minimalist retro-modern gamepad (`prop-gamepad`):
 * ergonomic dual-grip shell with 2.5D bottom skirt, tactile L/R bumpers,
 * recessed circular pad wells, sculpted D-pad cross, ABXY diamond buttons,
 * and floating 3D glossy button pops above the controller.
 */
export function definePropGamepad(options: DefineExtraPropOptions): Attachment {
  const { id } = options;
  const mount = options.mount ?? "character.prop";

  const handGuide: HandPoseGuide = {
    mount,
    restStrength: 0.9,
    leftRest: { rest: { x: -0.64, y: 0.04 }, tilt: 0.24 },
    rightRest: { rest: { x: 0.64, y: 0.04 }, tilt: -0.24 },
    leftKey: {
      rest: { x: -0.6, y: 0.03 },
      span: { x: 0.05, y: 0.05 },
      tilt: 0.28,
      pressOffset: { x: 0.04, y: 0.05 },
    },
    rightKey: {
      rest: { x: 0.6, y: 0.03 },
      span: { x: 0.05, y: 0.05 },
      tilt: -0.28,
      pressOffset: { x: -0.04, y: 0.05 },
    },
    rightPointer: {
      rest: { x: 0.6, y: 0.03 },
      span: { x: 0.05, y: 0.05 },
      tilt: -0.26,
      pressOffset: { x: -0.04, y: 0.05 },
    },
  };

  const states: PropStateSpec[] = [
    {
      id: "casual",
      label: "Casual Play",
      description: "Relaxed steady controller gameplay",
      petReaction: {
        headPitch: 0.24,
        headSway: 0.18,
        bodyBounce: 0.18,
        rhythmHz: 1.7,
        faceCue: "focused",
        handDrive: 0.66,
        handPattern: "alternate",
      },
    },
    {
      id: "combo",
      label: "Combo Mash",
      description: "High-intensity button mashing combo",
      petReaction: {
        headPitch: 0.36,
        headSway: 0.42,
        bodyBounce: 0.58,
        rhythmHz: 4.8,
        faceCue: "excited",
        handDrive: 1.0,
        handPattern: "alternate",
      },
    },
  ];

  return {
    id,
    mount,
    slot: options.slot ?? "stage.under-hands",
    handGuide,
    states,
    hitArea: { x: 0, y: 0.02, width: 1.42, height: 0.62 },
    parameters: { size: { min: 0.75, max: 1.25, default: 1 } },
    sample(context, parameters): (Shape & { slot?: string })[] {
      const s = clamp(parameters.size ?? 1, 0.75, 1.25);
      const inkToken = options.accent ?? "ink";
      const inp = context.input;
      const ps = context.propState;
      const privacy = inp?.privacy ?? 0;
      const active = Boolean(inp?.active && privacy <= 0.3);
      const playW = privacy <= 0.3 ? propStateWeight(ps, "casual", "combo") : 0;
      const comboW = privacy <= 0.3 ? propStateWeight(ps, "combo") : 0;
      const theta = ps?.active ? ps.phase * Math.PI * 2 : 0;
      const stateLeft =
        ps?.active && playW > 0.05
          ? Math.pow(Math.max(0, Math.sin(theta)), 0.7) *
            lerp(0.62, 1.0, comboW) *
            playW
          : 0;
      const stateRight =
        ps?.active && playW > 0.05
          ? Math.pow(Math.max(0, Math.sin(theta + Math.PI)), 0.7) *
            lerp(0.62, 1.0, comboW) *
            playW
          : 0;
      const leftPress = Math.max(active ? inp!.leftHand.press : 0, stateLeft);
      const rightPress = Math.max(active ? inp!.rightHand.press : 0, stateRight);
      const ptrPress = active
        ? Math.max(inp!.pointerLeft, inp!.pointerRight)
        : 0;
      const mash = Math.max(leftPress, rightPress, ptrPress);
      const tilt = (rightPress - leftPress) * 0.068;
      const liftY = -mash * 0.02 * s;
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const cy0 = -0.02 * s + liftY;
      const pt = (lx: number, ly: number): [number, number] => [
        r2((lx * ct - ly * st) * s),
        r2(cy0 + (lx * st + ly * ct) * s),
      ];
      const pStr = (lx: number, ly: number) => {
        const [x, y] = pt(lx, ly);
        return `${x} ${y}`;
      };

      const shellContour = (dy: number) =>
        [
          `M ${pStr(-0.27, -0.22 + dy)}`,
          `L ${pStr(0.27, -0.22 + dy)}`,
          `C ${pStr(0.49, -0.22 + dy)} ${pStr(0.65, -0.10 + dy)} ${pStr(0.66, 0.06 + dy)}`,
          `C ${pStr(0.67, 0.22 + dy)} ${pStr(0.54, 0.30 + dy)} ${pStr(0.39, 0.25 + dy)}`,
          `C ${pStr(0.29, 0.22 + dy)} ${pStr(0.21, 0.14 + dy)} ${pStr(0, 0.14 + dy)}`,
          `C ${pStr(-0.21, 0.14 + dy)} ${pStr(-0.29, 0.22 + dy)} ${pStr(-0.39, 0.25 + dy)}`,
          `C ${pStr(-0.54, 0.30 + dy)} ${pStr(-0.67, 0.22 + dy)} ${pStr(-0.66, 0.06 + dy)}`,
          `C ${pStr(-0.65, -0.10 + dy)} ${pStr(-0.49, -0.22 + dy)} ${pStr(-0.27, -0.22 + dy)} Z`,
        ].join(" ");

      const lBumpDy = leftPress * 0.022;
      const rBumpDy = Math.max(rightPress, ptrPress) * 0.022;
      const bumperPath = (side: -1 | 1, dy: number) =>
        [
          `M ${pStr(side * 0.24, -0.21 + dy)}`,
          `C ${pStr(side * 0.34, -0.275 + dy)} ${pStr(side * 0.48, -0.265 + dy)} ${pStr(side * 0.54, -0.16 + dy)}`,
          `L ${pStr(side * 0.45, -0.14 + dy)}`,
          `L ${pStr(side * 0.24, -0.18 + dy)} Z`,
        ].join(" ");

      const [wlX, wlY] = pt(-0.35, -0.005);
      const [wrX, wrY] = pt(0.35, -0.005);
      const [ledX, ledY] = pt(0, -0.125);

      const dpadShiftX = leftPress > 0.15 ? ((inp?.lastKeyPos?.x ?? 0) < -0.35 ? -0.014 : 0.014) : 0;
      const dpadShiftY = leftPress > 0.15 ? ((inp?.lastKeyPos?.y ?? 0) < 0 ? -0.012 : 0.012) : 0;
      const [dpMidX, dpMidY] = pt(-0.35 + dpadShiftX, -0.005 + dpadShiftY);

      const lastX = inp?.lastKeyPos?.x ?? 0.5;
      const lastY = inp?.lastKeyPos?.y ?? 0;
      const abLit = rightPress > 0.2 || ptrPress > 0.2;
      const activeBtn = !abLit
        ? -1
        : active && (inp!.rightHand.press > 0.2 || ptrPress > 0.2)
          ? lastY < -0.2
            ? 0 // X (top)
            : lastX < 0.28
              ? 1 // Y (left)
              : lastY > 0.25
                ? 2 // B (bottom)
                : 3 // A (right)
          : Math.floor((ps?.phase ?? 0) * 2) % 4;

      const abxy = [
        { id: "x", lx: 0.35, ly: -0.095, dark: false },
        { id: "y", lx: 0.255, ly: -0.005, dark: false },
        { id: "b", lx: 0.35, ly: 0.085, dark: true },
        { id: "a", lx: 0.445, ly: -0.005, dark: true },
      ];

      const pillPath = (lx0: number, ly0: number, lx1: number, ly1: number) => {
        const [a0, a1] = pt(lx0, ly0);
        const [b0, b1] = pt(lx1, ly1);
        return `M ${a0} ${a1} L ${b0} ${b1}`;
      };

      const shapes: (Shape & { slot?: string })[] = [
        // Sculpted L / R top shoulder bumpers
        {
          id: "gp-bumper-l",
          kind: "path",
          surface: "none",
          attrs: {
            d: bumperPath(-1, lBumpDy),
            fill: leftPress > 0.25 ? inkToken : "paper",
            stroke: inkToken,
            "stroke-width": r2(0.03 * s),
            "stroke-linejoin": "round",
          },
        },
        {
          id: "gp-bumper-r",
          kind: "path",
          surface: "none",
          attrs: {
            d: bumperPath(1, rBumpDy),
            fill: abLit ? inkToken : "paper",
            stroke: inkToken,
            "stroke-width": r2(0.03 * s),
            "stroke-linejoin": "round",
          },
        },
        // 2.5D sculpted underside thickness skirt
        {
          id: "gp-skirt",
          kind: "path",
          surface: "none",
          attrs: {
            d: shellContour(0.048),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.034 * s),
            "stroke-linejoin": "round",
          },
        },
        {
          id: "gp-skirt-shade",
          kind: "path",
          surface: "none",
          attrs: {
            d: shellContour(0.044),
            fill: inkToken,
            opacity: 0.16,
          },
        },
        // Main top controller shell
        {
          id: "gp-body",
          kind: "path",
          surface: "none",
          attrs: {
            d: shellContour(0),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.036 * s),
            "stroke-linejoin": "round",
          },
        },
        // Subtle recessed circular wells around D-pad and ABXY diamond
        {
          id: "gp-well-l",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: wlX,
            cy: wlY,
            rx: r2(0.165 * s),
            ry: r2(0.155 * s),
            fill: inkToken,
            opacity: 0.085,
          },
        },
        {
          id: "gp-well-r",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: wrX,
            cy: wrY,
            rx: r2(0.165 * s),
            ry: r2(0.155 * s),
            fill: inkToken,
            opacity: 0.085,
          },
        },
        // Sculpted solid D-pad cross + subtle recessed thumb dimple
        {
          id: "gp-dpad",
          kind: "path",
          surface: "none",
          attrs: {
            d: dpadCrossPath(
              pt,
              -0.35 + dpadShiftX,
              -0.005 + dpadShiftY,
              0.118,
              0.036,
              0.018,
            ),
            fill: inkToken,
            opacity: r2(0.84 + leftPress * 0.16),
          },
        },
        {
          id: "gp-dpad-dimple",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: dpMidX,
            cy: dpMidY,
            rx: r2(0.022 * s),
            ry: r2(0.02 * s),
            fill: "paper",
            opacity: 0.34,
          },
        },
        // Miniature top status LED dot
        {
          id: "gp-led",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: ledX,
            cy: ledY,
            rx: r2(0.022 * s),
            ry: r2(0.02 * s),
            fill: inkToken,
            opacity: r2(active ? 0.35 + mash * 0.65 : 0.22),
          },
        },
        // Twin angled retro Select / Start pills
        {
          id: "gp-sel",
          kind: "path",
          surface: "none",
          attrs: {
            d: pillPath(-0.085, 0.04, -0.025, -0.015),
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2(0.026 * s),
            "stroke-linecap": "round",
            opacity: 0.34,
          },
        },
        {
          id: "gp-start",
          kind: "path",
          surface: "none",
          attrs: {
            d: pillPath(0.025, 0.04, 0.085, -0.015),
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2(0.026 * s),
            "stroke-linecap": "round",
            opacity: 0.34,
          },
        },
      ];

      // Sculpted ABXY diamond buttons
      abxy.forEach((btn, idx) => {
        const lit = activeBtn === idx;
        const [bx, by] = pt(btn.lx, btn.ly + (lit ? 0.01 : 0));
        const rad = 0.04 * s;
        shapes.push({
          id: `gp-btn-${btn.id}`,
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: bx,
            cy: by,
            rx: r2(rad),
            ry: r2(rad * 0.94),
            fill: lit || btn.dark ? inkToken : "paper",
            stroke: inkToken,
            "stroke-width": r2(0.02 * s),
            opacity: lit ? 1 : btn.dark ? 0.85 : 0.95,
          },
        });
        // Crisp glossy highlight pinpoint on dark/pressed buttons
        if (btn.dark || lit) {
          shapes.push({
            id: `gp-btn-${btn.id}-glint`,
            kind: "ellipse",
            surface: "none",
            attrs: {
              cx: r2(bx - 0.012 * s),
              cy: r2(by - 0.012 * s),
              rx: r2(0.011 * s),
              ry: r2(0.009 * s),
              fill: "paper",
              opacity: lit ? 0.9 : 0.45,
            },
          });
        }
      });

      // Sculpted 3D floating button badges (solid star / directional triangle / glossy cap — zero stick fonts)
      const gpLivePops = active ? inp!.floatingKeys : [];
      const gpPops =
        gpLivePops.length > 0
          ? gpLivePops
          : privacy <= 0.3
            ? synthesizeExtraPops(ps, playW, 2, lerp(1.3, 3.8, comboW))
            : [];
      if (gpPops.length) {
        for (const fk of gpPops) {
          const u = clamp(fk.progress, 0, 1);
          const alpha =
            u < 0.1
              ? u / 0.1
              : u < 0.6
                ? 1
                : Math.pow(1 - (u - 0.6) / 0.4, 1.35);
          if (alpha <= 0.02) continue;
          const ease = 1 - Math.pow(1 - u, 3);
          const pop =
            u < 0.16
              ? 0.56 + (u / 0.16) * 0.54
              : u < 0.34
                ? 1.1 - ((u - 0.16) / 0.18) * 0.1
                : 1.0 - ((u - 0.34) / 0.66) * 0.1;
          const fan = Math.sin(fk.id * 2.4);
          const isLeft = fk.hand === "left";
          const gx = (isLeft ? -0.36 : 0.36) * s + fan * 0.11 * ease * s;
          const gy = -0.3 * s - ease * 0.46 * s;
          const sc = s * pop;
          const rad = 0.112 * sc;
          const isStar = fk.accent === "confirm" || fk.label === "★";

          // 3D button cap skirt + top face
          shapes.push(
            {
              id: `gp-pop-${fk.id}-skirt`,
              kind: "ellipse",
              slot: "stage.over-hands",
              surface: "none",
              attrs: {
                cx: r2(gx),
                cy: r2(gy + 0.026 * sc),
                rx: r2(rad),
                ry: r2(rad * 0.92),
                fill: inkToken,
                opacity: r2(alpha * 0.85),
              },
            },
            {
              id: `gp-pop-${fk.id}-ring`,
              kind: "ellipse",
              slot: "stage.over-hands",
              surface: "none",
              attrs: {
                cx: r2(gx),
                cy: r2(gy),
                rx: r2(rad),
                ry: r2(rad * 0.92),
                fill: "paper",
                stroke: inkToken,
                "stroke-width": r2(0.022 * sc),
                opacity: r2(alpha),
              },
            },
          );

          if (isStar) {
            shapes.push({
              id: `gp-pop-${fk.id}-icon`,
              kind: "path",
              slot: "stage.over-hands",
              surface: "none",
              attrs: {
                d: starPath(gx, gy, 0.064 * sc, 0.028 * sc, 5, -Math.PI / 2 + fan * 0.12),
                fill: inkToken,
                opacity: r2(alpha),
              },
            });
          } else if (isLeft) {
            // Crisp solid directional triangle arrow
            const dir = fk.pos.y < -0.25 ? -Math.PI / 2 : fk.pos.y > 0.25 ? Math.PI / 2 : fk.pos.x < -0.5 ? Math.PI : 0;
            const ca = Math.cos(dir);
            const sa = Math.sin(dir);
            const tp = (lx: number, ly: number) =>
              `${r2(gx + (lx * ca - ly * sa) * sc)} ${r2(gy + (lx * sa + ly * ca) * sc)}`;
            shapes.push({
              id: `gp-pop-${fk.id}-icon`,
              kind: "path",
              slot: "stage.over-hands",
              surface: "none",
              attrs: {
                d: `M ${tp(0.056, 0)} L ${tp(-0.042, -0.05)} L ${tp(-0.042, 0.05)} Z`,
                fill: inkToken,
                "stroke-linejoin": "round",
                opacity: r2(alpha),
              },
            });
          } else {
            // Crisp bold arcade circle / diamond symbol inside cap
            const isAlt = fk.id % 2 === 1;
            shapes.push(
              isAlt
                ? {
                    id: `gp-pop-${fk.id}-icon`,
                    kind: "path",
                    slot: "stage.over-hands",
                    surface: "none",
                    attrs: {
                      d: `M ${r2(gx)} ${r2(gy - 0.054 * sc)} L ${r2(gx + 0.054 * sc)} ${r2(gy)} L ${r2(gx)} ${r2(gy + 0.054 * sc)} L ${r2(gx - 0.054 * sc)} ${r2(gy)} Z`,
                      fill: inkToken,
                      opacity: r2(alpha),
                    },
                  }
                : {
                    id: `gp-pop-${fk.id}-icon`,
                    kind: "ellipse",
                    slot: "stage.over-hands",
                    surface: "none",
                    attrs: {
                      cx: r2(gx),
                      cy: r2(gy),
                      rx: r2(0.044 * sc),
                      ry: r2(0.044 * sc),
                      fill: "none",
                      stroke: inkToken,
                      "stroke-width": r2(0.026 * sc),
                      opacity: r2(alpha),
                    },
                  },
            );
          }
        }
      }

      return shapes;
    },
  };
}

/**
 * 2. Sculpted pocket synthesizer (`prop-synth` — OP-1 inspired minimalism):
 * 2.5D beveled desktop synth deck with speaker micro-dots, live dark OLED waveform screen,
 * 3 sculpted rotary encoders, recessed 1-octave keybed with 3D sharp keys,
 * and engraved solid floating musical notes (`♪` / `♫`).
 */
export function definePropSynth(options: DefineExtraPropOptions): Attachment {
  const { id } = options;
  const mount = options.mount ?? "character.prop";

  const handGuide: HandPoseGuide = {
    mount,
    restStrength: 0.78,
    leftRest: { rest: { x: -0.3, y: 0.11 }, tilt: 0.14 },
    rightRest: { rest: { x: 0.34, y: 0.11 }, tilt: -0.14 },
    leftKey: {
      rest: { x: -0.28, y: 0.09 },
      span: { x: 0.26, y: 0.04 },
      tilt: 0.16,
      pressOffset: { x: 0, y: 0.08 },
    },
    rightKey: {
      rest: { x: 0.34, y: 0.09 },
      span: { x: 0.26, y: 0.04 },
      tilt: -0.16,
      pressOffset: { x: 0, y: 0.08 },
    },
    rightPointer: {
      rest: { x: 0.16, y: 0.1 },
      span: { x: 0.42, y: 0.04 },
      tilt: -0.12,
      pressOffset: { x: 0, y: 0.08 },
    },
  };

  const states: PropStateSpec[] = [
    {
      id: "melody",
      label: "Calm Melody",
      description: "Gentle melodic keyboard playing",
      petReaction: {
        headPitch: 0.22,
        headSway: 0.28,
        bodyBounce: 0.18,
        rhythmHz: 1.5,
        faceCue: "cozy",
        handDrive: 0.65,
        handPattern: "alternate",
      },
    },
    {
      id: "arpeggio",
      label: "Fast Arpeggio",
      description: "Upbeat rapid synth arpeggio",
      petReaction: {
        headPitch: 0.28,
        headSway: 0.52,
        bodyBounce: 0.48,
        rhythmHz: 3.8,
        faceCue: "excited",
        handDrive: 1.0,
        handPattern: "alternate",
      },
    },
  ];

  return {
    id,
    mount,
    slot: options.slot ?? "stage.desk",
    handGuide,
    states,
    hitArea: { x: 0, y: 0.0, width: 1.72, height: 0.56 },
    parameters: { size: { min: 0.75, max: 1.25, default: 1 } },
    sample(context, parameters): (Shape & { slot?: string })[] {
      const s = clamp(parameters.size ?? 1, 0.75, 1.25);
      const inkToken = options.accent ?? "ink";
      const inp = context.input;
      const ps = context.propState;
      const privacy = inp?.privacy ?? 0;
      const active = Boolean(inp?.active && privacy <= 0.3);
      const audioLevel = context.audio?.level ?? 0;
      const playW =
        privacy <= 0.3 ? propStateWeight(ps, "melody", "arpeggio") : 0;
      const arpW = privacy <= 0.3 ? propStateWeight(ps, "arpeggio") : 0;
      const stateRecoil =
        ps?.active && playW > 0.05
          ? Math.abs(Math.sin(ps.phase * Math.PI * 2)) *
            lerp(0.25, 0.8, arpW) *
            playW
          : 0;
      const recoil = Math.max(active ? inp!.deskRecoil : 0, stateRecoil) * 0.015 * s;

      const topY = -0.24 * s + recoil;
      const botY = 0.23 * s + recoil;
      const topHW = 0.78 * s;
      const botHW = 0.84 * s;
      const skirtH = 0.044 * s;

      // Upper control deck (speaker grille + dark OLED screen + 3 encoders)
      const deckMidY = topY + 0.095 * s;
      const kbTop = topY + 0.185 * s;
      const kbBot = botY - 0.032 * s;
      const whiteCount = 8;
      const kbLeftTop = -0.71 * s;
      const kbRightTop = 0.71 * s;
      const kbLeftBot = -0.75 * s;
      const kbRightBot = 0.75 * s;

      const stateKeyPulse =
        ps?.active && playW > 0.05
          ? (0.42 + 0.58 * Math.abs(Math.sin(ps.phase * Math.PI * 2))) *
            lerp(0.6, 1.0, arpW) *
            playW
          : 0;
      const keyEnergy = Math.max(active ? inp!.keyHighlight : 0, stateKeyPulse);
      const typingEnergy = Math.max(
        active ? clamp(inp!.typingEnergy, 0, 1) : 0,
        playW * lerp(0.4, 0.95, arpW),
      );
      const waveAmp = clamp(
        0.18 + Math.max(keyEnergy, typingEnergy * 0.72) * 0.75 + audioLevel * 0.9,
        0.18,
        1,
      );
      const liveHitIdx =
        active && inp!.keyHighlight > 0.2 && inp!.lastKeyPos
          ? Math.min(
              whiteCount - 1,
              Math.max(
                0,
                Math.floor(((inp!.lastKeyPos.x + 1) * 0.5) * whiteCount),
              ),
            )
          : -1;
      const stateHitIdx =
        ps?.active && playW > 0.08
          ? Math.floor(ps.phase * 2) % whiteCount
          : -1;
      const hitKeyIdx = liveHitIdx >= 0 ? liveHitIdx : stateHitIdx;

      // Live animated miniature OLED sine waveform
      const oledCx = -0.15 * s;
      const oledW = 0.42 * s;
      const oledH = 0.11 * s;
      const wavePts: string[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const wx = oledCx - oledW * 0.38 + t * oledW * 0.76;
        const env = Math.sin(t * Math.PI);
        const wy =
          deckMidY +
          Math.sin(t * Math.PI * 3.5 + context.time * 9.5) *
            oledH *
            0.34 *
            waveAmp *
            env;
        wavePts.push(`${i === 0 ? "M" : "L"} ${r2(wx)} ${r2(wy)}`);
      }

      const shapes: (Shape & { slot?: string })[] = [
        // 2.5D front chassis skirt underneath synth
        {
          id: "sy-skirt",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedTrapPath(
              0,
              topY + skirtH,
              botY + skirtH,
              topHW,
              botHW,
              0.08 * s,
            ),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.034 * s),
            "stroke-linejoin": "round",
          },
        },
        {
          id: "sy-skirt-shade",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedTrapPath(
              0,
              botY - 0.02 * s,
              botY + skirtH,
              botHW - 0.01 * s,
              botHW,
              0.04 * s,
            ),
            fill: inkToken,
            opacity: 0.18,
          },
        },
        // Main top synth body
        {
          id: "sy-body",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedTrapPath(0, topY, botY, topHW, botHW, 0.08 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.036 * s),
            "stroke-linejoin": "round",
          },
        },
        // Subtle recessed upper control panel strip
        {
          id: "sy-deck-tint",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedTrapPath(
              0,
              topY + 0.03 * s,
              kbTop - 0.024 * s,
              topHW - 0.055 * s,
              topHW - 0.035 * s,
              0.035 * s,
            ),
            fill: inkToken,
            opacity: 0.06,
          },
        },
        // Left miniature speaker grille dot matrix (3 x 2)
        ...[0, 1, 2].flatMap((col) =>
          [-1, 1].map((row): Shape => ({
            id: `sy-spk-${col}-${row > 0 ? 1 : 0}`,
            kind: "ellipse",
            surface: "none",
            attrs: {
              cx: r2((-0.64 + col * 0.065) * s),
              cy: r2(deckMidY + row * 0.028 * s),
              rx: r2(0.014 * s),
              ry: r2(0.013 * s),
              fill: inkToken,
              opacity: 0.34,
            },
          })),
        ),
        // Dark OP-1 mini OLED screen + live white audio waveform
        {
          id: "sy-oled",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedRectPath(oledCx, deckMidY, oledW * 0.5, oledH * 0.5, 0.028 * s),
            fill: inkToken,
            opacity: 0.9,
          },
        },
        {
          id: "sy-oled-wave",
          kind: "path",
          surface: "none",
          attrs: {
            d: wavePts.join(" "),
            fill: "none",
            stroke: "paper",
            "stroke-width": r2(0.016 * s),
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            opacity: 0.92,
          },
        },
        // 3 tactile sculpted encoder knobs on upper-right deck
        ...[0, 1, 2].flatMap((idx): Shape[] => {
          const kx = (0.24 + idx * 0.175) * s;
          const a = -1.2 + Math.sin(context.time * 1.4 + idx * 1.9 + audioLevel * 2.5) * 0.7;
          return [
            {
              id: `sy-knob-${idx}-base`,
              kind: "ellipse",
              surface: "none",
              attrs: {
                cx: r2(kx),
                cy: r2(deckMidY + 0.012 * s),
                rx: r2(0.054 * s),
                ry: r2(0.044 * s),
                fill: inkToken,
                opacity: 0.22,
              },
            },
            {
              id: `sy-knob-${idx}`,
              kind: "ellipse",
              surface: "none",
              attrs: {
                cx: r2(kx),
                cy: r2(deckMidY),
                rx: r2(0.05 * s),
                ry: r2(0.041 * s),
                fill: "paper",
                stroke: inkToken,
                "stroke-width": r2(0.022 * s),
              },
            },
            {
              id: `sy-knob-${idx}-tick`,
              kind: "line",
              surface: "none",
              attrs: {
                x1: r2(kx),
                y1: r2(deckMidY),
                x2: r2(kx + Math.cos(a) * 0.032 * s),
                y2: r2(deckMidY + Math.sin(a) * 0.026 * s),
                stroke: inkToken,
                "stroke-width": r2(0.018 * s),
                "stroke-linecap": "round",
              },
            },
          ];
        }),
        // Crisp keybed upper recess frame
        {
          id: "sy-keybed-frame",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedTrapPath(
              0,
              kbTop,
              kbBot,
              kbRightTop,
              kbRightBot,
              0.032 * s,
            ),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.024 * s),
            "stroke-linejoin": "round",
          },
        },
        // Subtle 3D white-key front lip tint along bottom of keys
        {
          id: "sy-key-lip",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(kbLeftBot + 0.02 * s)} ${r2(kbBot - 0.032 * s)} L ${r2(kbRightBot - 0.02 * s)} ${r2(kbBot - 0.032 * s)} L ${r2(kbRightBot - 0.01 * s)} ${r2(kbBot - 0.005 * s)} L ${r2(kbLeftBot + 0.01 * s)} ${r2(kbBot - 0.005 * s)} Z`,
            fill: inkToken,
            opacity: 0.11,
          },
        },
      ];

      // Depressed white key tonal highlight
      if (hitKeyIdx >= 0) {
        const u0 = hitKeyIdx / whiteCount;
        const u1 = (hitKeyIdx + 1) / whiteCount;
        const xTL = lerp(kbLeftTop, kbRightTop, u0);
        const xTR = lerp(kbLeftTop, kbRightTop, u1);
        const xBL = lerp(kbLeftBot, kbRightBot, u0);
        const xBR = lerp(kbLeftBot, kbRightBot, u1);
        shapes.push({
          id: "sy-key-hit",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(xTL)} ${r2(kbTop)} L ${r2(xTR)} ${r2(kbTop)} L ${r2(xBR)} ${r2(kbBot)} L ${r2(xBL)} ${r2(kbBot)} Z`,
            fill: inkToken,
            opacity: r2(keyEnergy * 0.26),
          },
        });
      }

      // Clean white key dividers (fine interior weight!)
      for (let i = 1; i < whiteCount; i++) {
        const u = i / whiteCount;
        const xt = lerp(kbLeftTop, kbRightTop, u);
        const xb = lerp(kbLeftBot, kbRightBot, u);
        shapes.push({
          id: `sy-div-${i}`,
          kind: "line",
          surface: "none",
          attrs: {
            x1: r2(xt),
            y1: r2(kbTop + 0.006 * s),
            x2: r2(xb),
            y2: r2(kbBot - 0.006 * s),
            stroke: inkToken,
            "stroke-width": r2(0.016 * s),
            opacity: 0.34,
          },
        });
      }

      // Iconic 2 + 3 beveled black sharp keys (with delicate top highlight edge)
      const sharpSlots = [1, 2, 4, 5, 6];
      const sharpBot = lerp(kbTop, kbBot, 0.56);
      for (const slotIdx of sharpSlots) {
        const u = slotIdx / whiteCount;
        const xt = lerp(kbLeftTop, kbRightTop, u);
        const xb = lerp(kbLeftBot, kbRightBot, u);
        const cx = lerp(xt, xb, 0.3);
        const depressed = hitKeyIdx === slotIdx || hitKeyIdx === slotIdx - 1 ? keyEnergy * 0.012 * s : 0;
        shapes.push(
          {
            id: `sy-sharp-${slotIdx}`,
            kind: "path",
            surface: "none",
            attrs: {
              d: roundedTrapPath(
                cx,
                kbTop + depressed,
                sharpBot + depressed,
                0.044 * s,
                0.048 * s,
                0.016 * s,
              ),
              fill: inkToken,
            },
          },
          {
            id: `sy-sharp-${slotIdx}-glint`,
            kind: "line",
            surface: "none",
            attrs: {
              x1: r2(cx - 0.02 * s),
              y1: r2(kbTop + 0.022 * s + depressed),
              x2: r2(cx + 0.02 * s),
              y2: r2(kbTop + 0.022 * s + depressed),
              stroke: "paper",
              "stroke-width": r2(0.011 * s),
              "stroke-linecap": "round",
              opacity: 0.32,
            },
          },
        );
      }

      // Engraved solid curved musical notes (`♪` / `♫`) rising smoothly from struck keys
      const syLivePops = active ? inp!.floatingKeys : [];
      const syPops =
        syLivePops.length > 0
          ? syLivePops
          : privacy <= 0.3
            ? synthesizeExtraPops(ps, playW, 2, lerp(1.4, 3.6, arpW))
            : [];
      if (syPops.length) {
        for (const fk of syPops) {
          const u = clamp(fk.progress, 0, 1);
          const alpha =
            u < 0.1
              ? u / 0.1
              : u < 0.58
                ? 1
                : Math.pow(1 - (u - 0.58) / 0.42, 1.4);
          if (alpha <= 0.02) continue;
          const ease = 1 - Math.pow(1 - u, 3);
          const pop =
            u < 0.18
              ? 0.58 + (u / 0.18) * 0.48
              : 1.06 - ((u - 0.18) / 0.82) * 0.14;
          const sway = Math.sin(u * Math.PI * 2 + fk.id * 1.7) * 0.065 * s;
          const nx =
            lerp(kbLeftTop + 0.12 * s, kbRightTop - 0.12 * s, (fk.pos.x + 1) * 0.5) +
            sway;
          const ny = topY - 0.07 * s - ease * 0.54 * s;
          shapes.push(
            ...buildEngravedNoteShapes(
              `sy-note-${fk.id}`,
              fk.id % 2 === 0 ? "eighth" : "beamed",
              nx,
              ny,
              0.145 * s * pop,
              Math.sin(u * 4 + fk.id) * 0.12,
              inkToken,
              alpha,
            ),
          );
        }
      }

      return shapes;
    },
  };
}

/**
 * 3. Sculpted hardcover illustrated book (`prop-book`):
 * dark clothbound cover boards framing a visible stacked page-block edge,
 * softly arched open spread with center gutter shading, swallowtail ribbon bookmark,
 * miniature editorial vignette + typography, and a shadowed 3D turning page arc.
 */
export function definePropBook(options: DefineExtraPropOptions): Attachment {
  const { id } = options;
  const mount = options.mount ?? "character.prop";

  const handGuide: HandPoseGuide = {
    mount,
    restStrength: 0.86,
    leftRest: { rest: { x: -0.66, y: 0.07 }, tilt: 0.18 },
    rightRest: { rest: { x: 0.66, y: 0.07 }, tilt: -0.18 },
    leftKey: {
      rest: { x: -0.64, y: 0.06 },
      span: { x: 0.04, y: 0.05 },
      tilt: 0.2,
      pressOffset: { x: 0.02, y: 0.04 },
    },
    rightKey: {
      rest: { x: 0.56, y: -0.02 },
      span: { x: 0.14, y: 0.07 },
      tilt: -0.24,
      pressOffset: { x: -0.26, y: -0.1 },
    },
    rightPointer: {
      rest: { x: 0.48, y: 0.0 },
      span: { x: 0.22, y: 0.07 },
      tilt: -0.2,
      pressOffset: { x: -0.22, y: -0.08 },
    },
  };

  const states: PropStateSpec[] = [
    {
      id: "read",
      label: "Calm Reading",
      description: "Unhurried page-by-page reading",
      petReaction: {
        headPitch: 0.38,
        headSway: 0.08,
        bodyBounce: 0.06,
        rhythmHz: 0.65,
        faceCue: "focused",
        handDrive: 0.45,
        handPattern: "tap-right",
      },
    },
    {
      id: "skim",
      label: "Speed Skimming",
      description: "Rapid multi-page speed reading",
      petReaction: {
        headPitch: 0.46,
        headSway: 0.24,
        bodyBounce: 0.34,
        rhythmHz: 2.9,
        faceCue: "strain",
        handDrive: 0.96,
        handPattern: "tap-right",
      },
    },
  ];

  return {
    id,
    mount,
    slot: options.slot ?? "stage.under-hands",
    handGuide,
    states,
    hitArea: { x: 0, y: 0.0, width: 1.48, height: 0.56 },
    parameters: { size: { min: 0.75, max: 1.25, default: 1 } },
    sample(context, parameters): (Shape & { slot?: string })[] {
      const s = clamp(parameters.size ?? 1, 0.75, 1.25);
      const inkToken = options.accent ?? "ink";
      const inp = context.input;
      const ps = context.propState;
      const privacy = inp?.privacy ?? 0;
      const active = Boolean(inp?.active && privacy <= 0.3);
      const readW = privacy <= 0.3 ? propStateWeight(ps, "read") : 0;
      const skimW = privacy <= 0.3 ? propStateWeight(ps, "skim") : 0;
      const bookStateW = clamp(readW + skimW, 0, 1);
      const typingEnergy = active ? clamp(inp!.typingEnergy, 0, 1) : 0;
      const keyPops = active ? inp!.floatingKeys : [];
      const ptrBurst = active
        ? Math.max(inp!.pointerLeft, inp!.pointerRight, Math.abs(inp!.scrollPulse))
        : 0;
      const ptrActive = active && inp!.sincePointer < 0.52;
      const ptrFade = ptrActive
        ? 1 -
          clamp((inp!.sincePointer - 0.22) / 0.3, 0, 1) *
            clamp((inp!.sincePointer - 0.22) / 0.3, 0, 1) *
            (3 - 2 * clamp((inp!.sincePointer - 0.22) / 0.3, 0, 1))
        : 0;

      // Frenzy ramps smoothly from 0 (calm single turn) to 1 (frantic multi-page speed-reading!)
      const frenzy = clamp(
        Math.max(
          active
            ? Math.max(
                typingEnergy,
                Math.max(0, keyPops.length - 1) * 0.26,
                ptrBurst * 0.85,
                ptrFade * 0.35,
              )
            : 0,
          skimW * 0.94 + readW * 0.12,
        ),
        0,
        1,
      );
      const smoothFrenzy = frenzy * frenzy * (3 - 2 * frenzy);
      // Single-sheet turn accelerates from 0.54s (calm) down to 0.25s (frantic multi-page fan!)
      const flipDur = lerp(0.54, 0.25, smoothFrenzy);

      interface TurningSheet {
        key: string;
        fp: number;
        dir: 1 | -1;
        alphaMul: number;
      }
      const sheets: TurningSheet[] = [];

      // 1. Concurrent independent sheets from every recent keystroke (never reset earlier turns!)
      for (const fk of keyPops) {
        if (fk.age >= 0 && fk.age < flipDur) {
          sheets.push({
            key: `k${fk.id}`,
            fp: clamp(fk.age / flipDur, 0, 1),
            dir: 1,
            alphaMul: 1,
          });
        }
      }

      // 2. Continuous phase-locked rapid page-flipping on mouse movement / click / scroll
      // Use a constant base rate so phase never jumps backwards when clicks release
      if (ptrFade > 0.03 && sheets.length < 3) {
        const ptrRate = 2.3;
        const dir: 1 | -1 = inp!.scrollPulse < -0.08 ? -1 : 1;
        const count = ptrBurst > 0.14 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const phase = (((context.time * ptrRate + i * 0.5) % 1) + 1) % 1;
          sheets.push({
            key: `p${i}`,
            fp: phase,
            dir,
            alphaMul: ptrFade,
          });
        }
      }

      // 3. State-driven turning sheets (calm single page vs fanned multi-page speed-skimming!)
      if (ps?.active && bookStateW > 0.04 && sheets.length === 0) {
        const count = skimW > 0.35 ? 3 : 1;
        for (let i = 0; i < count; i++) {
          const fp = (((ps.phase + i / count) % 1) + 1) % 1;
          sheets.push({
            key: `s${i}`,
            fp,
            dir: 1,
            alphaMul: bookStateW,
          });
        }
      }

      const flipping = sheets.length > 0;
      const primaryFp = flipping ? sheets[sheets.length - 1]!.fp : 0;
      const fEase = primaryFp * primaryFp * (3 - 2 * primaryFp);
      // Cross-fade two constant-frequency harmonics (never vary frequency directly on context.time!)
      const flutterWave = lerp(
        Math.abs(Math.sin(context.time * 14)),
        Math.abs(Math.sin(context.time * 24)),
        smoothFrenzy,
      );
      const flutterY =
        frenzy > 0.15 ? -frenzy * 0.012 * s * flutterWave : 0;

      const topY = -0.2 * s + flutterY;
      const botY = 0.16 * s + flutterY;
      const spineTop = topY + 0.065 * s;
      const spineBot = botY + 0.055 * s;
      const topW = 0.62 * s;
      const botW = 0.68 * s;
      const stackH = 0.058 * s;

      // Dark clothbound hardcover board framing both outer edges and bottom
      const coverPath = [
        `M ${r2(-topW - 0.048 * s)} ${r2(topY + 0.022 * s)}`,
        `L ${r2(-botW - 0.054 * s)} ${r2(botY + stackH + 0.03 * s)}`,
        `Q ${r2(-botW * 0.52)} ${r2(botY + stackH + 0.015 * s)} 0 ${r2(spineBot + stackH + 0.036 * s)}`,
        `Q ${r2(botW * 0.52)} ${r2(botY + stackH + 0.015 * s)} ${r2(botW + 0.054 * s)} ${r2(botY + stackH + 0.03 * s)}`,
        `L ${r2(topW + 0.048 * s)} ${r2(topY + 0.022 * s)}`,
        `L ${r2(topW)} ${r2(topY + 0.02 * s)}`,
        `L 0 ${r2(spineTop + 0.02 * s)}`,
        `L ${r2(-topW)} ${r2(topY + 0.02 * s)} Z`,
      ].join(" ");

      // Visible stacked white page-block volume beneath the open top spread
      const pageBlockPath = [
        `M ${r2(-botW)} ${r2(botY)}`,
        `C ${r2(-0.44 * s)} ${r2(botY - 0.032 * s)} ${r2(-0.18 * s)} ${r2(botY - 0.018 * s)} 0 ${r2(spineBot)}`,
        `C ${r2(0.18 * s)} ${r2(botY - 0.018 * s)} ${r2(0.44 * s)} ${r2(botY - 0.032 * s)} ${r2(botW)} ${r2(botY)}`,
        `L ${r2(botW + 0.01 * s)} ${r2(botY + stackH)}`,
        `C ${r2(0.45 * s)} ${r2(botY + stackH - 0.026 * s)} ${r2(0.18 * s)} ${r2(botY + stackH - 0.012 * s)} 0 ${r2(spineBot + stackH)}`,
        `C ${r2(-0.18 * s)} ${r2(botY + stackH - 0.012 * s)} ${r2(-0.45 * s)} ${r2(botY + stackH - 0.026 * s)} ${r2(-botW - 0.01 * s)} ${r2(botY + stackH)} Z`,
      ].join(" ");

      // Smooth gently arched top open spread
      const pagesPath = [
        `M 0 ${r2(spineTop)}`,
        `C ${r2(-0.18 * s)} ${r2(topY - 0.052 * s)} ${r2(-0.44 * s)} ${r2(topY - 0.032 * s)} ${r2(-topW)} ${r2(topY + 0.012 * s)}`,
        `L ${r2(-botW)} ${r2(botY)}`,
        `C ${r2(-0.44 * s)} ${r2(botY - 0.035 * s)} ${r2(-0.18 * s)} ${r2(botY - 0.02 * s)} 0 ${r2(spineBot)}`,
        `C ${r2(0.18 * s)} ${r2(botY - 0.02 * s)} ${r2(0.44 * s)} ${r2(botY - 0.035 * s)} ${r2(botW)} ${r2(botY)}`,
        `L ${r2(topW)} ${r2(topY + 0.012 * s)}`,
        `C ${r2(0.44 * s)} ${r2(topY - 0.032 * s)} ${r2(0.18 * s)} ${r2(topY - 0.052 * s)} 0 ${r2(spineTop)} Z`,
      ].join(" ");

      // Cute dangling swallowtail bookmark ribbon swaying briskly in the page-flipping breeze
      const ribSway =
        (flipping
          ? lerp(
              Math.sin(context.time * 12 + fEase * Math.PI),
              Math.sin(context.time * 22 + fEase * Math.PI),
              smoothFrenzy,
            ) *
            (0.036 + frenzy * 0.038)
          : Math.sin(context.time * 1.8) * 0.012) * s;
      const ribTop = spineBot + stackH - 0.015 * s;
      const ribBot = ribTop + 0.145 * s;
      const ribPath = [
        `M ${r2(-0.028 * s)} ${r2(ribTop)}`,
        `L ${r2(0.04 * s)} ${r2(ribTop)}`,
        `L ${r2(0.046 * s + ribSway)} ${r2(ribBot)}`,
        `L ${r2(0.008 * s + ribSway * 0.8)} ${r2(ribBot - 0.038 * s)}`,
        `L ${r2(-0.03 * s + ribSway * 0.9)} ${r2(ribBot)} Z`,
      ].join(" ");

      const shapes: (Shape & { slot?: string })[] = [
        // Swallowtail ribbon bookmark peeking below spine
        {
          id: "bk-ribbon",
          kind: "path",
          surface: "none",
          attrs: {
            d: ribPath,
            fill: inkToken,
            stroke: "paper",
            "stroke-width": r2(0.016 * s),
            "stroke-linejoin": "round",
            opacity: 0.88,
          },
        },
        // Dark clothbound hardcover boards
        {
          id: "bk-cover",
          kind: "path",
          surface: "none",
          attrs: {
            d: coverPath,
            fill: inkToken,
            stroke: inkToken,
            "stroke-width": r2(0.022 * s),
            "stroke-linejoin": "round",
            opacity: 0.86,
          },
        },
        // Stacked page-block bottom thickness
        {
          id: "bk-page-block",
          kind: "path",
          surface: "none",
          attrs: {
            d: pageBlockPath,
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.026 * s),
            "stroke-linejoin": "round",
          },
        },
        // Subtle page-stack shade + horizontal sheet line
        {
          id: "bk-block-tint",
          kind: "path",
          surface: "none",
          attrs: {
            d: pageBlockPath,
            fill: inkToken,
            opacity: 0.09,
          },
        },
        {
          id: "bk-block-leaf",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(-botW * 0.94)} ${r2(botY + stackH * 0.52)} Q ${r2(-botW * 0.44)} ${r2(botY + stackH * 0.34)} 0 ${r2(spineBot + stackH * 0.52)} Q ${r2(botW * 0.44)} ${r2(botY + stackH * 0.34)} ${r2(botW * 0.94)} ${r2(botY + stackH * 0.52)}`,
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2(0.012 * s),
            opacity: 0.34,
          },
        },
        // Open top paper spread
        {
          id: "bk-pages",
          kind: "path",
          surface: "none",
          attrs: {
            d: pagesPath,
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.034 * s),
            "stroke-linejoin": "round",
          },
        },
        // Soft curved inner-gutter 3D shading on both sides of the spine
        {
          id: "bk-gutter-shade",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(-0.14 * s)} ${r2(topY + 0.01 * s)} Q 0 ${r2(spineTop + 0.015 * s)} ${r2(0.14 * s)} ${r2(topY + 0.01 * s)} L ${r2(0.14 * s)} ${r2(botY - 0.015 * s)} Q 0 ${r2(spineBot + 0.01 * s)} ${r2(-0.14 * s)} ${r2(botY - 0.015 * s)} Z`,
            fill: inkToken,
            opacity: 0.075,
          },
        },
        // Crisp center spine crease
        {
          id: "bk-spine",
          kind: "line",
          surface: "none",
          attrs: {
            x1: 0,
            y1: r2(spineTop + 0.008 * s),
            x2: 0,
            y2: r2(spineBot - 0.006 * s),
            stroke: inkToken,
            "stroke-width": r2(0.022 * s),
            "stroke-linecap": "round",
            opacity: 0.72,
          },
        },
        // Left page editorial illustration vignette box
        {
          id: "bk-illus-box",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedTrapPath(-0.32 * s, topY + 0.055 * s, topY + 0.2 * s, 0.175 * s, 0.185 * s, 0.024 * s),
            fill: inkToken,
            opacity: 0.09,
          },
        },
        {
          id: "bk-illus-art",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(-0.45 * s)} ${r2(topY + 0.175 * s)} Q ${r2(-0.36 * s)} ${r2(topY + 0.11 * s)} ${r2(-0.29 * s)} ${r2(topY + 0.155 * s)} Q ${r2(-0.24 * s)} ${r2(topY + 0.12 * s)} ${r2(-0.18 * s)} ${r2(topY + 0.175 * s)}`,
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2(0.015 * s),
            "stroke-linecap": "round",
            opacity: 0.34,
          },
        },
        // Left page short caption line under vignette
        {
          id: "bk-caption",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(-0.44 * s)} ${r2(botY - 0.075 * s)} Q ${r2(-0.32 * s)} ${r2(botY - 0.095 * s)} ${r2(-0.18 * s)} ${r2(botY - 0.068 * s)}`,
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2(0.015 * s),
            "stroke-linecap": "round",
            opacity: 0.24,
          },
        },
      ];

      // Right page refined editorial typography (short heading + 3 clean arched lines)
      for (let row = 0; row < 4; row++) {
        const t = (row + 0.85) / 4.7;
        const yIn = lerp(spineTop, spineBot, t);
        const yOut = lerp(topY + 0.025 * s, botY - 0.02 * s, t);
        const xIn = 0.115 * s;
        const xOut = (row === 0 ? 0.34 : row === 3 ? 0.39 : 0.51) * s;
        shapes.push({
          id: `bk-line-r-${row}`,
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(xIn)} ${r2(yIn)} Q ${r2((xIn + xOut) * 0.5)} ${r2(yOut - 0.024 * s)} ${r2(xOut)} ${r2(yOut)}`,
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2((row === 0 ? 0.022 : 0.015) * s),
            "stroke-linecap": "round",
            opacity: row === 0 ? 0.42 : 0.22,
          },
        });
      }

      // Smooth 3D curved turning pages (multi-sheet fan sorted back-to-front by elevation!)
      if (sheets.length > 0) {
        // Draw flatter sheets near left/right pages first, tallest vertical sheet standing near spine on top
        sheets.sort((a, b) => Math.abs(b.fp - 0.5) - Math.abs(a.fp - 0.5));
        for (const sh of sheets) {
          const ease = sh.fp * sh.fp * (3 - 2 * sh.fp);
          const dirPos = sh.dir > 0 ? ease : 1 - ease;
          const edgeX = lerp(topW * 0.96, -topW * 0.96, dirPos);
          const arcLift = Math.sin(ease * Math.PI) * (0.24 + frenzy * 0.065) * s;
          const pageTopY = topY + 0.01 * s - arcLift;
          const pageBotY = botY - arcLift * 0.7;
          const midX = edgeX * 0.5;
          const turnAlpha =
            Math.sin(clamp(sh.fp / 0.1, 0, 1) * Math.PI * 0.5) *
            Math.sin(clamp((1 - sh.fp) / 0.12, 0, 1) * Math.PI * 0.5) *
            sh.alphaMul;
          if (turnAlpha <= 0.02) continue;

          // Soft cast shadow projected smoothly onto the open spread underneath the turning sheet
          const shEdgeX = lerp(topW * 0.86, -topW * 0.86, dirPos);
          shapes.push({
            id: `bk-turn-shadow-${sh.key}`,
            kind: "path",
            surface: "none",
            attrs: {
              d: `M 0 ${r2(spineTop)} L ${r2(shEdgeX)} ${r2(topY + 0.03 * s)} L ${r2(shEdgeX * 1.04)} ${r2(botY)} L 0 ${r2(spineBot)} Z`,
              fill: inkToken,
              opacity: r2(turnAlpha * Math.sin(ease * Math.PI) * 0.095),
            },
          });

          const turningPath = [
            `M 0 ${r2(spineTop)}`,
            `Q ${r2(midX)} ${r2(pageTopY - 0.068 * s)} ${r2(edgeX)} ${r2(pageTopY)}`,
            `L ${r2(edgeX * 1.06)} ${r2(pageBotY)}`,
            `Q ${r2(midX)} ${r2(pageBotY - 0.044 * s)} 0 ${r2(spineBot)} Z`,
          ].join(" ");
          shapes.push({
            id: `bk-turn-page-${sh.key}`,
            kind: "path",
            surface: "none",
            attrs: {
              d: turningPath,
              fill: "paper",
              stroke: inkToken,
              "stroke-width": r2(0.028 * s),
              "stroke-linejoin": "round",
              opacity: r2(turnAlpha),
            },
          });
        }
      }

      return shapes;
    },
  };
}

/**
 * 4. Sculpted warm ceramic mug (`prop-mug`):
 * cozy plump curved pottery silhouette resting on a subtle round coaster,
 * contoured hollow ceramic ear handle, warm recessed coffee with latte heart glint,
 * subtle ceramic glaze highlight & belly band, and 3 silky S-curve steam wisps.
 */
export function definePropMug(options: DefineExtraPropOptions): Attachment {
  const { id } = options;
  const mount = options.mount ?? "character.prop";

  const handGuide: HandPoseGuide = {
    mount,
    restStrength: 0.92,
    coupledLift: true,
    leftRest: { rest: { x: -0.43, y: 0.04 }, tilt: 0.24 },
    rightRest: { rest: { x: 0.465, y: 0.05 }, tilt: -0.24 },
    leftKey: {
      rest: { x: -0.43, y: -0.14 },
      span: { x: 0.02, y: 0.03 },
      tilt: 0.28,
      pressOffset: { x: 0.01, y: -0.025 },
    },
    rightKey: {
      rest: { x: 0.465, y: -0.13 },
      span: { x: 0.02, y: 0.03 },
      tilt: -0.28,
      pressOffset: { x: -0.01, y: -0.025 },
    },
    rightPointer: {
      rest: { x: 0.465, y: -0.13 },
      span: { x: 0.03, y: 0.04 },
      tilt: -0.26,
      pressOffset: { x: -0.01, y: -0.025 },
    },
  };

  const states: PropStateSpec[] = [
    {
      id: "warm",
      label: "Warming Hands",
      description: "Cozy paws resting around the warm ceramic mug",
      handGuide: { coupledLift: false },
      petReaction: {
        headPitch: 0.18,
        headSway: 0.12,
        bodyBounce: 0.06,
        rhythmHz: 0.7,
        faceCue: "cozy",
        handDrive: 0.6,
        handPattern: "hold",
      },
    },
    {
      id: "sip",
      label: "Taking a Sip",
      description: "Gently lifting the mug for a warm sip",
      handGuide: { coupledLift: true },
      petReaction: {
        headPitch: 0.1,
        headSway: 0.14,
        bodyBounce: 0.08,
        rhythmHz: 0.9,
        faceCue: "cozy",
        handDrive: 0.85,
        handPattern: "hold",
      },
    },
  ];

  return {
    id,
    mount,
    slot: options.slot ?? "stage.under-hands",
    handGuide,
    states,
    hitArea: { x: 0.04, y: 0.0, width: 0.82, height: 0.62 },
    parameters: { size: { min: 0.75, max: 1.25, default: 1 } },
    sample(context, parameters): (Shape & { slot?: string })[] {
      const s = clamp(parameters.size ?? 1, 0.75, 1.25);
      const inkToken = options.accent ?? "ink";
      const inp = context.input;
      const ps = context.propState;
      const privacy = inp?.privacy ?? 0;
      const active = Boolean(inp?.active && privacy <= 0.3);
      const warmW = privacy <= 0.3 ? propStateWeight(ps, "warm") : 0;
      const sipW = privacy <= 0.3 ? propStateWeight(ps, "sip") : 0;
      // Smoothly lift & hold the mug together with both paws across rapid typing/clicks OR sip state!
      const sipHold = Math.max(active ? clamp(inp!.engageWeight, 0, 1) : 0, sipW);
      const sipBob = Math.sin(context.time * 4.8) * 0.014 * sipHold;
      const sipLift = (sipHold * 0.18 + sipBob) * s;
      const sipTilt = -0.075 * sipHold - sipBob * 0.5;

      const topY = -0.21 * s - sipLift;
      const botY = 0.21 * s - sipLift;
      const topHW = 0.295 * s;
      const botHW = 0.245 * s;
      const ct = Math.cos(sipTilt);
      const st = Math.sin(sipTilt);
      const midY = (topY + botY) * 0.5;
      const pt = (lx: number, ly: number): [number, number] => {
        const dy = ly - midY;
        return [r2(lx * ct - dy * st), r2(midY + lx * st + dy * ct)];
      };
      const pStr = (lx: number, ly: number) => {
        const [x, y] = pt(lx, ly);
        return `${x} ${y}`;
      };

      // Organic plump curved ceramic silhouette (gently swelled sides + rounded foot)
      const bodyPath = [
        `M ${pStr(-topHW, topY)}`,
        `C ${pStr(-topHW - 0.025 * s, midY - 0.02 * s)} ${pStr(-botHW - 0.04 * s, botY - 0.09 * s)} ${pStr(-botHW + 0.02 * s, botY - 0.02 * s)}`,
        `Q ${pStr(0, botY + 0.055 * s)} ${pStr(botHW - 0.02 * s, botY - 0.02 * s)}`,
        `C ${pStr(botHW + 0.04 * s, botY - 0.09 * s)} ${pStr(topHW + 0.025 * s, midY - 0.02 * s)} ${pStr(topHW, topY)} Z`,
      ].join(" ");

      // Soft right-side 3D ceramic shading crescent
      const shadePath = [
        `M ${pStr(topHW * 0.36, topY + 0.04 * s)}`,
        `C ${pStr(topHW * 0.58, midY)} ${pStr(botHW * 0.45, botY - 0.04 * s)} ${pStr(botHW * 0.06, botY + 0.02 * s)}`,
        `Q ${pStr(botHW * 0.72, botY + 0.015 * s)} ${pStr(botHW - 0.02 * s, botY - 0.025 * s)}`,
        `C ${pStr(botHW + 0.03 * s, botY - 0.09 * s)} ${pStr(topHW + 0.018 * s, midY - 0.02 * s)} ${pStr(topHW - 0.01 * s, topY + 0.02 * s)} Z`,
      ].join(" ");

      // Contoured hollow ceramic ear handle (real outer loop + inner cutout, NOT a bare thick stroke)
      const earOuter = [
        `M ${pStr(topHW - 0.02 * s, topY + 0.055 * s)}`,
        `C ${pStr(topHW + 0.22 * s, topY + 0.035 * s)} ${pStr(topHW + 0.21 * s, botY - 0.04 * s)} ${pStr(botHW + 0.005 * s, botY - 0.065 * s)}`,
        `L ${pStr(botHW - 0.02 * s, botY - 0.13 * s)}`,
        `C ${pStr(topHW + 0.115 * s, botY - 0.115 * s)} ${pStr(topHW + 0.125 * s, topY + 0.105 * s)} ${pStr(topHW - 0.015 * s, topY + 0.125 * s)} Z`,
      ].join(" ");

      // Delicate vertical porcelain glaze sheen on upper-left cheek
      const glossPath = `M ${pStr(-topHW * 0.64, topY + 0.11 * s)} Q ${pStr(-topHW * 0.68, midY + 0.03 * s)} ${pStr(-botHW * 0.58, botY - 0.075 * s)}`;

      const [rimX, rimY] = pt(0, topY);
      const [embX, embY] = pt(0, midY + 0.035 * s);
      const shapes: (Shape & { slot?: string })[] = [
        // Subtle grounded wooden coaster disc resting on desk underneath mug
        {
          id: "mg-coaster",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: 0,
            cy: r2(0.24 * s),
            rx: r2(0.32 * s),
            ry: r2(0.052 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.028 * s),
            opacity: r2(1 - clamp(sipLift / (0.14 * s), 0, 0.35)),
          },
        },
        {
          id: "mg-coaster-tint",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: 0,
            cy: r2(0.238 * s),
            rx: r2(0.26 * s),
            ry: r2(0.034 * s),
            fill: inkToken,
            opacity: r2(0.11 * (1 - clamp(sipLift / (0.14 * s), 0, 0.4))),
          },
        },
        // Contoured ceramic ear handle
        {
          id: "mg-handle",
          kind: "path",
          surface: "none",
          attrs: {
            d: earOuter,
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.032 * s),
            "stroke-linejoin": "round",
          },
        },
        // Plump ceramic mug body
        {
          id: "mg-body",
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
        // Subtle ceramic volume shading on right belly
        {
          id: "mg-shade",
          kind: "path",
          surface: "none",
          attrs: {
            d: shadePath,
            fill: inkToken,
            opacity: 0.095,
          },
        },
        // Delicate embossed minimalist pottery emblem on center belly
        {
          id: "mg-emblem",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: embX,
            cy: embY,
            rx: r2(0.056 * s),
            ry: r2(0.046 * s),
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2(0.018 * s),
            opacity: 0.19,
          },
        },
        // Subtle porcelain glaze vertical highlight stroke
        {
          id: "mg-gloss",
          kind: "path",
          surface: "none",
          attrs: {
            d: glossPath,
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2(0.016 * s),
            "stroke-linecap": "round",
            opacity: 0.14,
          },
        },
        // Rolled ceramic rim opening
        {
          id: "mg-rim",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: rimX,
            cy: rimY,
            rx: r2(topHW),
            ry: r2(0.068 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.034 * s),
          },
        },
        // Rich dark recessed coffee pool inside rim
        {
          id: "mg-coffee",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: rimX,
            cy: r2(rimY + 0.011 * s),
            rx: r2(topHW - 0.048 * s),
            ry: r2(0.038 * s),
            fill: inkToken,
            opacity: 0.72,
          },
        },
        // Tiny warm steamed-milk crema shimmer arc on the coffee
        {
          id: "mg-crema",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(rimX - 0.09 * s)} ${r2(rimY + 0.008 * s)} Q ${r2(rimX)} ${r2(rimY - 0.008 * s)} ${r2(rimX + 0.08 * s)} ${r2(rimY + 0.012 * s)}`,
            fill: "none",
            stroke: "paper",
            "stroke-width": r2(0.015 * s),
            "stroke-linecap": "round",
            opacity: 0.78,
          },
        },
      ];

      // 3 silky staggered S-curve steam wisps rising softly from the coffee
      const steamBoost =
        1 +
        sipHold * 0.38 +
        warmW * 0.3 +
        (active ? clamp(inp!.typingEnergy, 0, 1) * 0.2 : 0);
      for (let i = 0; i < 3; i++) {
        const cycle = (((context.time * 0.48 + i * 0.333) % 1) + 1) % 1;
        const fade =
          Math.sin(clamp(cycle / 0.24, 0, 1) * Math.PI * 0.5) *
          Math.pow(1 - cycle, 1.45);
        const alpha = clamp(fade * 0.62 * steamBoost, 0, 0.84);
        if (alpha <= 0.03) continue;
        const sx0 = (i - 1) * 0.095 * s;
        const baseY = topY - 0.07 * s - cycle * 0.22 * s;
        const h = (0.145 + (i === 1 ? 0.035 : 0)) * s;
        const sway = Math.sin(context.time * 2.4 + i * 2.1) * 0.036 * s;
        const steamD = `M ${r2(sx0)} ${r2(baseY)} C ${r2(sx0 + sway)} ${r2(baseY - h * 0.38)} ${r2(sx0 - sway)} ${r2(baseY - h * 0.72)} ${r2(sx0 + sway * 0.45)} ${r2(baseY - h)}`;
        shapes.push(
          {
            id: `mg-steam-${i}-halo`,
            kind: "path",
            slot: "stage.over-hands",
            surface: "none",
            attrs: {
              d: steamD,
              fill: "none",
              stroke: "paper",
              "stroke-width": r2(0.04 * s),
              "stroke-linecap": "round",
              opacity: r2(alpha * 0.75),
            },
          },
          {
            id: `mg-steam-${i}`,
            kind: "path",
            slot: "stage.over-hands",
            surface: "none",
            attrs: {
              d: steamD,
              fill: "none",
              stroke: inkToken,
              "stroke-width": r2(0.016 * s),
              "stroke-linecap": "round",
              opacity: r2(alpha),
            },
          },
        );
      }

      return shapes;
    },
  };
}

/**
 * 5. Sculpted studio desk condenser microphone (`prop-mic` — Dieter Rams aesthetic):
 * weighted beveled 2.5D desk base puck, turned stem with collar, sculpted U-yoke
 * with twin knurled side thumbscrews, two-tone capsule (tinted mesh dome with curved
 * grille louvers + clean matte lower body with gain dial & live LED), and symmetric sound arcs.
 */
export function definePropMic(options: DefineExtraPropOptions): Attachment {
  const { id } = options;
  const mount = options.mount ?? "character.prop";

  const handGuide: HandPoseGuide = {
    mount,
    restStrength: 0.8,
    leftRest: { rest: { x: -0.5, y: 0.06 }, tilt: 0.16 },
    rightRest: { rest: { x: 0.5, y: 0.06 }, tilt: -0.16 },
    leftKey: {
      rest: { x: -0.48, y: 0.04 },
      span: { x: 0.05, y: 0.06 },
      tilt: 0.2,
      pressOffset: { x: 0.04, y: -0.06 },
    },
    rightKey: {
      rest: { x: 0.48, y: -0.02 },
      span: { x: 0.08, y: 0.08 },
      tilt: -0.24,
      pressOffset: { x: -0.04, y: -0.12 },
    },
    rightPointer: {
      rest: { x: 0.48, y: 0.0 },
      span: { x: 0.1, y: 0.08 },
      tilt: -0.2,
      pressOffset: { x: -0.04, y: -0.08 },
    },
  };

  const states: PropStateSpec[] = [
    {
      id: "standby",
      label: "On Standby",
      description: "Quiet attentive studio monitoring",
      petReaction: {
        headPitch: 0.12,
        headSway: 0.08,
        bodyBounce: 0.06,
        rhythmHz: 0.8,
        faceCue: "focused",
        handDrive: 0.4,
        handPattern: "hold",
      },
    },
    {
      id: "talking",
      label: "Live Broadcast",
      description: "Animated speaking into the studio microphone",
      petReaction: {
        headPitch: 0.08,
        headSway: 0.34,
        bodyBounce: 0.32,
        rhythmHz: 2.4,
        faceCue: "excited",
        handDrive: 0.75,
        handPattern: "hold",
      },
    },
  ];

  return {
    id,
    mount,
    slot: options.slot ?? "stage.under-hands",
    handGuide,
    states,
    hitArea: { x: 0, y: -0.08, width: 0.68, height: 0.76 },
    parameters: { size: { min: 0.75, max: 1.25, default: 1 } },
    sample(context, parameters): (Shape & { slot?: string })[] {
      const s = clamp(parameters.size ?? 1, 0.75, 1.25);
      const inkToken = options.accent ?? "ink";
      const inp = context.input;
      const ps = context.propState;
      const privacy = inp?.privacy ?? 0;
      const activeInput = Boolean(inp?.active && privacy <= 0.3);
      const standbyW = privacy <= 0.3 ? propStateWeight(ps, "standby") : 0;
      const talkingW = privacy <= 0.3 ? propStateWeight(ps, "talking") : 0;
      const audioLevel = privacy <= 0.3 ? (context.audio?.level ?? 0) : 0;
      const audioPulse = privacy <= 0.3 ? (context.audio?.pulse ?? 0) : 0;
      const keyPops = activeInput ? inp!.floatingKeys : [];
      const typingEnergy = activeInput ? clamp(inp!.typingEnergy, 0, 1) : 0;
      const keyHighlight = activeInput ? clamp(inp!.keyHighlight, 0, 1) : 0;
      const ptrBurst = activeInput
        ? Math.max(inp!.pointerLeft, inp!.pointerRight, Math.abs(inp!.scrollPulse))
        : 0;
      const ptrFade =
        activeInput && inp!.sincePointer < 0.52
          ? 1 - smoothstep(0.22, 0.52, inp!.sincePointer)
          : 0;
      const stateTalkPulse =
        ps?.active && talkingW > 0.05
          ? (0.55 + 0.45 * Math.sin(ps.phase * Math.PI * 2)) * talkingW
          : 0;
      const inputEnergy = clamp(
        Math.max(
          activeInput
            ? Math.max(typingEnergy, keyHighlight * 0.85, ptrBurst, ptrFade * 0.45)
            : 0,
          stateTalkPulse * 0.85,
          standbyW * (0.18 + 0.14 * Math.sin((ps?.phase ?? 0) * Math.PI * 2)),
        ),
        0,
        1,
      );
      const frenzy = activeInput
        ? clamp(
            Math.max(
              typingEnergy,
              Math.max(0, keyPops.length - 1) * 0.26,
              ptrBurst * 0.85,
              ptrFade * 0.35,
            ),
            0,
            1,
          )
        : 0;
      const smoothFrenzy = frenzy * frenzy * (3 - 2 * frenzy);

      const capY = -0.18 * s;
      const capRx = 0.15 * s;
      const capRy = 0.23 * s;
      const voiceEnergy = Math.max(audioLevel, audioPulse * 0.9);
      const capPulse = 1 + Math.max(voiceEnergy, inputEnergy * 0.55) * 0.045;
      const rx = capRx * capPulse;
      const ry = capRy * capPulse;
      const seamY = capY + 0.025 * s;

      // Upper mesh dome fill path (semicircular top cap down to center seam ring)
      const meshDomePath = [
        `M ${r2(-rx + 0.012 * s)} ${r2(seamY)}`,
        `L ${r2(-rx + 0.012 * s)} ${r2(capY - ry + rx)}`,
        `A ${r2(rx - 0.012 * s)} ${r2(rx - 0.012 * s)} 0 0 1 ${r2(rx - 0.012 * s)} ${r2(capY - ry + rx)}`,
        `L ${r2(rx - 0.012 * s)} ${r2(seamY)} Z`,
      ].join(" ");

      const baseY = 0.215 * s;
      const baseRx = 0.27 * s;
      const baseRy = 0.056 * s;
      const baseSkirtPath = [
        `M ${r2(-baseRx)} ${r2(baseY)}`,
        `L ${r2(-baseRx)} ${r2(baseY + 0.036 * s)}`,
        `A ${r2(baseRx)} ${r2(baseRy)} 0 0 0 ${r2(baseRx)} ${r2(baseY + 0.036 * s)}`,
        `L ${r2(baseRx)} ${r2(baseY)} Z`,
      ].join(" ");

      const ledGlow =
        privacy > 0.3
          ? 0.14
          : Math.min(1, 0.36 + Math.max(voiceEnergy * 0.64, inputEnergy * 0.58));

      const shapes: (Shape & { slot?: string })[] = [
        // Weighted 2.5D beveled desk base skirt + top plate
        {
          id: "mc-base-skirt",
          kind: "path",
          surface: "none",
          attrs: {
            d: baseSkirtPath,
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.032 * s),
            "stroke-linejoin": "round",
          },
        },
        {
          id: "mc-base-skirt-tint",
          kind: "path",
          surface: "none",
          attrs: {
            d: baseSkirtPath,
            fill: inkToken,
            opacity: 0.2,
          },
        },
        {
          id: "mc-base",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: 0,
            cy: r2(baseY),
            rx: r2(baseRx),
            ry: r2(baseRy),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.032 * s),
          },
        },
        // Turned center stand post with collar ring
        {
          id: "mc-stem",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedRectPath(0, 0.145 * s, 0.03 * s, 0.068 * s, 0.015 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.028 * s),
          },
        },
        // Sculpted U-shaped suspension yoke
        {
          id: "mc-yoke-bg",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(-0.225 * s)} ${r2(seamY + 0.01 * s)} L ${r2(-0.225 * s)} ${r2(0.015 * s)} C ${r2(-0.225 * s)} ${r2(0.145 * s)} ${r2(0.225 * s)} ${r2(0.145 * s)} ${r2(0.225 * s)} ${r2(0.015 * s)} L ${r2(0.225 * s)} ${r2(seamY + 0.01 * s)}`,
            fill: "none",
            stroke: "paper",
            "stroke-width": r2(0.068 * s),
            "stroke-linecap": "round",
          },
        },
        {
          id: "mc-yoke",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(-0.225 * s)} ${r2(seamY + 0.01 * s)} L ${r2(-0.225 * s)} ${r2(0.015 * s)} C ${r2(-0.225 * s)} ${r2(0.145 * s)} ${r2(0.225 * s)} ${r2(0.145 * s)} ${r2(0.225 * s)} ${r2(0.015 * s)} L ${r2(0.225 * s)} ${r2(seamY + 0.01 * s)}`,
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2(0.032 * s),
            "stroke-linecap": "round",
          },
        },
        // Twin side knurled pivot thumbscrews
        ...([-1, 1] as const).map((side): Shape => ({
          id: `mc-screw-${side > 0 ? "r" : "l"}`,
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(side * 0.228 * s),
            cy: r2(seamY + 0.01 * s),
            rx: r2(0.036 * s),
            ry: r2(0.034 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.024 * s),
          },
        })),
        // Two-tone condenser capsule body
        {
          id: "mc-capsule",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedRectPath(0, capY, rx, ry, rx),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.036 * s),
          },
        },
        // Tinted upper metallic mesh dome
        {
          id: "mc-mesh-tint",
          kind: "path",
          surface: "none",
          attrs: {
            d: meshDomePath,
            fill: inkToken,
            opacity: 0.14,
          },
        },
        // Subtle cylindrical right-side shading on lower body
        {
          id: "mc-body-shade",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(rx * 0.34)} ${r2(seamY)} L ${r2(rx - 0.014 * s)} ${r2(seamY)} L ${r2(rx - 0.014 * s)} ${r2(capY + ry - rx)} A ${r2(rx - 0.014 * s)} ${r2(rx - 0.014 * s)} 0 0 1 ${r2(rx * 0.34)} ${r2(capY + ry - 0.022 * s)} Z`,
            fill: inkToken,
            opacity: 0.09,
          },
        },
        // Crisp center metal seam ring between mesh dome and lower chassis
        {
          id: "mc-seam",
          kind: "line",
          surface: "none",
          attrs: {
            x1: r2(-rx + 0.01 * s),
            y1: r2(seamY),
            x2: r2(rx - 0.01 * s),
            y2: r2(seamY),
            stroke: inkToken,
            "stroke-width": r2(0.024 * s),
          },
        },
        // 4 curved dome-conforming acoustic grille louvers (progressively narrower near crown!)
        ...[
          { y: -0.345, hw: 0.068 },
          { y: -0.295, hw: 0.098 },
          { y: -0.245, hw: 0.106 },
          { y: -0.195, hw: 0.104 },
        ].map((g, idx): Shape => ({
          id: `mc-grille-${idx}`,
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(-g.hw * s)} ${r2(g.y * s)} Q 0 ${r2((g.y - 0.016) * s)} ${r2(g.hw * s)} ${r2(g.y * s)}`,
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2(0.016 * s),
            "stroke-linecap": "round",
            opacity: 0.48,
          },
        })),
        // Subtle vertical specular highlight on left mesh edge
        {
          id: "mc-highlight",
          kind: "line",
          surface: "none",
          attrs: {
            x1: r2(-rx * 0.56),
            y1: r2(capY - ry * 0.45),
            x2: r2(-rx * 0.56),
            y2: r2(seamY - 0.03 * s),
            stroke: "paper",
            "stroke-width": r2(0.016 * s),
            "stroke-linecap": "round",
            opacity: 0.72,
          },
        },
        // Recessed miniature gain dial + live On-Air LED dot on lower body
        {
          id: "mc-gain-ring",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: 0,
            cy: r2(seamY + 0.088 * s),
            rx: r2(0.042 * s),
            ry: r2(0.04 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.016 * s),
            opacity: 0.42,
          },
        },
        {
          id: "mc-led",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: 0,
            cy: r2(seamY + 0.088 * s),
            rx: r2(0.02 * s),
            ry: r2(0.02 * s),
            fill: inkToken,
            opacity: r2(ledGlow),
          },
        },
      ];

      if (privacy > 0.3) {
        // Crisp haloed diagonal mute slash when privacy shield is on
        shapes.push(
          {
            id: "mc-mute-halo",
            kind: "line",
            slot: "stage.over-hands",
            surface: "none",
            attrs: {
              x1: r2(-0.23 * s),
              y1: r2(-0.37 * s),
              x2: r2(0.23 * s),
              y2: r2(0.04 * s),
              stroke: "paper",
              "stroke-width": r2(0.068 * s),
              "stroke-linecap": "round",
              opacity: 0.9,
            },
          },
          {
            id: "mc-mute-slash",
            kind: "line",
            slot: "stage.over-hands",
            surface: "none",
            attrs: {
              x1: r2(-0.23 * s),
              y1: r2(-0.37 * s),
              x2: r2(0.23 * s),
              y2: r2(0.04 * s),
              stroke: inkToken,
              "stroke-width": r2(0.032 * s),
              "stroke-linecap": "round",
              opacity: 0.88,
            },
          },
        );
      } else {
        // Symmetric outward-expanding curved sound wave arcs (live audio OR concurrent key/pointer waves!)
        const wavePhases: { id: string; p: number; strength: number }[] = [];
        if (voiceEnergy > 0.08) {
          for (let wi = 0; wi < 2; wi++) {
            const p = (((context.time * 1.45 + wi * 0.5) % 1) + 1) % 1;
            wavePhases.push({
              id: `v${wi}`,
              p,
              strength: clamp(voiceEnergy * 1.15, 0.35, 1),
            });
          }
        } else if (activeInput) {
          const waveDur = lerp(0.56, 0.3, smoothFrenzy);
          const recentKeys = keyPops.slice(-4);
          for (const fk of recentKeys) {
            if (fk.age > 0 && fk.age < waveDur) {
              wavePhases.push({
                id: `k${fk.id}`,
                p: fk.age / waveDur,
                strength: 0.95,
              });
            }
            if (recentKeys.length <= 2) {
              const echoAge = fk.age - 0.13;
              if (echoAge > 0 && echoAge < 0.56) {
                wavePhases.push({
                  id: `k${fk.id}e`,
                  p: echoAge / 0.56,
                  strength: 0.72,
                });
              }
            }
          }
          // Continuous phase-locked waves during mouse motion/clicks (constant base rate, zero freeze)
          if (ptrFade > 0.03 && wavePhases.length < 2) {
            const count = ptrBurst > 0.14 ? 2 : 1;
            for (let wi = 0; wi < count; wi++) {
              const p = (((context.time * 2.0 + wi * 0.5) % 1) + 1) % 1;
              wavePhases.push({
                id: `p${wi}`,
                p,
                strength: ptrFade * (ptrBurst > 0.14 ? 0.95 : 0.78),
              });
            }
          }
        }
        // State-driven broadcast waves when in "talking" state
        if (ps?.active && talkingW > 0.05 && wavePhases.length === 0) {
          for (let wi = 0; wi < 2; wi++) {
            const p = (((ps.phase * 0.75 + wi * 0.5) % 1) + 1) % 1;
            wavePhases.push({
              id: `s${wi}`,
              p,
              strength: clamp(talkingW * 0.95, 0.25, 1),
            });
          }
        }

        for (const w of wavePhases) {
          const attack = Math.sin(clamp(w.p / 0.16, 0, 1) * Math.PI * 0.5);
          const decay = Math.pow(1 - w.p, 1.75);
          const alpha = attack * decay * 0.74 * w.strength;
          if (alpha <= 0.02) continue;
          const ease = 1 - Math.pow(1 - w.p, 3);
          const rArc = (0.22 + ease * 0.23) * s;
          const halfAng = 0.4 + ease * 0.18;
          const sw = 0.024 * (1 - w.p * 0.62) * s;

          for (const side of [-1, 1] as const) {
            const baseAng = side > 0 ? 0 : Math.PI;
            const a0 = baseAng - halfAng;
            const a1 = baseAng + halfAng;
            const x0 = r2(Math.cos(a0) * rArc);
            const y0 = r2(capY - 0.05 * s + Math.sin(a0) * rArc);
            const x1 = r2(Math.cos(a1) * rArc);
            const y1 = r2(capY - 0.05 * s + Math.sin(a1) * rArc);
            const arcD = `M ${x0} ${y0} A ${r2(rArc)} ${r2(rArc)} 0 0 1 ${x1} ${y1}`;
            shapes.push(
              {
                id: `mc-wave-${w.id}-${side > 0 ? "r" : "l"}-halo`,
                kind: "path",
                slot: "stage.over-hands",
                surface: "none",
                attrs: {
                  d: arcD,
                  fill: "none",
                  stroke: "paper",
                  "stroke-width": r2(sw * 2.2),
                  "stroke-linecap": "round",
                  opacity: r2(alpha * 0.8),
                },
              },
              {
                id: `mc-wave-${w.id}-${side > 0 ? "r" : "l"}`,
                kind: "path",
                slot: "stage.over-hands",
                surface: "none",
                attrs: {
                  d: arcD,
                  fill: "none",
                  stroke: inkToken,
                  "stroke-width": r2(sw),
                  "stroke-linecap": "round",
                  opacity: r2(alpha),
                },
              },
            );
          }
        }
      }

      return shapes;
    },
  };
}

/**
 * 6. Sculpted Zen wooden fish (`prop-muyu` / 电子木鱼):
 * plump quilted brocade cushion, authentic carved mokugyo with subtle dorsal scroll crest,
 * deep sculpted acoustic mouth cavity & lacquer highlight, turned wooden mallet with felt
 * striker hovering cleanly above the crown, Zen contact ripple, and sculpted `+1` merit pill.
 */
export function definePropMuyu(options: DefineExtraPropOptions): Attachment {
  const { id } = options;
  const mount = options.mount ?? "character.prop";

  const handGuide: HandPoseGuide = {
    mount,
    restStrength: 0.86,
    leftRest: { rest: { x: -0.58, y: 0.06 }, tilt: 0.16 },
    rightRest: { rest: { x: 0.56, y: -0.14 }, tilt: -0.26 },
    leftKey: {
      rest: { x: -0.56, y: 0.05 },
      span: { x: 0.03, y: 0.04 },
      tilt: 0.18,
      pressOffset: { x: 0, y: 0.04 },
    },
    rightKey: {
      rest: { x: 0.54, y: -0.16 },
      span: { x: 0.04, y: 0.04 },
      tilt: -0.32,
      pressOffset: { x: -0.07, y: 0.16 },
    },
    rightPointer: {
      rest: { x: 0.54, y: -0.15 },
      span: { x: 0.05, y: 0.05 },
      tilt: -0.3,
      pressOffset: { x: -0.06, y: 0.15 },
    },
  };

  const states: PropStateSpec[] = [
    {
      id: "calm",
      label: "Mindful Knock",
      description: "Peaceful rhythmic wooden fish knocks",
      petReaction: {
        headPitch: 0.18,
        headSway: 0.2,
        bodyBounce: 0.18,
        rhythmHz: 1.2,
        faceCue: "cozy",
        handDrive: 0.65,
        handPattern: "tap-right",
      },
    },
    {
      id: "frenzy",
      label: "Merit Frenzy",
      description: "Blazing high-speed merit knocking",
      petReaction: {
        headPitch: 0.32,
        headSway: 0.36,
        bodyBounce: 0.56,
        rhythmHz: 4.4,
        faceCue: "strain",
        handDrive: 1.0,
        handPattern: "tap-right",
      },
    },
  ];

  return {
    id,
    mount,
    slot: options.slot ?? "stage.under-hands",
    handGuide,
    states,
    hitArea: { x: -0.02, y: -0.04, width: 1.06, height: 0.64 },
    parameters: { size: { min: 0.75, max: 1.25, default: 1 } },
    sample(context, parameters): (Shape & { slot?: string })[] {
      const s = clamp(parameters.size ?? 1, 0.75, 1.25);
      const inkToken = options.accent ?? "ink";
      const inp = context.input;
      const ps = context.propState;
      const privacy = inp?.privacy ?? 0;
      const active = Boolean(inp?.active && privacy <= 0.3);
      const calmW = privacy <= 0.3 ? propStateWeight(ps, "calm") : 0;
      const frenzyStateW = privacy <= 0.3 ? propStateWeight(ps, "frenzy") : 0;
      const knockStateW = clamp(calmW + frenzyStateW, 0, 1);
      const keyPops = active ? inp!.floatingKeys : [];
      const typingEnergy = active ? clamp(inp!.typingEnergy, 0, 1) : 0;
      const ptrBurst = active
        ? Math.max(inp!.pointerLeft, inp!.pointerRight, Math.abs(inp!.scrollPulse))
        : 0;
      const ptrFade =
        active && inp!.sincePointer < 0.52
          ? 1 - smoothstep(0.22, 0.52, inp!.sincePointer)
          : 0;
      const frenzy = clamp(
        Math.max(
          active
            ? Math.max(
                typingEnergy,
                Math.max(0, keyPops.length - 1) * 0.25,
                ptrBurst * 0.85,
                ptrFade * 0.35,
              )
            : 0,
          frenzyStateW * 0.95 + calmW * 0.14,
        ),
        0,
        1,
      );
      const smoothFrenzy = frenzy * frenzy * (3 - 2 * frenzy);

      // Continuous phase-locked pointer knock cycle (3.4 Hz on move, double-time 6.8 Hz on click — zero freeze!)
      const ptrP0 = (((context.time * 3.4) % 1) + 1) % 1;
      const ptrP1 = (ptrP0 + 0.5) % 1;
      const stateP = ps?.active ? (((ps.phase % 1) + 1) % 1) : 0;

      // Linear superposition of damped elastic squash-and-stretch across recent knocks (never resets to 0!)
      let bounce = 0;
      for (const fk of keyPops.slice(-3)) {
        if (fk.age >= 0 && fk.age < 0.55) {
          bounce += Math.exp(-fk.age * 11.5) * Math.sin(fk.age * 28);
        }
      }
      if (ptrFade > 0.03 && keyPops.length === 0) {
        const a0 = ptrP0 / 3.4;
        bounce += Math.exp(-a0 * 12) * Math.sin(a0 * 28) * ptrFade;
        if (ptrBurst > 0.14) {
          const a1 = ptrP1 / 3.4;
          bounce +=
            Math.exp(-a1 * 12) *
            Math.sin(a1 * 28) *
            ptrFade *
            clamp(ptrBurst * 1.5, 0, 1);
        }
      } else if (ps?.active && knockStateW > 0.04 && keyPops.length === 0) {
        const aState = stateP / lerp(1.4, 4.0, frenzyStateW);
        bounce +=
          Math.exp(-aState * 11) *
          Math.sin(aState * 28) *
          knockStateW *
          lerp(0.75, 1.15, frenzyStateW);
      }
      bounce = clamp(bounce, -0.95, 1.25);
      const squashX = 1 + bounce * 0.1;
      const squashY = 1 - bounce * 0.12;
      const baseY = 0.145 * s;
      const cxFish = -0.08 * s;
      const fx = (lx: number) => r2(cxFish + lx * squashX * s);
      const fy = (ly: number) => r2(baseY + (ly - 0.145) * squashY * s);

      // Authentic sculpted mokugyo gourd/fish profile (plump domed left + tapered carved right tail scroll)
      const fishPath = [
        `M ${fx(-0.36)} ${fy(0.02)}`,
        `C ${fx(-0.36)} ${fy(-0.22)} ${fx(-0.16)} ${fy(-0.29)} ${fx(0.03)} ${fy(-0.275)}`,
        `C ${fx(0.22)} ${fy(-0.26)} ${fx(0.36)} ${fy(-0.15)} ${fx(0.39)} ${fy(-0.02)}`,
        `C ${fx(0.40)} ${fy(0.08)} ${fx(0.32)} ${fy(0.155)} ${fx(0.16)} ${fy(0.165)}`,
        `C ${fx(-0.04)} ${fy(0.175)} ${fx(-0.24)} ${fy(0.165)} ${fx(-0.32)} ${fy(0.12)}`,
        `C ${fx(-0.355)} ${fy(0.09)} ${fx(-0.36)} ${fy(0.06)} ${fx(-0.36)} ${fy(0.02)} Z`,
      ].join(" ");

      // Soft lower carved-wood belly shading
      const bellyShade = [
        `M ${fx(-0.31)} ${fy(0.075)}`,
        `C ${fx(-0.18)} ${fy(0.135)} ${fx(0.14)} ${fy(0.13)} ${fx(0.33)} ${fy(0.06)}`,
        `C ${fx(0.31)} ${fy(0.14)} ${fx(0.18)} ${fy(0.162)} ${fx(0.0)} ${fy(0.165)}`,
        `C ${fx(-0.20)} ${fy(0.162)} ${fx(-0.31)} ${fy(0.125)} ${fx(-0.31)} ${fy(0.075)} Z`,
      ].join(" ");

      // Carved dark acoustic resonance slot tapering into the round hole
      const mouthChannel = [
        `M ${fx(0.38)} ${fy(0.0)}`,
        `Q ${fx(0.20)} ${fy(-0.024)} ${fx(0.01)} ${fy(-0.026)}`,
        `L ${fx(0.01)} ${fy(0.032)}`,
        `Q ${fx(0.20)} ${fy(0.024)} ${fx(0.375)} ${fy(0.034)} Z`,
      ].join(" ");

      // Plump quilted circular cushion skirt + top pillow
      const cushY = 0.165 * s;
      const cushRx = 0.36 * s;
      const cushRy = 0.068 * s;
      const cushSkirtPath = [
        `M ${r2(cxFish - cushRx)} ${r2(cushY)}`,
        `L ${r2(cxFish - cushRx)} ${r2(cushY + 0.048 * s)}`,
        `A ${r2(cushRx)} ${r2(cushRy)} 0 0 0 ${r2(cxFish + cushRx)} ${r2(cushY + 0.048 * s)}`,
        `L ${r2(cxFish + cushRx)} ${r2(cushY)} Z`,
      ].join(" ");

      // Turned wooden mallet hovering cleanly ABOVE the right crown & accelerating its full whack-and-rebound with cadence
      const strikeEnv = (age: number, dur: number): number => {
        if (age < 0 || age >= dur) return 0;
        const u = age / dur;
        if (u < 0.3) {
          return Math.sin((u / 0.3) * Math.PI * 0.5);
        }
        return Math.pow(Math.cos(((u - 0.3) / 0.7) * Math.PI * 0.5), 1.35);
      };
      const recentInterval =
        keyPops.length >= 2
          ? Math.max(
              0.08,
              keyPops[keyPops.length - 2]!.age - keyPops[keyPops.length - 1]!.age,
            )
          : Infinity;
      const strikeDur = clamp(
        Math.min(lerp(0.26, 0.11, smoothFrenzy), recentInterval * 0.92),
        0.08,
        0.26,
      );
      let strikeSwing = 0;
      for (const fk of keyPops.slice(-2)) {
        strikeSwing = Math.max(strikeSwing, strikeEnv(fk.age, strikeDur));
      }
      if (ptrFade > 0.03 && strikeSwing < 0.05) {
        let ptrStrike = strikeEnv(ptrP0 / 3.4, 0.22);
        if (ptrBurst > 0.14) {
          ptrStrike = Math.max(
            ptrStrike,
            strikeEnv(ptrP1 / 3.4, 0.22) * clamp(ptrBurst * 1.6, 0, 1),
          );
        }
        strikeSwing = Math.max(strikeSwing, ptrStrike * ptrFade);
      }
      if (ps?.active && knockStateW > 0.04 && strikeSwing < 0.05) {
        const stateStrike = strikeEnv(stateP, lerp(0.45, 0.72, frenzyStateW));
        strikeSwing = Math.max(strikeSwing, stateStrike * knockStateW);
      }
      const pivotX = 0.56 * s;
      const pivotY = -0.15 * s;
      // Resting cleanly raised above the crown (-0.54 rad), swinging down to strike top dome (-0.18 rad)
      const malletAng = 0.42 - strikeSwing * 0.42;
      const lenMallet = 0.46 * s;
      const ux = -Math.cos(malletAng);
      const uy = -Math.sin(malletAng);
      const headX = pivotX + ux * lenMallet;
      const headY = pivotY + uy * lenMallet;
      const ferruleX = pivotX + ux * (lenMallet - 0.08 * s);
      const ferruleY = pivotY + uy * (lenMallet - 0.08 * s);

      const shapes: (Shape & { slot?: string })[] = [
        // Plump quilted brocade cushion base + tufted seam marks
        {
          id: "my-cushion-skirt",
          kind: "path",
          surface: "none",
          attrs: {
            d: cushSkirtPath,
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.03 * s),
            "stroke-linejoin": "round",
          },
        },
        {
          id: "my-cushion-tint",
          kind: "path",
          surface: "none",
          attrs: {
            d: cushSkirtPath,
            fill: inkToken,
            opacity: 0.22,
          },
        },
        {
          id: "my-cushion",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(cxFish),
            cy: r2(cushY),
            rx: r2(cushRx),
            ry: r2(cushRy),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.03 * s),
          },
        },
        // Quilted cushion side pleats
        ...([-0.22, 0, 0.22] as const).map((px, idx): Shape => ({
          id: `my-pleat-${idx}`,
          kind: "line",
          surface: "none",
          attrs: {
            x1: r2(cxFish + px * s),
            y1: r2(cushY + 0.056 * s),
            x2: r2(cxFish + px * 1.04 * s),
            y2: r2(cushY + 0.095 * s),
            stroke: inkToken,
            "stroke-width": r2(0.016 * s),
            "stroke-linecap": "round",
            opacity: 0.45,
          },
        })),
        // Plump carved wooden fish dome
        {
          id: "my-body",
          kind: "path",
          surface: "none",
          attrs: {
            d: fishPath,
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.036 * s),
            "stroke-linejoin": "round",
          },
        },
        // Subtle lower wooden belly volume shade
        {
          id: "my-shade",
          kind: "path",
          surface: "none",
          attrs: {
            d: bellyShade,
            fill: inkToken,
            opacity: 0.11,
          },
        },
        // Carved decorative Zen scroll contour groove on upper flank
        {
          id: "my-carve-scroll",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${fx(-0.24)} ${fy(-0.07)} C ${fx(-0.14)} ${fy(-0.18)} ${fx(0.12)} ${fy(-0.19)} ${fx(0.26)} ${fy(-0.095)}`,
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2(0.018 * s),
            "stroke-linecap": "round",
            opacity: 0.24,
          },
        },
        // Subtle lacquer crown highlight arc
        {
          id: "my-sheen",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${fx(-0.18)} ${fy(-0.21)} Q ${fx(-0.04)} ${fy(-0.25)} ${fx(0.11)} ${fy(-0.225)}`,
            fill: "none",
            stroke: inkToken,
            "stroke-width": r2(0.015 * s),
            "stroke-linecap": "round",
            opacity: 0.16,
          },
        },
        // Sculpted dark acoustic mouth channel + round resonance cavity
        {
          id: "my-slit",
          kind: "path",
          surface: "none",
          attrs: {
            d: mouthChannel,
            fill: inkToken,
            opacity: 0.9,
          },
        },
        {
          id: "my-hole",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: fx(-0.02),
            cy: fy(0.005),
            rx: r2(0.056 * squashX * s),
            ry: r2(0.056 * squashY * s),
            fill: inkToken,
          },
        },
        // Crisp turned mallet handle + collar + spherical felt striker ball
        {
          id: "my-stick-bg",
          kind: "line",
          slot: "stage.over-hands",
          surface: "none",
          attrs: {
            x1: r2(pivotX),
            y1: r2(pivotY),
            x2: r2(headX),
            y2: r2(headY),
            stroke: "paper",
            "stroke-width": r2(0.068 * s),
            "stroke-linecap": "round",
          },
        },
        {
          id: "my-stick",
          kind: "line",
          slot: "stage.over-hands",
          surface: "none",
          attrs: {
            x1: r2(pivotX),
            y1: r2(pivotY),
            x2: r2(headX),
            y2: r2(headY),
            stroke: inkToken,
            "stroke-width": r2(0.028 * s),
            "stroke-linecap": "round",
          },
        },
        {
          id: "my-ferrule",
          kind: "ellipse",
          slot: "stage.over-hands",
          surface: "none",
          attrs: {
            cx: r2(ferruleX),
            cy: r2(ferruleY),
            rx: r2(0.032 * s),
            ry: r2(0.032 * s),
            fill: inkToken,
          },
        },
        {
          id: "my-mallet-head",
          kind: "ellipse",
          slot: "stage.over-hands",
          surface: "none",
          attrs: {
            cx: r2(headX),
            cy: r2(headY),
            rx: r2(0.072 * s),
            ry: r2(0.068 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.03 * s),
          },
        },
        {
          id: "my-mallet-felt",
          kind: "ellipse",
          slot: "stage.over-hands",
          surface: "none",
          attrs: {
            cx: r2(headX + 0.01 * s),
            cy: r2(headY + 0.012 * s),
            rx: r2(0.044 * s),
            ry: r2(0.04 * s),
            fill: inkToken,
            opacity: 0.14,
          },
        },
      ];

      // Concurrent expanding Zen acoustic ripple rings from the struck top dome (never cut off by rapid knocks!)
      const ripples: { id: string; p: number; strength: number }[] = [];
      const rippleDur = lerp(0.55, 0.34, smoothFrenzy);
      for (const fk of keyPops.slice(-4)) {
        if (fk.age >= 0 && fk.age < rippleDur) {
          ripples.push({ id: `${fk.id}`, p: fk.age / rippleDur, strength: 1 });
        }
      }
      if (ptrFade > 0.03 && ripples.length < 2) {
        const count = ptrBurst > 0.14 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const p = (((context.time * 2.1 + i * 0.5) % 1) + 1) % 1;
          ripples.push({ id: `p${i}`, p, strength: ptrFade });
        }
      }
      if (ps?.active && knockStateW > 0.04 && ripples.length === 0) {
        const count = frenzyStateW > 0.35 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const p = (((ps.phase + i * 0.5) % 1) + 1) % 1;
          ripples.push({
            id: `s${i}`,
            p,
            strength: knockStateW * lerp(0.72, 1.0, frenzyStateW),
          });
        }
      }
      for (const rip of ripples) {
        const rp = rip.p;
        const rEase = 1 - Math.pow(1 - rp, 3);
        const rAlpha =
          Math.sin(clamp(rp / 0.15, 0, 1) * Math.PI * 0.5) *
          Math.pow(1 - rp, 1.8) *
          0.65 *
          rip.strength;
        if (rAlpha <= 0.02) continue;
        const rx = r2((0.06 + rEase * 0.24) * s);
        const ry = r2((0.028 + rEase * 0.085) * s);
        const sw = 0.022 * (1 - rp * 0.65) * s;
        shapes.push(
          {
            id: `my-ripple-${rip.id}-halo`,
            kind: "ellipse",
            slot: "stage.over-hands",
            surface: "none",
            attrs: {
              cx: r2(cxFish + 0.08 * s),
              cy: r2(-0.24 * s),
              rx,
              ry,
              fill: "none",
              stroke: "paper",
              "stroke-width": r2(sw * 2.2),
              opacity: r2(rAlpha * 0.8),
            },
          },
          {
            id: `my-ripple-${rip.id}`,
            kind: "ellipse",
            slot: "stage.over-hands",
            surface: "none",
            attrs: {
              cx: r2(cxFish + 0.08 * s),
              cy: r2(-0.24 * s),
              rx,
              ry,
              fill: "none",
              stroke: inkToken,
              "stroke-width": r2(sw),
              opacity: r2(rAlpha),
            },
          },
        );
      }

      // Sculpted 3D floating `+1` merit pills (clean geometric `+` and balanced typographic `1`)
      const myLivePops = active ? inp!.floatingKeys : [];
      const myPops =
        myLivePops.length > 0
          ? myLivePops
          : privacy <= 0.3
            ? synthesizeExtraPops(ps, knockStateW, 1, lerp(0.95, 2.8, frenzyStateW))
            : [];
      if (myPops.length) {
        for (const fk of myPops) {
          const u = clamp(fk.progress, 0, 1);
          const alpha =
            u < 0.09
              ? u / 0.09
              : u < 0.62
                ? 1
                : Math.pow(1 - (u - 0.62) / 0.38, 1.35);
          if (alpha <= 0.02) continue;
          const ease = 1 - Math.pow(1 - u, 3);
          const pop =
            u < 0.16
              ? 0.56 + (u / 0.16) * 0.54
              : u < 0.34
                ? 1.1 - ((u - 0.16) / 0.18) * 0.1
                : 1.0 - ((u - 0.34) / 0.66) * 0.08;
          const fan = Math.sin(fk.id * 2.1);
          const bx = cxFish + fan * 0.16 * ease * s;
          const by = -0.38 * s - ease * 0.44 * s;
          const sc = s * pop;
          const pillHW = 0.145 * sc;
          const pillHH = 0.092 * sc;

          // Clean typographic `+` and `1` with top flag & base serif
          const plusOneD = [
            // +
            `M ${r2(bx - 0.075 * sc)} ${r2(by)} L ${r2(bx - 0.015 * sc)} ${r2(by)}`,
            `M ${r2(bx - 0.045 * sc)} ${r2(by - 0.032 * sc)} L ${r2(bx - 0.045 * sc)} ${r2(by + 0.032 * sc)}`,
            // 1
            `M ${r2(bx + 0.026 * sc)} ${r2(by - 0.024 * sc)} L ${r2(bx + 0.052 * sc)} ${r2(by - 0.044 * sc)} L ${r2(bx + 0.052 * sc)} ${r2(by + 0.042 * sc)}`,
            `M ${r2(bx + 0.028 * sc)} ${r2(by + 0.042 * sc)} L ${r2(bx + 0.076 * sc)} ${r2(by + 0.042 * sc)}`,
          ].join(" ");

          shapes.push(
            {
              id: `my-plus-${fk.id}-skirt`,
              kind: "path",
              slot: "stage.over-hands",
              surface: "none",
              attrs: {
                d: roundedRectPath(bx, by + 0.024 * sc, pillHW, pillHH, pillHH),
                fill: inkToken,
                opacity: r2(alpha * 0.85),
              },
            },
            {
              id: `my-plus-${fk.id}-bg`,
              kind: "path",
              slot: "stage.over-hands",
              surface: "none",
              attrs: {
                d: roundedRectPath(bx, by, pillHW, pillHH, pillHH),
                fill: "paper",
                stroke: inkToken,
                "stroke-width": r2(0.022 * sc),
                opacity: r2(alpha),
              },
            },
            {
              id: `my-plus-${fk.id}-txt`,
              kind: "path",
              slot: "stage.over-hands",
              surface: "none",
              attrs: {
                d: plusOneD,
                fill: "none",
                stroke: inkToken,
                "stroke-width": r2(0.022 * sc),
                "stroke-linecap": "round",
                "stroke-linejoin": "round",
                opacity: r2(alpha),
              },
            },
          );
        }
      }

      return shapes;
    },
  };
}

/**
 * 7. Sculpted compact rangefinder camera (`prop-camera` — Leica / Fujifilm X100 vibe):
 * two-tone brushed top plate + soft-tinted leatherette lower wrap, side strap lugs,
 * shutter release & miniature exposure dial, offset optical viewfinder window,
 * stepped multi-ring 3D lens barrel with twin glass crescent reflections, iris pinch,
 * and soft radial shutter flash bloom + 4-point diamond star burst!
 */
export function definePropCamera(options: DefineExtraPropOptions): Attachment {
  const { id } = options;
  const mount = options.mount ?? "character.prop";

  const handGuide: HandPoseGuide = {
    mount,
    restStrength: 0.9,
    coupledLift: true,
    leftRest: { rest: { x: -0.58, y: 0.02 }, tilt: 0.18 },
    rightRest: { rest: { x: 0.56, y: -0.06 }, tilt: -0.18 },
    leftKey: {
      rest: { x: -0.58, y: -0.84 },
      span: { x: 0.02, y: 0.02 },
      tilt: 0.24,
      pressOffset: { x: 0.01, y: 0.02 },
    },
    rightKey: {
      rest: { x: 0.54, y: -0.98 },
      span: { x: 0.02, y: 0.02 },
      tilt: -0.26,
      pressOffset: { x: -0.04, y: 0.11 },
    },
    rightPointer: {
      rest: { x: 0.54, y: -0.98 },
      span: { x: 0.03, y: 0.03 },
      tilt: -0.24,
      pressOffset: { x: -0.04, y: 0.1 },
    },
  };

  const states: PropStateSpec[] = [
    {
      id: "aim",
      label: "Framing Shot",
      description: "Raising the camera to frame a photo",
      handGuide: { coupledLift: true },
      petReaction: {
        headPitch: -0.06,
        headSway: 0.14,
        bodyBounce: 0.06,
        rhythmHz: 0.65,
        faceCue: "focused",
        handDrive: 0.6,
        handPattern: "hold",
      },
    },
    {
      id: "burst",
      label: "Rapid Burst",
      description: "Continuous rapid shutter bursts with flash",
      handGuide: { coupledLift: true },
      petReaction: {
        headPitch: -0.04,
        headSway: 0.22,
        bodyBounce: 0.32,
        rhythmHz: 2.8,
        faceCue: "excited",
        handDrive: 1.0,
        handPattern: "tap-right",
      },
    },
  ];

  return {
    id,
    mount,
    slot: options.slot ?? "stage.under-hands",
    handGuide,
    states,
    hitArea: { x: 0, y: 0.0, width: 1.08, height: 0.62 },
    parameters: { size: { min: 0.75, max: 1.25, default: 1 } },
    sample(context, parameters): (Shape & { slot?: string })[] {
      const s = clamp(parameters.size ?? 1, 0.75, 1.25);
      const inkToken = options.accent ?? "ink";
      const inp = context.input;
      const ps = context.propState;
      const privacy = inp?.privacy ?? 0;
      const active = Boolean(inp?.active && privacy <= 0.3);
      const aimW = privacy <= 0.3 ? propStateWeight(ps, "aim") : 0;
      const burstW = privacy <= 0.3 ? propStateWeight(ps, "burst") : 0;
      const camLiftStateW = clamp(aimW + burstW, 0, 1);
      const lift = Math.max(active ? clamp(inp!.engageWeight, 0, 1) : 0, camLiftStateW);
      const keyPops = active ? inp!.floatingKeys : [];
      const clickLevel = active
        ? Math.max(inp!.pointerLeft, inp!.pointerRight)
        : 0;
      const clickFlash = clickLevel > 0.2;
      const frenzy = clamp(
        Math.max(
          active
            ? Math.max(inp!.typingEnergy, Math.max(0, keyPops.length - 1) * 0.25)
            : 0,
          burstW * 0.9,
        ),
        0,
        1,
      );
      const smoothFrenzy = frenzy * frenzy * (3 - 2 * frenzy);

      // Shutter depresses & iris pinches briskly per shot across rapid bursts (never cut off!)
      const shutterDur = lerp(0.22, 0.12, smoothFrenzy);
      let shutterDown = clickFlash ? clamp(clickLevel, 0, 1) : 0;
      let irisPinch = clickFlash ? clamp(clickLevel, 0, 1) : 0;
      for (const fk of keyPops.slice(-3)) {
        const sAge = fk.age - 0.04;
        if (sAge >= 0 && sAge < shutterDur) {
          shutterDown = Math.max(
            shutterDown,
            Math.sin((sAge / shutterDur) * Math.PI),
          );
        }
        const iDur = shutterDur + 0.02;
        if (sAge >= 0 && sAge < iDur) {
          irisPinch = Math.max(irisPinch, Math.sin((sAge / iDur) * Math.PI));
        }
      }
      if (ps?.active && burstW > 0.05) {
        const bp = (((ps.phase % 1) + 1) % 1);
        if (bp < 0.36) {
          const sVal = Math.sin((bp / 0.36) * Math.PI) * burstW;
          shutterDown = Math.max(shutterDown, sVal);
          irisPinch = Math.max(irisPinch, sVal);
        }
      }
      const irisScale = 1 - irisPinch * 0.48;
      const kickY = shutterDown * 0.018 * s;
      const liftY = -0.86 * lift * s;

      const bodyCy = 0.01 * s + liftY + kickY;
      const bodyHW = 0.48 * s;
      const bodyHH = 0.245 * s;
      const topEdge = bodyCy - bodyHH;
      const botEdge = bodyCy + bodyHH;
      const plateSplitY = topEdge + 0.115 * s;
      const lensCx = 0.025 * s;
      const lensCy = bodyCy + 0.032 * s;
      const flashX = -0.325 * s;
      const flashY = topEdge + 0.058 * s;

      const shapes: (Shape & { slot?: string })[] = [
        // Side strap lugs peeking delicately from left & right shoulders
        ...([-1, 1] as const).map((side): Shape => ({
          id: `cm-lug-${side > 0 ? "r" : "l"}`,
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(side * (bodyHW + 0.024 * s)),
            cy: r2(topEdge + 0.09 * s),
            rx: r2(0.032 * s),
            ry: r2(0.026 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.024 * s),
          },
        })),
        // Miniature top-left exposure / rewind crank dial
        {
          id: "cm-dial-l",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedRectPath(-0.31 * s, topEdge - 0.022 * s, 0.064 * s, 0.026 * s, 0.016 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.026 * s),
          },
        },
        // Sleek compact top hot-shoe / rangefinder step
        {
          id: "cm-hump",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedTrapPath(
              0.01 * s,
              topEdge - 0.058 * s,
              topEdge + 0.018 * s,
              0.125 * s,
              0.16 * s,
              0.024 * s,
            ),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.03 * s),
            "stroke-linejoin": "round",
          },
        },
        // Top-right shutter release button (depresses cleanly on click!)
        {
          id: "cm-shutter",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedRectPath(
              0.315 * s,
              topEdge - (0.024 - shutterDown * 0.024) * s,
              0.062 * s,
              0.034 * s,
              0.02 * s,
            ),
            fill: shutterDown > 0.2 ? inkToken : "paper",
            stroke: inkToken,
            "stroke-width": r2(0.028 * s),
          },
        },
        // 2.5D bottom metallic baseplate skirt
        {
          id: "cm-skirt",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedRectPath(0, bodyCy + 0.036 * s, bodyHW, bodyHH, 0.075 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.034 * s),
            "stroke-linejoin": "round",
          },
        },
        {
          id: "cm-skirt-tint",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedRectPath(0, botEdge + 0.008 * s, bodyHW - 0.01 * s, 0.032 * s, 0.028 * s),
            fill: inkToken,
            opacity: 0.18,
          },
        },
        // Main camera body
        {
          id: "cm-body",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedRectPath(0, bodyCy, bodyHW, bodyHH, 0.075 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.036 * s),
            "stroke-linejoin": "round",
          },
        },
        // Classic soft-tinted leatherette mid-body wrap (iconic Leica/Fuji two-tone look!)
        {
          id: "cm-leather",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedRectPath(
              0,
              (plateSplitY + botEdge - 0.04 * s) * 0.5,
              bodyHW - 0.016 * s,
              (botEdge - 0.04 * s - plateSplitY) * 0.5,
              0.022 * s,
            ),
            fill: inkToken,
            opacity: 0.11,
          },
        },
        // Crisp thin top-plate seam line
        {
          id: "cm-band",
          kind: "line",
          surface: "none",
          attrs: {
            x1: r2(-bodyHW + 0.018 * s),
            y1: r2(plateSplitY),
            x2: r2(bodyHW - 0.018 * s),
            y2: r2(plateSplitY),
            stroke: inkToken,
            "stroke-width": r2(0.016 * s),
            opacity: 0.36,
          },
        },
        // Subtle ergonomic leather grip bar on right flank
        {
          id: "cm-grip",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedRectPath(
              bodyHW - 0.088 * s,
              bodyCy + 0.045 * s,
              0.046 * s,
              0.13 * s,
              0.024 * s,
            ),
            fill: inkToken,
            opacity: 0.16,
          },
        },
        // Upper-left miniature flash window
        {
          id: "cm-flash-win",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedRectPath(flashX, flashY, 0.068 * s, 0.034 * s, 0.016 * s),
            fill: shutterDown > 0.15 ? inkToken : "paper",
            stroke: inkToken,
            "stroke-width": r2(0.02 * s),
            opacity: 0.85,
          },
        },
        // Offset dark rectangular optical rangefinder viewfinder window + glass glint
        {
          id: "cm-vf",
          kind: "path",
          surface: "none",
          attrs: {
            d: roundedRectPath(0.285 * s, flashY, 0.062 * s, 0.038 * s, 0.014 * s),
            fill: inkToken,
            opacity: 0.86,
          },
        },
        {
          id: "cm-vf-glint",
          kind: "line",
          surface: "none",
          attrs: {
            x1: r2(0.255 * s),
            y1: r2(flashY - 0.012 * s),
            x2: r2(0.282 * s),
            y2: r2(flashY + 0.012 * s),
            stroke: "paper",
            "stroke-width": r2(0.012 * s),
            "stroke-linecap": "round",
            opacity: 0.72,
          },
        },
        // Subtle 3D lens barrel drop shadow cast downward onto leatherette wrap
        {
          id: "cm-lens-shadow",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(lensCx),
            cy: r2(lensCy + 0.026 * s),
            rx: r2(0.185 * s),
            ry: r2(0.178 * s),
            fill: inkToken,
            opacity: 0.16,
          },
        },
        // Outer metallic lens barrel ring
        {
          id: "cm-lens-outer",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(lensCx),
            cy: r2(lensCy),
            rx: r2(0.182 * s),
            ry: r2(0.182 * s),
            fill: "paper",
            stroke: inkToken,
            "stroke-width": r2(0.034 * s),
          },
        },
        // Recessed metallic focus barrel ring
        {
          id: "cm-lens-mid",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(lensCx),
            cy: r2(lensCy),
            rx: r2(0.14 * s),
            ry: r2(0.14 * s),
            fill: inkToken,
            opacity: 0.14,
          },
        },
        // Deep dark optical front glass element
        {
          id: "cm-lens-glass",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(lensCx),
            cy: r2(lensCy),
            rx: r2(0.112 * s),
            ry: r2(0.112 * s),
            fill: inkToken,
            opacity: 0.92,
          },
        },
        // Dynamic iris aperture ring pinching smoothly on snap
        {
          id: "cm-iris",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(lensCx),
            cy: r2(lensCy),
            rx: r2(0.068 * irisScale * s),
            ry: r2(0.068 * irisScale * s),
            fill: "none",
            stroke: "paper",
            "stroke-width": r2(0.015 * s),
            opacity: 0.34,
          },
        },
        // Jewel-like curved upper-left optical glass reflection + tiny lower-right bokeh dot
        {
          id: "cm-lens-glint",
          kind: "path",
          surface: "none",
          attrs: {
            d: `M ${r2(lensCx - 0.068 * s)} ${r2(lensCy - 0.018 * s)} A ${r2(0.072 * s)} ${r2(0.072 * s)} 0 0 1 ${r2(lensCx - 0.014 * s)} ${r2(lensCy - 0.068 * s)}`,
            fill: "none",
            stroke: "paper",
            "stroke-width": r2(0.022 * s),
            "stroke-linecap": "round",
            opacity: 0.9,
          },
        },
        {
          id: "cm-lens-dot",
          kind: "ellipse",
          surface: "none",
          attrs: {
            cx: r2(lensCx + 0.044 * s),
            cy: r2(lensCy + 0.044 * s),
            rx: r2(0.015 * s),
            ry: r2(0.015 * s),
            fill: "paper",
            opacity: 0.65,
          },
        },
      ];

      // Cinematic concurrent outward flash blooms + curved 4-point diamond bursts (never cut off during rapid shooting!)
      const flashDur = lerp(0.44, 0.28, smoothFrenzy);
      const flashes: { id: string; fp: number; jitter: number }[] = [];
      for (const fk of keyPops.slice(-3)) {
        const fAge = fk.age - 0.06;
        if (fAge >= 0 && fAge < flashDur) {
          flashes.push({
            id: `${fk.id}`,
            fp: fAge / flashDur,
            jitter: ((fk.id % 3) - 1) * 0.014 * s,
          });
        }
      }
      if (clickFlash && flashes.length === 0) {
        flashes.push({
          id: "ptr",
          fp: clamp((1 - clickLevel) * 0.55 + 0.14, 0.12, 0.82),
          jitter: 0,
        });
      }
      if (ps?.active && burstW > 0.05 && flashes.length === 0) {
        const bp = (((ps.phase % 1) + 1) % 1);
        const shotIdx = Math.floor(ps.phase);
        if (bp < 0.72) {
          flashes.push({
            id: "s0",
            fp: bp / 0.72,
            jitter: ((shotIdx % 3) - 1) * 0.014 * s,
          });
        }
      }

      for (const fl of flashes) {
        const fp = fl.fp;
        const alpha =
          Math.sin(clamp(fp / 0.14, 0, 1) * Math.PI * 0.5) *
          Math.pow(1 - fp, 1.55);
        if (alpha <= 0.02) continue;
        const ease = 1 - Math.pow(1 - fp, 3);
        const fcx = flashX - 0.03 * s + fl.jitter;
        const fcy = flashY - 0.08 * s - Math.abs(fl.jitter) * 0.5;
        const rOut = (0.11 + ease * 0.16) * s;
        const rIn = rOut * 0.24;
        const starD = [
          `M ${r2(fcx)} ${r2(fcy - rOut)}`,
          `Q ${r2(fcx + rIn * 0.5)} ${r2(fcy - rIn * 0.5)} ${r2(fcx + rOut)} ${r2(fcy)}`,
          `Q ${r2(fcx + rIn * 0.5)} ${r2(fcy + rIn * 0.5)} ${r2(fcx)} ${r2(fcy + rOut)}`,
          `Q ${r2(fcx - rIn * 0.5)} ${r2(fcy + rIn * 0.5)} ${r2(fcx - rOut)} ${r2(fcy)}`,
          `Q ${r2(fcx - rIn * 0.5)} ${r2(fcy - rIn * 0.5)} ${r2(fcx)} ${r2(fcy - rOut)} Z`,
        ].join(" ");
        shapes.push(
          {
            id: `cm-flash-bloom-${fl.id}`,
            kind: "ellipse",
            slot: "stage.over-hands",
            surface: "none",
            attrs: {
              cx: r2(fcx),
              cy: r2(fcy),
              rx: r2(rOut * 0.85),
              ry: r2(rOut * 0.85),
              fill: "paper",
              opacity: r2(alpha * 0.55),
            },
          },
          {
            id: `cm-flash-star-halo-${fl.id}`,
            kind: "path",
            slot: "stage.over-hands",
            surface: "none",
            attrs: {
              d: starD,
              fill: "paper",
              stroke: "paper",
              "stroke-width": r2(0.055 * s),
              "stroke-linejoin": "round",
              opacity: r2(alpha * 0.9),
            },
          },
          {
            id: `cm-flash-star-${fl.id}`,
            kind: "path",
            slot: "stage.over-hands",
            surface: "none",
            attrs: {
              d: starD,
              fill: inkToken,
              opacity: r2(alpha * 0.92),
            },
          },
        );
      }

      return shapes;
    },
  };
}

export const propGamepad: Attachment = definePropGamepad({ id: "prop-gamepad" });
export const propSynth: Attachment = definePropSynth({ id: "prop-synth" });
export const propBook: Attachment = definePropBook({ id: "prop-book" });
export const propMug: Attachment = definePropMug({ id: "prop-mug" });
export const propMic: Attachment = definePropMic({ id: "prop-mic" });
export const propMuyu: Attachment = definePropMuyu({ id: "prop-muyu" });
export const propCamera: Attachment = definePropCamera({ id: "prop-camera" });
