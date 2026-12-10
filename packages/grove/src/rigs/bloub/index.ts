import { companionActions } from "../companion-actions.js";
import { headHitArea } from '../head-interaction.js';
import {headMountCapabilities} from '@mofli/core';
import {validateBloubDesign,type BloubDesign} from "./design.js";
import {resolveEyeComponent} from "./eye-component.js";
import {renderEyeComponent} from "./eye-component.js";
import {pupilPath,expressiveEye} from "./eye-geometry.js";
import {characterExpression, characterCatalogExpression, softSocketExpression, type CharacterMood} from "./character-expression.js";
import { characterProfiles } from "./character-profiles.js";
import { renderActionCue } from "./action-cues.js";
import { renderActionFx, type ActionFxLayer } from "./action-fx.js";
import {
  INTENT_TO_BLOUB_STATE,
  renderCompanionLifeCues,
} from "./companion-life.js";
import {
  HAND_VARIANTS,
  renderPawsMount,
  type HandVariant,
  type PawsLayerOutput,
} from "./paws-mount.js";
export { HAND_VARIANTS, type HandVariant };
import {
  BODY_MATERIALS,
  buildBodySurface,
  type BodyMaterial,
} from "./body-material.js";
export { BODY_MATERIALS, type BodyMaterial };
export { shapeOptions, expressionOptions, colorOptions } from "./catalog.js";
import { SHAPES } from "./vendor/skins.js";
import { EXPRESSIONS, type BotExpression } from "./vendor/expressions.js";
import type {
  Rig,
  Frame,
  Shape,
  RigBinding as Skin,
  SvgResource,
  Affine2D,
} from "@mofli/core";
import { BotEngine, type BotFrame } from "./vendor/engine.js";
import { REST_GAZE } from "@mofli/core/spherical-face";
import { SEQUENCE, STATE_BY_ID, POSES, type EyeCfg } from "./vendor/states.js";
import { mixHex } from "./vendor/skins.js";
import { NOTIF_BLUE } from "./vendor/decor.js";
export const bloubStates = SEQUENCE.map((id, index) => {
  const def = STATE_BY_ID.get(id)!;
  const companion = companionActions.find((a) => a.id === id);
  return {
    id,
    name: companion?.name ?? id,
    scene: companion?.scene ?? "classic",
    supportsExpression: Boolean(def.baseFace || def.expressionFace),
    index,
    duration: def.duration,
    posterTime: POSES[id],
  };
});
export const bloubDuration = bloubStates.slice(0, 14).reduce((n, s) => n + s.duration, 0);
const circle = (
  id: string,
  x: number,
  y: number,
  r: number,
  fill: string,
  opacity = 1,
): Shape => ({
  id,
  kind: "ellipse",
  attrs: { cx: x, cy: y, rx: r, ry: r, fill, opacity },
});
/** Translate upstream geometric output, not DOM or serialized SVG, into Mofli primitives. */
export function bloubFrame(
  frame: BotFrame,
  ink = "#0a0a0c",
  paper = "#f9f9f9",
  eyes: "solid" | "socket" = "solid",
  cueShapes: readonly Shape[] = [],
  fx?: ActionFxLayer,
  material: BodyMaterial = "matte",
  limbs?: PawsLayerOutput,
): Frame {
  const mounts=frame.mounts;
  if (eyes === "socket" || frame.eyes.some(eye=>eye.geometry))
    frame = {
      ...frame,
      eyes: frame.eyes.map((eye) => {
        if (eye.lid) {
          const m=eye.matrix.slice(7,-1).split(',').map(Number),sx=eyes==='socket'?2:1,sy=eyes==='socket'?.85:1;
          return {...eye,d:renderEyeComponent(eye.lid),matrix:`matrix(${m[0]!*sx},${m[1]!*sx},${m[2]!*sy},${m[3]!*sy},${m[4]},${m[5]})`};
        }
        if (eye.geometry) {
          const contour=expressiveEye(eye.geometry,eyes==='socket');
          const m=eye.matrix.slice(7,-1).split(',').map(Number);
          return {...eye,d:contour.d,matrix:`matrix(${m[0]!*contour.sx},${m[1]!*contour.sx},${m[2]!*contour.sy},${m[3]!*contour.sy},${m[4]},${m[5]})`};
        }
        if (eye.curved || eyes !== 'socket') return eye;
        const m = eye.matrix.slice(7, -1).split(",").map(Number);
        const start = /^M([-\d.]+) ([-\d.]+)A([-\d.]+)/.exec(eye.d)!;
        const rx = Math.abs(Number(start[1])),
          ry = Number(start[3]) - Number(start[2]);
        const d = `M ${-rx} 0 A ${rx} ${ry} 0 1 0 ${rx} 0 A ${rx} ${ry} 0 1 0 ${-rx} 0 Z`;
        return {
          ...eye,
          d,
          matrix: `matrix(${m[0]! * 2},${m[1]! * 2},${m[2]! * 0.85},${m[3]! * 0.85},${m[4]},${m[5]})`,
        };
      }),
    };
  const bodySurface = buildBodySurface(
    material,
    frame.bodyPath,
    ink,
    paper,
    frame.bodyAlpha,
    frame.eyes,
    mounts,
  );
  const resources: SvgResource[] = [
    {
      id: "face-mask",
      kind: "mask",
      shapes: [
        {
          id: "silhouette",
          kind: "path",
          attrs: {
            d: frame.bodyPath,
            fill: "#ffffff",
          },
        },
        ...frame.eyes.map((eye, i): Shape => ({
          id: `eye-${i}`,
          kind: "path",
          attrs: { d: eye.d, fill: "#000000", opacity: eye.alpha },
          transform: eye.matrix
            .slice(7, -1)
            .split(",")
            .map(Number) as unknown as Affine2D,
        })),
        ...(frame.notch
          ? [
              circle(
                "notch",
                frame.notch.x,
                frame.notch.y,
                frame.notch.r,
                "#000000",
              ),
            ]
          : []),
      ],
    },
    ...frame.arcs.map((arc): SvgResource => ({
      id: arc.id,
      kind: "linearGradient",
      x1: arc.grad.x1,
      y1: arc.grad.y1,
      x2: arc.grad.x2,
      y2: arc.grad.y2,
      stops: arc.grad.stops.map((color, i) => ({
        offset: i / (arc.grad.stops.length - 1),
        color,
      })),
    })),
    ...(fx?.resources ?? []),
    ...(bodySurface?.resources ?? []),
  ];
  const pupils: Shape[] = [];
  if (eyes === "socket") {
    frame.eyes.forEach((eye, i) => {
      const matrix = eye.matrix
        .slice(7, -1)
        .split(",")
        .map(Number) as unknown as Affine2D;
      const id = `socket-${i}`;
      resources.push({
        id,
        kind: "mask",
        shapes: [
          { id: "opening", kind: "path", attrs: { d: eye.d, fill: "#ffffff" } },
        ],
      });
      // Pupil travel is bounded in the eye's tangent plane. The same projection
      // and eyelid transform drives both layers; the opening clips every pose.
      const dx = Math.max(-2.5, Math.min(2.5, matrix[4] * 0.04 + (eye.pupilX ?? 0)));
      const dy = Math.max(-3, Math.min(3, matrix[5] * 0.04 + (eye.pupilY ?? 0)));
      pupils.push({
        id: `pupil-${i}`,
        kind: "path",
        attrs: {
          d:pupilPath(dx,dy,3.5*(eye.pupil??1),7*(eye.pupil??1),eye.heart??0),
          fill: ink,
          opacity: eye.alpha * frame.bodyAlpha * (eye.pupilAlpha ?? 1),
        },
        transform: matrix,
        mask: id,
      });
    });
  }
  const arcs = (side: "back" | "front") =>
    frame.arcs.map((arc): Shape => ({
      id: `${side}-${arc.id}`,
      kind: "path",
      attrs: {
        d: arc[side],
        fill: "none",
        "stroke-width": arc.width,
        "stroke-linecap": "round",
        opacity: arc.opacity,
      },
      paint: { stroke: arc.id },
    }));
  const dots = frame.dots.map((dot, i): Shape => {
    const color =
      dot.color ??
      (dot.depth === undefined ? ink : mixHex(paper, ink, dot.depth));
    if (!dot.d)
      return circle(`dot-${i}`, dot.x, dot.y, dot.r, color, dot.opacity);
    const a = ((dot.rot ?? 0) * Math.PI) / 180,
      c = Math.cos(a) * 100,
      s = Math.sin(a) * 100;
    return {
      id: `dot-${i}`,
      kind: "path",
      attrs: { d: dot.d, fill: color, opacity: dot.opacity },
      transform: [c, s, -s, c, dot.x, dot.y],
    };
  });
  const preSurfaceShapes: Shape[] = [
    ...arcs("back"),
    ...(fx?.behind ?? []),
    ...(frame.dotsBehind ? dots : []),
    ...(limbs?.behind ?? []),
    {
      id: "paper-body",
      kind: "path",
      attrs: { d: frame.bodyPath, fill: paper, opacity: frame.bodyAlpha },
    },
    {
      id: "ink-body",
      kind: "rect",
      attrs: {
        x: -158,
        y: -158,
        width: 316,
        height: 316,
        fill: ink,
        opacity: frame.bodyAlpha,
      },
      mask: "face-mask",
    },
  ];
  const surfaceSlot = preSurfaceShapes.length;
  const underHandsPrefix: Shape[] = [
    ...preSurfaceShapes,
    ...(bodySurface?.eyeOverlays ?? []),
    ...pupils,
  ];
  const underHandsSlot = underHandsPrefix.length;
  const baseShapes: Shape[] = [
    ...underHandsPrefix,
    ...(limbs?.front ?? []),
    ...(!frame.dotsBehind ? dots : []),
  ];
  const overlaySlot = baseShapes.length;
  const foregroundShapes: Shape[] = [
    ...(frame.notif
      ? [
          circle(
            "notification-halo",
            frame.notif.x,
            frame.notif.y,
            frame.notch?.r ?? frame.notif.r + 5.4,
            paper,
          ),
          circle(
            "notification",
            frame.notif.x,
            frame.notif.y,
            frame.notif.r,
            NOTIF_BLUE,
          ),
        ]
      : []),
    ...cueShapes,
    ...(fx?.front ?? []),
    ...arcs("front"),
  ];
  const resolvedMounts =
    mounts && limbs?.mounts ? { ...mounts, ...limbs.mounts } : mounts;
  const result: Frame = {
    viewBox: { x: -158, y: -158, width: 316, height: 316 },
    palette: { ink, paper },
    resources,
    ...(bodySurface ? { surface: bodySurface.surface } : {}),
    shapes: [...baseShapes, ...foregroundShapes],
    mounts: resolvedMounts,
    slots: {
      "head.behind": 0,
      "body.surface": surfaceSlot,
      "stage.under-hands": underHandsSlot,
      "head.overlay": overlaySlot,
      "stage.over-hands": overlaySlot,
    },
    slotMasks: { "body.surface": "face-mask" },
    hitArea: headHitArea,
    anchors: [],
    bounds: { x: -158, y: -158, width: 316, height: 316 },
  };
  return result;
}
function scaleRadii(radii: readonly number[], bw: number, bh: number): number[] {
  if (bw === 1 && bh === 1) return radii as number[];
  const n = radii.length,
    tau = Math.PI * 2;
  const sampleAt = (angle: number) => {
    const pos = ((((angle / tau) * n) % n) + n) % n;
    const i = Math.floor(pos);
    return radii[i]! + (radii[(i + 1) % n]! - radii[i]!) * (pos - i);
  };
  return Array.from({ length: n }, (_, i) => {
    const theta = (i * tau) / n;
    const phi = Math.atan2(Math.sin(theta) / bh, Math.cos(theta) / bw);
    return sampleAt(phi) * Math.hypot(bw * Math.cos(phi), bh * Math.sin(phi));
  });
}
const TEMPERAMENT_EYE_BASE: Record<string, readonly [number, number]> = {
  mellow: [0.14, 0.19],
  spry: [0.14, 0.19],
  steady: [0.27, 0.57],
};
function temperamentCatalog(
  base: BotExpression,
  style: string,
  widthScale: number,
  heightScale: number,
  socket: boolean,
): [EyeCfg, EyeCfg][] {
  const moodMap: Record<number, CharacterMood> = {
    [-1]: "rest",
    0: "rest",
    2: "startled",
    4: "happy",
    11: "curious",
    16: "irritated",
    17: "love",
  };
  const clampArc = (s: number) => Math.max(0.65, Math.min(1.55, s));
  return Array.from({ length: 19 }, (_, slot) => {
    const idx = slot - 1;
    const mood = moodMap[idx];
    const resolved = mood
      ? characterExpression(base, style, mood)
      : characterCatalogExpression(base, style, idx);
    const pair = structuredClone(resolved.eyes) as [EyeCfg, EyeCfg];
    for (const eye of pair) {
      const curved = Boolean(eye.bend);
      eye.w *= curved ? clampArc(widthScale) : widthScale;
      eye.h *= curved ? clampArc(heightScale) : heightScale;
      if (idx === 17) {
        if (socket) {
          eye.heart = 1;
          eye.eyeHeart = 0;
        } else {
          eye.eyeHeart = 1;
          eye.heart = 0;
          eye.w = Math.max(eye.w, 0.28);
          eye.h = Math.max(eye.h, 0.3);
        }
      }
      eye.lid = resolveEyeComponent(eye, socket);
    }
    return pair;
  });
}
function profile(skin: Skin) {
  const shape = skin.parameters.shape!;
  const bw = skin.parameters.bodyWidth ?? 1;
  const bh = skin.parameters.bodyHeight ?? 1;
  if (shape < 0 && bw === 1 && bh === 1) return null;
  const design = skin.design as BloubDesign | undefined;
  const useDesignContour =
    design !== undefined && shape === skin.rigConfig?.shape;
  const base =
    shape < 0
      ? SHAPES[0]!.radii
      : shape < 8
        ? SHAPES[shape]!.radii
        : useDesignContour
          ? design.contour
          : characterProfiles[shape - 8]!;
  return scaleRadii(base, bw, bh);
}
const CUE_DEFAULT_EXPRESSION: Partial<Record<string, number>> = {
  "focus-pulse": 11,
  "work-pump": 1,
  "victory-hop": 4,
  "startled-recoil": 8,
  "idea-rise": 2,
  "question-peek": 10,
  "doze-nod": 15,
  "cuddle-lean": 4,
  "happy-dance": 4,
  "wake-shake": 6,
  "sorry-bow": 7,
  "orbit-warmup": 11,
  "joy-twirl": 4,
  "boot-pulse": 2,
  "dream-float": 11,
};
function expression(skin: Skin) {
  const rawIndex = skin.parameters.expression!;
  const stateIdx = skin.parameters.state ?? -1;
  const cueDefault =
    rawIndex < 0 && stateIdx >= 14
      ? CUE_DEFAULT_EXPRESSION[bloubStates[stateIdx]?.id ?? ""]
      : undefined;
  const index = cueDefault ?? rawIndex;
  const socket = skin.variants?.eyes === "socket";
  const requestedTemperament = skin.variants?.temperament;
  const design = skin.design as BloubDesign | undefined;
  const effectiveTemperament =
    requestedTemperament === "classic"
      ? undefined
      : (requestedTemperament ?? design?.motion);
  const eyesCustomized =
    Math.abs((skin.parameters.eyeWidth ?? 0.186) - 0.186) > 1e-6 ||
    Math.abs((skin.parameters.eyeHeight ?? 0.412) - 0.412) > 1e-6 ||
    Math.abs((skin.parameters.eyeSpacing ?? 15.46) - 15.46) > 1e-6;
  const poseCustomized =
    Boolean(skin.parameters.customFace) ||
    Math.abs(skin.parameters.faceYaw ?? 0) > 1e-6 ||
    Math.abs(skin.parameters.facePitch ?? 0) > 1e-6 ||
    Math.abs(skin.parameters.faceRoll ?? 0) > 1e-6;
  if (!poseCustomized && !eyesCustomized && !effectiveTemperament && !socket)
    return index < 0 ? null : EXPRESSIONS[index === 17 ? 4 : index === 16 ? 14 : index]!;
  const base = EXPRESSIONS[index === 17 ? 4 : index === 16 ? 14 : Math.max(0, index)]!;
  const configured = {
    ...base,
    gaze:
      index < 0
        ? poseCustomized
          ? {
              yaw: skin.parameters.faceYaw!,
              pitch: skin.parameters.facePitch!,
              roll: skin.parameters.faceRoll!,
            }
          : REST_GAZE
        : base.gaze,
    split: skin.parameters.eyeSpacing!,
    eyes: base.eyes.map((e) => ({
      ...e,
      w: (e.w * skin.parameters.eyeWidth!) / 0.186,
      h: (e.h * skin.parameters.eyeHeight!) / 0.412,
    })) as typeof base.eyes,
  };
  const limit = (v: number, n: number) => Math.max(-n, Math.min(n, v));
  const clampedGaze = {
    yaw: limit(configured.gaze.yaw, socket ? 20 : 28),
    pitch: limit(configured.gaze.pitch, socket ? 18 : 26),
    roll: limit(configured.gaze.roll, socket ? 18 : 22),
  };
  if (design && effectiveTemperament === design.motion) {
    // Authored artwork is the neutral design; rig controls scale that artwork.
    const widthScale = skin.parameters.eyeWidth! / (skin.rigConfig?.eyeWidth ?? 0.186);
    const heightScale = skin.parameters.eyeHeight! / (skin.rigConfig?.eyeHeight ?? 0.412);
    const eyeCatalog = structuredClone(design.expressions);
    for (const pair of eyeCatalog)
      for (const eye of pair) {
        eye.w *= widthScale;
        eye.h *= heightScale;
        eye.lid = resolveEyeComponent(eye, socket);
      }
    const eyes = eyeCatalog[index + 1]!;
    return {
      ...configured,
      eyes,
      character: design.motion,
      eyeCatalog,
      gaze: clampedGaze,
    };
  }
  if (effectiveTemperament) {
    const [baseW, baseH] = TEMPERAMENT_EYE_BASE[effectiveTemperament] ?? [
      0.186, 0.412,
    ];
    const widthScale = skin.parameters.eyeWidth! / baseW;
    const heightScale = skin.parameters.eyeHeight! / baseH;
    const eyeCatalog = temperamentCatalog(
      configured,
      effectiveTemperament,
      widthScale,
      heightScale,
      socket,
    );
    const eyes = eyeCatalog[index + 1]!;
    return {
      ...configured,
      eyes,
      character: effectiveTemperament,
      eyeCatalog,
      gaze: clampedGaze,
    };
  }
  const styled = socket ? softSocketExpression(configured) : configured;
  return { ...styled, gaze: clampedGaze };
}
function configured(skin: Skin, id: (typeof bloubStates)[number]["id"]) {
  return new BotEngine(100, id, profile(skin), expression(skin));
}
interface Prepared {
  skin: Skin;
  first: BotEngine;
  fixed: BotEngine | null;
  offset: number;
}
export function bloubPosition(time: number) {
  const phase =
    time >= 0
      ? time % bloubDuration
      : ((time % bloubDuration) + bloubDuration) % bloubDuration;
  let offset = 0;
  for (const state of bloubStates) {
    if (phase < offset + state.duration)
      return { index: state.index, local: phase - offset, offset };
    offset += state.duration;
  }
  return { index: 0, local: 0, offset: 0 };
}
function selectedState(skin: Skin) {
  for (const key of ["shape", "expression"])
    if (!Number.isInteger(skin.parameters[key]))
      throw new Error(key + " must be an integer");
  const selected = skin.parameters.state!;
  if (!Number.isInteger(selected))
    throw new Error("Bloub state must be an integer");
  return selected;
}
/** Reconstruct sequence context without mutating the prepared state while sampling. */
function playback(
  p: Prepared,
  elapsed: number,
): { engine: BotEngine; local: number } {
  const local = p.offset + elapsed;
  if (p.fixed) return { engine: p.fixed, local };
  if (elapsed < bloubStates[0]!.duration) return { engine: p.first, local };
  const pos = bloubPosition(elapsed),
    current = bloubStates[pos.index]!,
    previous = bloubStates[(pos.index + 13) % 14]!,
    at =
      p.offset +
      Math.floor(elapsed / bloubDuration) * bloubDuration +
      pos.offset;
  const engine = configured(p.skin, previous.id);
  engine.reset(previous.id, at - previous.duration);
  engine.setState(current.id, at);
  return { engine, local };
}
export const bloubRig: Rig = {
  validateDesign:validateBloubDesign,
  mounts: {
    ...headMountCapabilities,
    "hand.left": { kind: "frame", version: 1 },
    "hand.right": { kind: "frame", version: 1 },
  },
  id: "bloub-reference",
  version: 1,
  name: "Bloub reference",
  colors: { body: "#0a0a0c", paper: "#f9f9f9" },
  variants: {
    eyes: ["solid", "socket"],
    temperament: ["classic", "mellow", "spry", "steady"],
    material: BODY_MATERIALS,
    hands: HAND_VARIANTS,
  },
  poseParameters: {
    state: { min: -1, max: SEQUENCE.length - 1, default: -1 },
    expression: { min: -1, max: 17, default: -1 },
  },
  parameters: {
    shape: { min: -1, max: 10, default: -1 },
    bodyWidth: { min: 0.72, max: 1.32, default: 1 },
    bodyHeight: { min: 0.72, max: 1.32, default: 1 },
    pawSize: { min: 0.72, max: 1.32, default: 1 },
    customFace: { min: 0, max: 1, default: 0 },
    eyeWidth: { min: 0.08, max: 0.6, default: 0.186 },
    eyeHeight: { min: 0.1, max: 0.65, default: 0.412 },
    eyeSpacing: { min: 10, max: 32, default: 15.46 },
    faceYaw: { min: -20, max: 20, default: 0 },
    facePitch: { min: -15, max: 15, default: 0 },
    faceRoll: { min: -15, max: 15, default: 0 },
  },
  prepare(skin) {
    const selected = selectedState(skin);
    return {
      skin,
      first: configured(skin, "idle"),
      fixed: selected >= 0 ? configured(skin, bloubStates[selected]!.id) : null,
      offset: 0,
    } satisfies Prepared;
  },
  updateSkin({ skin, previousSkin, prepared, skinTime, restart }) {
    const selected = selectedState(skin),
      p = prepared as Prepared;
    const sameMotionVariants =
      skin.variants?.eyes === previousSkin.variants?.eyes &&
      skin.variants?.temperament === previousSkin.variants?.temperament;
    if (
      !restart &&
      selected === previousSkin.parameters.state &&
      skin.parameters.shape === previousSkin.parameters.shape &&
      skin.parameters.expression === previousSkin.parameters.expression &&
      JSON.stringify(skin.parameters) ===
        JSON.stringify(previousSkin.parameters) &&
      sameMotionVariants &&
      JSON.stringify(skin.design) === JSON.stringify(previousSkin.design)
    )
      return { prepared: p, transition: "rig" };
    const current = playback(p, skinTime);
    const engine = current.engine.fork();
    if (
      skin.parameters.shape !== previousSkin.parameters.shape ||
      skin.parameters.bodyWidth !== previousSkin.parameters.bodyWidth ||
      skin.parameters.bodyHeight !== previousSkin.parameters.bodyHeight ||
      JSON.stringify(skin.design) !== JSON.stringify(previousSkin.design)
    )
      engine.setShape(profile(skin), current.local);
    if (
      JSON.stringify(skin.parameters) !==
      JSON.stringify(previousSkin.parameters) || JSON.stringify(skin.variants) !== JSON.stringify(previousSkin.variants) || JSON.stringify(skin.design)!==JSON.stringify(previousSkin.design)
    )
      engine.setExpression(expression(skin), current.local);
    engine.setState(
      selected < 0 ? "idle" : bloubStates[selected]!.id,
      current.local,
    );
    return {
      prepared: {
        skin,
        first: engine,
        fixed: selected < 0 ? null : engine,
        offset: current.local - (restart ? 0 : skinTime),
      } satisfies Prepared,
      transition: "rig",
    };
  },
  sample({ time, state, skinTime, skin, reducedMotion, prepared }) {
    if (reducedMotion) {
      const selected = selectedState(skin),
        chosen = bloubStates[Math.max(0, selected)]!;
      const sampled = configured(skin, chosen.id).sample(chosen.posterTime);
      const cueShapes = renderActionCue(
        chosen.id,
        chosen.posterTime,
        chosen.duration,
        skin.colors.body!,
        skin.colors.paper!,
        skin.parameters.bodyWidth ?? 1,
        skin.parameters.bodyHeight ?? 1,
        sampled.mounts,
      );
      const fx = renderActionFx(
        chosen.id,
        chosen.posterTime,
        chosen.duration,
        skin.colors.paper!,
        skin.parameters.bodyWidth ?? 1,
        skin.parameters.bodyHeight ?? 1,
        sampled.mounts,
      );
      const limbShapes = renderPawsMount({
        enabled: skin.variants?.hands === "paws",
        pawSize: skin.parameters.pawSize ?? 1,
        material: (skin.variants?.material as BodyMaterial | undefined) ?? "matte",
        time: chosen.posterTime,
        stateId: chosen.id,
        bodyPath: sampled.bodyPath,
        bodyAlpha: sampled.bodyAlpha,
        ink: skin.colors.body!,
        paper: skin.colors.paper!,
        mounts: sampled.mounts,
        bodyWidth: skin.parameters.bodyWidth ?? 1,
        bodyHeight: skin.parameters.bodyHeight ?? 1,
        petting: 0,
        sleepiness: chosen.id === "doze-nod" ? 1 : 0,
        audio: { level: 0, pulse: 0 },
        speaking: false,
        drag: { x: 0, y: 0 },
        reactionElapsed: -1,
        reducedMotion: true,
        input: state.input,
        handGuide: state.handGuide,
      });
      return bloubFrame(
        sampled,
        skin.colors.body!,
        skin.colors.paper!,
        skin.variants?.eyes === "socket" ? "socket" : "solid",
        cueShapes,
        fx,
        (skin.variants?.material as BodyMaterial | undefined) ?? "matte",
        limbShapes,
      );
    }
    const intentStateId =
      state.intent && state.intent !== "idle"
        ? INTENT_TO_BLOUB_STATE[state.intent]
        : undefined;
    const intentState = intentStateId
      ? bloubStates.find((s) => s.id === intentStateId)
      : undefined;
    const { engine, local } = intentState
      ? {
          engine: configured(
            {
              ...skin,
              parameters: { ...skin.parameters, state: intentState.index },
            },
            intentState.id,
          ),
          local: state.intentElapsed,
        }
      : playback(prepared as Prepared, skinTime);
    const selected = selectedState(skin);
    const chosen = intentState ?? (selected >= 0 ? bloubStates[selected] : undefined);
    const speaking = state.intent === "speaking";
    const effAudioLevel = speaking
      ? Math.max(state.audio.level, 0.28 + 0.22 * Math.sin(time * 9.5) ** 2)
      : state.audio.level;
    const sampled = engine.sample(local, {
      look: state.look,
      attention: state.attention,
      pressed: state.pressed,
      reaction: time - state.reactionAt,
      click: state.click,
      petting: state.petting,
      pettingX: state.pettingPoint?.x ?? 0,
      sleepiness: state.sleepiness,
      audioLevel: effAudioLevel,
      audioPulse: state.audio.pulse,
    });
    const cueShapes = [
      ...(chosen
        ? renderActionCue(
            chosen.id,
            local,
            chosen.duration,
            skin.colors.body!,
            skin.colors.paper!,
            skin.parameters.bodyWidth ?? 1,
            skin.parameters.bodyHeight ?? 1,
            sampled.mounts,
          )
        : []),
      ...renderCompanionLifeCues({
        time,
        petting: state.petting,
        sleepiness: state.sleepiness,
        speaking,
        audio: state.audio,
        ink: skin.colors.body!,
        paper: skin.colors.paper!,
        mounts: sampled.mounts,
        bodyWidth: skin.parameters.bodyWidth ?? 1,
        bodyHeight: skin.parameters.bodyHeight ?? 1,
        suppressDozeZ: chosen?.id === "doze-nod",
      }),
    ];
    const fx = chosen
      ? renderActionFx(
          chosen.id,
          local,
          chosen.duration,
          skin.colors.paper!,
          skin.parameters.bodyWidth ?? 1,
          skin.parameters.bodyHeight ?? 1,
          sampled.mounts,
        )
      : undefined;
    const limbShapes = renderPawsMount({
      enabled: skin.variants?.hands === "paws",
      pawSize: skin.parameters.pawSize ?? 1,
      material: (skin.variants?.material as BodyMaterial | undefined) ?? "matte",
      time: local,
      stateId: chosen?.id,
      bodyPath: sampled.bodyPath,
      bodyAlpha: sampled.bodyAlpha,
      ink: skin.colors.body!,
      paper: skin.colors.paper!,
      mounts: sampled.mounts,
      bodyWidth: skin.parameters.bodyWidth ?? 1,
      bodyHeight: skin.parameters.bodyHeight ?? 1,
      petting: state.petting,
      sleepiness: state.sleepiness,
      audio: state.audio,
      speaking,
      intent: state.intent,
      drag: state.drag,
      reactionElapsed: time - state.reactionAt,
      reducedMotion: false,
      input: state.input,
      handGuide: state.handGuide,
    });
    return bloubFrame(
      sampled,
      skin.colors.body!,
      skin.colors.paper!,
      skin.variants?.eyes === "socket" ? "socket" : "solid",
      cueShapes,
      fx,
      (skin.variants?.material as BodyMaterial | undefined) ?? "matte",
      limbShapes,
    );
  },
};

import { defineSkin, type SkinInput } from "@mofli/core";
export const defineBloubSkin = (input: SkinInput) =>
  defineSkin(bloubRig, input);
export type { Skin, SkinInput, PetDefinition } from "@mofli/core";
