import { ClickTracker, type ClickReaction, type ClickHit, type HitArea } from './clicks.js';
export type { ClickReaction, ClickHit, HitArea } from './clicks.js';
export {defineResourcePack,collectResourcePacks,type ResourcePack} from './resource-pack.js';
import {
  DEFAULT_SURFACE_PARAMS,
  resolveSurfaceParams,
  sampleSurfaceGradientColor,
  validateSkinSurfaceStyle,
  sanitizeSkinSurfaceStyle,
  type SurfaceGradientKind,
  type SurfaceGradientStop,
  type SurfaceGradient,
  type SurfaceParams,
  type ResolvedSurfaceParams,
  type SkinSurfaceStyle,
} from "./surface-style.js";
export {
  DEFAULT_SURFACE_PARAMS,
  resolveSurfaceParams,
  sampleSurfaceGradientColor,
  validateSkinSurfaceStyle,
  sanitizeSkinSurfaceStyle,
  type SurfaceGradientKind,
  type SurfaceGradientStop,
  type SurfaceGradient,
  type SurfaceParams,
  type ResolvedSurfaceParams,
  type SkinSurfaceStyle,
};
import {
  FACE_MOODS,
  NEUTRAL_FACE_TELEMETRY,
  type FaceMood,
  type FaceTelemetry,
  type NativeEyeRef,
} from "./face.js";
export {
  FACE_MOODS,
  NEUTRAL_FACE_TELEMETRY,
  type FaceMood,
  type FaceTelemetry,
  type NativeEyeRef,
};
import {
  SCENE_SIGNAL_NAMES,
  CUSTOM_SIGNAL_NAME_RE,
  validateSceneValue,
  validateSceneChannels,
  isSceneColorMixValue,
  validateSceneColorMixValue,
  mixHexColors,
  type SceneSignalName,
  type SceneSignalRef,
  type SceneRuntimeSignals,
  type SceneValue,
  type SceneColorMixValue,
  type SceneChannelValue,
  type SceneChannels,
  type SceneColorPalette,
} from "./scene-values.js";
export {
  SCENE_SIGNAL_NAMES,
  CUSTOM_SIGNAL_NAME_RE,
  validateSceneValue,
  validateSceneChannels,
  isSceneColorMixValue,
  validateSceneColorMixValue,
  mixHexColors,
  type SceneSignalName,
  type SceneSignalRef,
  type SceneRuntimeSignals,
  type SceneValue,
  type SceneColorMixValue,
  type SceneChannelValue,
  type SceneChannels,
  type SceneColorPalette,
};
export type {AttachmentSolid,AttachmentFace} from './attachment-solids.js';
export {
  defineAttachment,
  defineDeclarativeAttachment,
  validateDeclarativeAttachment,
  renderAttachmentScene,
  attachmentSceneBuilder,
  solveBoneChainRibbon,
  type AttachmentDefinition,
  type DeclarativeAttachmentData,
  type AttachmentScene,
  type AttachmentNode,
  type AttachmentNodeAttrs,
  type AttachmentNodeGradient,
  type AttachmentChainGeometry,
  type AttachmentPoint,
  type AttachmentMotion,
  type AttachmentMesh,
  type AttachmentGeometry,
  type AttachmentSceneInput,
  type EyeNodeRole,
  type EyeRigConfig,
} from "./attachment-scene.js";
export {
  PetRegistry,
  type PetConfig,
  type AttachmentRef,
  type CreatureBundle,
} from "./pet-config.js";
export {
  MOFLI_JSON_SCHEMAS,
  sanitizeSurfaceMarkings,
  sanitizeDeclarativeAttachment,
  sanitizeCreatureBundle,
  buildAiAuthoringPrompt,
  describeCreature,
  applyBundlePatch,
  buildAiPatchPrompt,
  type CreatureSummary,
  type CreatureBundlePatch,
  type ApplyBundlePatchResult,
} from "./ai-schema.js";
export {
  WardrobeController,
  type WardrobeTransitionStyle,
  type WardrobeTransitionOptions,
} from "./wardrobe.js";
import {
  BodyPhysicsTracker,
  NEUTRAL_BODY_PHYSICS,
  type PhysicsImpulse,
  type BodyMotionSignal,
  type BodyLocomotionSignal,
  type HopSignal,
  type LocomotionPhase,
  type BodyContactSignal,
  type BodyPhysicsState,
} from "./physics.js";
export {
  BodyPhysicsTracker,
  NEUTRAL_BODY_PHYSICS,
  type PhysicsImpulse,
  type BodyMotionSignal,
  type BodyLocomotionSignal,
  type HopSignal,
  type LocomotionPhase,
  type BodyContactSignal,
  type BodyPhysicsState,
};
export {
  createIdleGlanceState,
  stepIdleGlance,
  layoutPetGroup,
  stepPetGroup,
  type IdleGlancePeer,
  type PetCrowdGazeState,
  type PetCrowdBody,
  type PetCrowdBounds,
  type PetCrowdCollisionEvent,
  type PetCrowdWallBounceEvent,
  type PetCrowdEyeContactEvent,
  type PetCrowdGazeTarget,
  type PetCrowdStepResult,
} from "./crowd.js";
import { CueTracker, CUE_KINDS, type CueKind, type CueSignal } from "./cues.js";
export { CueTracker, CUE_KINDS, type CueKind, type CueSignal };
export {
  SequencePlayer,
  validateSequence,
  type SequenceStep,
  type PetSequence,
  type SequenceEndEvent,
} from "./sequence.js";
export {headMounts,headMountCapabilities,type HeadMountInput} from "./mount-space.js";
import { SecondaryMotionSolver } from './springs.js';
export {Spring1D,Spring2D,SecondaryMotionSolver,ZERO_DYNAMICS,type SpringConfig,type MountDynamics,type MountDynamicsMap} from './springs.js';
export {PettingDetector,type PettingSample} from './petting.js';
import {
  InputActivityTracker,
  IDLE_INPUT_ACTIVITY,
  type InputActivityState,
  type FloatingKeyState,
  type InputHandSide,
  type KeyAccent,
  type PointerButton,
  type HandActivityMode,
  type HandActivityState,
  type HandZoneTarget,
  type HandPoseGuide,
  type KeyInputSignal,
  type PointerInputSignal,
} from './activity.js';
export {
  InputActivityTracker,
  IDLE_INPUT_ACTIVITY,
  type InputActivityState,
  type FloatingKeyState,
  type InputHandSide,
  type KeyAccent,
  type PointerButton,
  type HandActivityMode,
  type HandActivityState,
  type HandZoneTarget,
  type HandPoseGuide,
  type KeyInputSignal,
  type PointerInputSignal,
};
import {
  PropStateTracker,
  IDLE_PROP_STATE,
  NEUTRAL_PROP_REACTION,
  resolvePropStates,
  resolvePropReaction,
  mergeHandGuide,
  validatePropStateId,
  type PropFaceCue,
  type PropHandPattern,
  type PropPetReaction,
  type PropStateSpec,
  type PropStateSignal,
  type PropStateSnapshot,
  type ResolvedPropReaction,
} from "./prop-state.js";
export {
  PropStateTracker,
  IDLE_PROP_STATE,
  NEUTRAL_PROP_REACTION,
  resolvePropStates,
  resolvePropReaction,
  mergeHandGuide,
  validatePropStateId,
  type PropFaceCue,
  type PropHandPattern,
  type PropPetReaction,
  type PropStateSpec,
  type PropStateSignal,
  type PropStateSnapshot,
  type ResolvedPropReaction,
};
export {AGENT_STATES,agentStateProfile,createAgentAdapter,type AgentState,type AgentStateProfile,type AgentPetTarget,type AgentAdapter} from './agent.js';
import {
  composeAttachments,
  contourMounts,
  resolveAttachmentColor,
  resolveHandGuide,
  type MountFrame,
  type MountFrames,
  type Attachment,
  type AttachmentInstance,
  type AttachmentHitBox,
  type AttachmentHitTarget,
  type AttachmentGradientResource,
  type VolumeMount,
  type AttachmentContext,
  type AttachmentPalette,
} from "./attachments.js";
export {
  composeAttachments,
  contourMounts,
  resolveAttachmentColor,
  resolveHandGuide,
  type MountFrame,
  type MountFrames,
  type Attachment,
  type AttachmentInstance,
  type AttachmentHitBox,
  type AttachmentHitTarget,
  type AttachmentGradientResource,
  type VolumeMount,
  type AttachmentContext,
  type AttachmentPalette,
};
import type { SvgResource } from "./resources.js";
export type { SvgResource } from "./resources.js";
import type { Affine2D, Vec3 } from "./bindings.js";
export {
  bindPlane,
  bindEllipsoid,
  compose2D,
  transformPoint,
  solveJointChain,
  identity2D,
  type Affine2D,
  type Vec3,
  type SurfaceBinding,
  type SurfacePose,
  type Joint,
  type JointPose,
} from "./bindings.js";
import { blendFrames } from "./transition.js";
import {
  BehaviorMixer,
  evaluateBehaviorEasing,
  sampleBehavior,
  validateBehavior,
  greeting,
  celebration,
  type Behavior,
  type BehaviorBlendMode,
  type BehaviorEasing,
  type BehaviorLayerInfo,
  type BehaviorLayerOptions,
  type BehaviorLayerSnapshot,
  type BehaviorLoopMode,
  type Keyframe,
} from "./behavior.js";
export { RigRegistry } from "./registry.js";
export {
  BehaviorMixer,
  evaluateBehaviorEasing,
  validateBehavior,
  sampleBehavior,
  greeting,
  celebration,
  type Behavior,
  type BehaviorBlendMode,
  type BehaviorEasing,
  type BehaviorLayerInfo,
  type BehaviorLayerOptions,
  type BehaviorLayerSnapshot,
  type BehaviorLoopMode,
  type Keyframe,
};
export { blendFrames } from "./transition.js";
/** Pure, framework- and DOM-independent protocol. Coordinates use a 320 × 320 canvas. */
export const protocolVersion = 1 as const;
export type Point = { x: number; y: number };
export type Activity = "idle" | "working" | "waiting" | "success";
export type Mood = "calm" | "curious" | "happy";
export type SemanticIntent =
  | "idle"
  | "thinking"
  | "working"
  | "speaking"
  | "success"
  | "alert"
  | "sleep"
  | "happy"
  | "curious"
  | "startled";
export const SEMANTIC_INTENTS: readonly SemanticIntent[] = [
  "idle",
  "thinking",
  "working",
  "speaking",
  "success",
  "alert",
  "sleep",
  "happy",
  "curious",
  "startled",
] as const;
export interface AudioSignal {
  /** Normalized loudness envelope in [0, 1]. */
  level: number;
  /** Normalized speech/beat transient pulse in [0, 1]. */
  pulse: number;
}
export interface SurfaceMark {
  id: string;
  slot: string;
  color: string;
  opacity: number;
  points: Point[];
  /** Render as a closed filled decal ("fill", default for >=3 points) or open rounded brushstroke ("stroke"). */
  mode?: "fill" | "stroke";
  /** Normalized stroke width in [0.01, 0.4] when mode === "stroke" (default 0.08). */
  width?: number;
}
export interface Skin {
  design?: unknown;
  version: 1;
  id: string;
  name: string;
  rig: string;
  colors: Record<string, string>;
  /** Default geometry chosen by this skin. Runtime pose is never stored here. */
  variants?: Record<string, string>;
  /** Optional multi-color body gradient and parametric surface material tuning. */
  surface?: SkinSurfaceStyle;
  markings?: SurfaceMark[];
  rigConfig?: RigConfig;
}
/** Validated geometry values, independent of appearance and playback. */
export type RigConfig = Record<string, number>;
export type RigPose = Record<string, number>;
/** Resolved input for rig adapters; never a serializable skin. */
export interface RigBinding extends Skin {
  parameters: Record<string, number>;
}
export interface Character {
  skin: Skin;
  rigConfig: RigConfig;
  pose: RigPose;
}
export interface PetState {
  attention: number;
  activity: Activity;
  mood: Mood;
  look: Point;
  drag: Point;
  pressed: boolean;
  reactionAt: number;
  click?: ClickReaction;
  /** Smooth petting comfort intensity (0..1) from continuous stroking. */
  petting: number;
  /** Optional normalized head-local point where the pet is being stroked. */
  pettingPoint?: Point;
  /** Smooth sleepiness (0..1) from idle-to-doze rhythm or explicit sleep intent. */
  sleepiness: number;
  /** Active high-level semantic intent, if any. */
  intent?: SemanticIntent;
  /** Timestamp when the active intent started. */
  intentAt: number;
  /** Elapsed seconds since the active intent started (0 when no intent). */
  intentElapsed: number;
  /** Real-time normalized voice/audio signal (0..1). */
  audio: AudioSignal;
  /** Optional privacy-safe real-time input activity kinematics (keys, external pointer, privacy shield). */
  input?: InputActivityState;
  /** Optional declarative hand placement guide from the active interactive prop. */
  handGuide?: HandPoseGuide;
  /** Optional active interactive prop state driven by downstream host/scene logic. */
  propState?: PropStateSnapshot;
  /** Optional smoothly blended rig embodiment channels resolved from the active prop state. */
  propReaction?: ResolvedPropReaction;
  /** Optional whole-body 2nd-order physics impulse & host motion inertia offset/squash. */
  bodyPhysics?: BodyPhysicsState;
  /** Optional host-defined numeric signal channels (bound in scenes as `{ signal: "custom.<name>" }`). */
  customSignals?: Readonly<Record<string, number>>;
}
export interface Shape {
  mask?: string;
  /** Optional instance-local clipPath resource id (must reference a kind="clipPath" resource). */
  clipPath?: string;
  paint?: { fill?: string; stroke?: string };
  /** Opt out of host body GPU surface shading (e.g. hard-surface desk props). */
  surface?: "auto" | "none";
  /** Typed local-to-scene transform. Raw SVG transform strings are not accepted. */
  transform?: Affine2D;
  id: string;
  kind: "path" | "ellipse" | "rect" | "line";
  attrs: Record<string, string | number>;
}
export type SurfaceMaterialKind =
  | "fluffy"
  | "felt"
  | "velvet"
  | "clay"
  | "vinyl"
  | "ceramic"
  | "paper";
export interface SurfaceEye {
  x: number;
  y: number;
  rx: number;
  ry: number;
  alpha: number;
}
/** Pure declarative GPU surface material descriptor (framework- and DOM-independent). */
export interface SurfaceMaterial {
  kind: SurfaceMaterialKind;
  color: string;
  paper: string;
  alpha: number;
  contour: readonly Point[];
  center: Point;
  radii: Point;
  /** Orthonormal head basis in screen space (+x right, +y down, +z toward viewer). */
  basis: { right: Vec3; down: Vec3; forward: Vec3 };
  eyes: readonly SurfaceEye[];
  replaceShapeId: string;
  paperShapeId?: string;
  /** Mask id identifying body-surface decal attachments to dye directly into the material. */
  decalMaskId?: string;
  /** Optional multi-color gradient painted across the 3D body surface. */
  gradient?: SurfaceGradient;
  /** Optional parametric tuning for detail, fluffiness, sheen, shading, and outline. */
  params?: SurfaceParams;
}
export interface Frame {
  hitArea?: HitArea;
  /** ViewBox-space interactive hit bounds for worn attachments that declare hitArea. */
  attachmentHits?: import("./attachments.js").AttachmentHitTarget[];
  mounts?: import("./attachments.js").MountFrames;
  slots?: Record<string,number>;
  slotMasks?: Record<string,string>;
  palette?: { ink: string; paper: string };
  resources?: SvgResource[];
  surface?: SurfaceMaterial;
  /** Optional privacy-safe real-time input activity state forwarded to reactive attachments. */
  input?: Readonly<InputActivityState>;
  /** Optional real-time voice/audio loudness & pulse forwarded to reactive attachments (e.g. desk mic, synth). */
  audio?: Readonly<AudioSignal>;
  /** Optional active interactive prop state forwarded to reactive attachments. */
  propState?: Readonly<PropStateSnapshot>;
  /** Optional standardized real-time facial/eye telemetry emitted by the rig for custom eyes & reactive attachments. */
  face?: Readonly<FaceTelemetry>;
  /** Optional declarative reference to rig-rendered native eyes so eye-replacing attachments can suppress them cleanly. */
  nativeEyes?: NativeEyeRef;
  /** Optional host-defined numeric signal channels forwarded to reactive attachments. */
  customSignals?: Readonly<Record<string, number>>;
  viewBox?: { x: number; y: number; width: number; height: number };
  shapes: Shape[];
  anchors: Point[];
  bounds: { x: number; y: number; width: number; height: number };
}
export interface Rig {
  validateDesign?(value:unknown):unknown;
  mounts?: Record<string,{kind:"frame";version:1}>;
  id: string;
  version: 1;
  name: string;
  parameters: Record<string, { min: number; max: number; default: number }>;
  colors: Record<string, string>;
  /** Expensive initial binding belongs here, never in sample. */
  variants?: Record<string, readonly string[]>;
  surfaces?: Record<string, { description: string }>;
  poseParameters?: Rig["parameters"];
  prepare?(skin: RigBinding): unknown;
  /** Resolved appearance/config/pose update. Return fresh state; do not mutate the previous binding. */
  updateSkin?(input: {
    skin: RigBinding;
    previousSkin: RigBinding;
    prepared: unknown;
    time: number;
    skinTime: number;
    restart: boolean;
  }): { prepared: unknown; transition: "rig" | "frame" };
  channels?: Record<string, { min: number; max: number; default: number }>;
  sample(input: {
    time: number;
    /** Elapsed time since the latest accepted skin; useful for rig-local sequences. */
    skinTime: number;
    state: Readonly<PetState>;
    skin: RigBinding;
    reducedMotion: boolean;
    motion: Readonly<Record<string, number>>;
    prepared?: unknown;
  }): Frame;
}
export const clamp = (v: number, min = -1, max = 1) =>
  Math.max(min, Math.min(max, v));
export function validateSkin(value: unknown, rig: Rig): Skin {
  const obj = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === "object" && !Array.isArray(v);
  if (!obj(value)) throw new Error("Skin must be an object");
  const allowed = [
    "version",
    "id",
    "name",
    "rig",
    "colors",
    "rigConfig",
    "markings",
    "variants",
    "surface",
    "design",
  ];
  if (Object.keys(value).some((k) => !allowed.includes(k)))
    throw new Error("Unknown skin field");
  if (value.version !== 1 || value.rig !== rig.id)
    throw new Error("Incompatible skin version or rig");
  if (
    typeof value.id !== "string" ||
    !/^[a-z0-9][a-z0-9-]{0,63}$/.test(value.id)
  )
    throw new Error("Invalid skin id");
  if (
    typeof value.name !== "string" ||
    !value.name.trim() ||
    value.name.length > 80
  )
    throw new Error("Invalid skin name");
  if (!obj(value.colors)) throw new Error("Colors must be an object");
  const colors: Record<string, string> = {};
  for (const key of Object.keys(value.colors))
    if (!Object.hasOwn(rig.colors, key))
      throw new Error(`Unknown color: ${key}`);
  for (const [key, fallback] of Object.entries(rig.colors)) {
    const color = Object.hasOwn(value.colors, key)
      ? value.colors[key]
      : fallback;
    if (typeof color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(color))
      throw new Error(`Invalid color: ${key}`);
    colors[key] = color;
  }
  return {
    ...(value.design!==undefined?{design:rig.validateDesign?rig.validateDesign(value.design):(()=>{throw new Error("Rig does not support design data")})()}:{}),
    version: 1,
    id: value.id,
    name: value.name,
    rig: rig.id,
    colors,
    ...(value.variants !== undefined
      ? { variants: validateVariants(value.variants, rig) }
      : {}),
    ...(value.surface !== undefined
      ? { surface: validateSkinSurfaceStyle(value.surface) }
      : {}),
    rigConfig: validateRigConfig(value.rigConfig ?? {}, rig),
    ...(value.markings !== undefined
      ? { markings: validateMarkings(value.markings, rig) }
      : {}),
  };
}
/** Surface-local polygon data only: rigs own projection, masks and state visibility. */
export function validateVariants(
  value: unknown,
  rig: Rig,
): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid appearance variants");
  for (const [key, v] of Object.entries(value))
    if (
      !Object.hasOwn(rig.variants ?? {}, key) ||
      typeof v !== "string" ||
      !rig.variants![key]!.includes(v)
    )
      throw new Error("Unsupported appearance variant");
  return structuredClone(value) as Record<string, string>;
}
export function validateMarkings(value: unknown, rig: Rig): SurfaceMark[] {
  if (!Array.isArray(value) || value.length > 8)
    throw new Error("At most 8 surface markings");
  const ids = new Set<string>();
  return value.map((mark) => {
    if (
      !mark ||
      typeof mark !== "object" ||
      Object.keys(mark).some(
        (k) =>
          !["id", "slot", "color", "opacity", "points", "mode", "width"].includes(
            k,
          ),
      )
    )
      throw new Error("Invalid marking");
    if (
      typeof mark.id !== "string" ||
      !/^[a-z0-9-]{1,32}$/.test(mark.id) ||
      ids.has(mark.id)
    )
      throw new Error("Invalid marking id");
    ids.add(mark.id);
    if (!Object.hasOwn(rig.surfaces ?? {}, mark.slot))
      throw new Error("Unsupported surface slot");
    if (typeof mark.color !== "string" || !/^#[a-f0-9]{6}$/i.test(mark.color))
      throw new Error("Invalid marking color");
    if (
      typeof mark.opacity !== "number" ||
      !Number.isFinite(mark.opacity) ||
      mark.opacity < 0 ||
      mark.opacity > 1
    )
      throw new Error("Invalid marking opacity");
    if (
      mark.mode !== undefined &&
      mark.mode !== "fill" &&
      mark.mode !== "stroke"
    )
      throw new Error("Invalid marking mode");
    if (
      mark.width !== undefined &&
      (typeof mark.width !== "number" ||
        !Number.isFinite(mark.width) ||
        mark.width < 0.01 ||
        mark.width > 0.4)
    )
      throw new Error("Invalid marking width");
    if (
      !Array.isArray(mark.points) ||
      mark.points.length < 2 ||
      mark.points.length > 128
    )
      throw new Error("Marking needs 2–128 boundary points");
    for (const p of mark.points)
      if (
        !p ||
        Object.keys(p).some((k) => k !== "x" && k !== "y") ||
        ![p.x, p.y].every(
          (v) =>
            typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1,
        )
      )
        throw new Error("Marking points must be in the local unit square");
    return structuredClone(mark) as SurfaceMark;
  });
}
export function validateValues(
  value: unknown,
  rules: Rig["parameters"],
): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Configuration must be an object");
  const data = value as Record<string, unknown>;
  for (const key of Object.keys(data))
    if (!Object.hasOwn(rules, key))
      throw new Error(`Unknown parameter: ${key}`);
  return Object.fromEntries(
    Object.entries(rules).map(([key, rule]) => {
      const v = Object.hasOwn(data, key) ? data[key] : rule.default;
      if (
        typeof v !== "number" ||
        !Number.isFinite(v) ||
        v < rule.min ||
        v > rule.max
      )
        throw new Error(`Invalid parameter: ${key}`);
      return [key, v];
    }),
  );
}
export const validateRigConfig = (value: unknown, rig: Rig): RigConfig =>
  validateValues(value, rig.parameters);
export const validateRigPose = (value: unknown, rig: Rig): RigPose =>
  validateValues(value, rig.poseParameters ?? {});
export type PetEvent =
  | { type: "activity"; value: Activity }
  | { type: "mood"; value: Mood }
  | { type: "look" | "drag"; value: Point }
  | { type: "press"; value: boolean }
  | { type: "tap"; hit?: ClickHit; at?: number; choice?: number }
  | { type: "hover"; value: boolean }
  | { type: "pet"; intensity: number; point?: Point }
  | { type: "react"; intent: SemanticIntent; duration?: number }
  | { type: "audio"; level: number; pulse?: number }
  | {
      type: "input.key";
      hand: InputHandSide;
      pos?: Point;
      accent?: KeyAccent;
      pressed?: boolean;
      label?: string;
    }
  | {
      type: "input.pointer";
      point: Point;
      button?: PointerButton;
      pressed?: boolean;
      scroll?: number;
    }
  | { type: "privacy"; active: boolean }
  | {
      type: "prop.state";
      state: string;
      intensity?: number;
      tempo?: number;
      duration?: number;
    }
  | {
      type: "physics.impulse";
      x?: number;
      y?: number;
      spin?: number;
      squash?: number;
    }
  | {
      type: "physics.motion";
      vx: number;
      vy: number;
      angular?: number;
    }
  | {
      type: "physics.locomotion";
      locomotion: BodyLocomotionSignal | null;
    }
  | {
      type: "physics.hop";
      hop: HopSignal;
    }
  | {
      type: "physics.contact";
      contact: BodyContactSignal | null;
    }
  | {
      type: "physics.contacts";
      contacts: readonly BodyContactSignal[];
    }
  | {
      type: "cue.emit";
      cue: CueSignal;
    }
  | {
      type: "signal.set";
      name: string;
      value: number;
    }
  | {
      type: "signal.clear";
      name?: string;
    }
  | { type: "wake" };
export interface EngineOptions {
  transitionDuration?: number;
  rigConfig?: RigConfig;
  pose?: RigPose;
  /** Seconds of inactivity before gently dozing off. 0 (default) keeps raw PetEngine deterministic. */
  idleDozeAfter?: number;
}
/** Pure JSON-serializable runtime snapshot of PetEngine state for deterministic save/restore/replay. */
export interface PetEngineSnapshot {
  version: 1;
  rigId: string;
  skin: Skin;
  rigConfig: RigConfig;
  pose: RigPose;
  skinAt: number;
  duration: number;
  idleDozeAfter: number;
  lastActiveAt: number;
  lastEventTime: number;
  state: PetState;
  attention: { from: number; target: number; at: number };
  gaze: { from: Point; at: number };
  pettingPeak: number;
  pettingAt: number;
  activeIntent: { name: SemanticIntent; at: number; duration?: number } | null;
  audioSample: AudioSignal;
  audioAt: number;
  action: { clip: Behavior; at: number } | null;
  layers: BehaviorLayerSnapshot[];
  customSignals: Record<string, number>;
  handGuide?: HandPoseGuide;
  transition: { from: Frame; at: number } | null;
  clicks: ReturnType<ClickTracker["snapshot"]>;
  activity: ReturnType<InputActivityTracker["snapshot"]>;
  propState: ReturnType<PropStateTracker["snapshot"]>;
  bodyPhysics: ReturnType<BodyPhysicsTracker["snapshot"]>;
  cues: ReturnType<CueTracker["snapshot"]>;
}
const MAX_CUSTOM_SIGNALS = 64;
function normalizeCustomSignalName(raw: string): string {
  if (typeof raw !== "string") throw new Error("Custom signal name must be a string");
  const name = raw.startsWith("custom.") ? raw.slice(7) : raw;
  if (!CUSTOM_SIGNAL_NAME_RE.test(name)) {
    throw new Error(`Invalid custom signal name: ${raw}`);
  }
  return name;
}
export class PetEngine {
  private clicks = new ClickTracker();
  private attention = { from: 0, target: 0, at: 0 };
  private attentionAt(time: number) {
    const u = clamp((time - this.attention.at) / 0.24, 0, 1);
    return (
      this.attention.from +
      (this.attention.target - this.attention.from) * (1 - (1 - u) ** 3)
    );
  }
  private focus(value: boolean, time: number) {
    const target = Number(value);
    if (target !== this.attention.target)
      this.attention = { from: this.attentionAt(time), target, at: time };
  }
  private transition: { from: Frame; at: number } | null = null;
  private lastEventTime = 0;
  private gaze = { from: { x: 0, y: 0 }, at: -1 };
  private lookAt(time: number) {
    const u = clamp((time - this.gaze.at) / 0.14, 0, 1),
      k = 1 - (1 - u) ** 3;
    return {
      x: this.gaze.from.x + (this.state.look.x - this.gaze.from.x) * k,
      y: this.gaze.from.y + (this.state.look.y - this.gaze.from.y) * k,
    };
  }
  private duration: number;
  private action: { clip: Behavior; at: number } | null = null;
  private behaviorMixer = new BehaviorMixer();
  private customSignals: Record<string, number> = {};
  private assertTime(time: number) {
    if (!Number.isFinite(time) || time < 0)
      throw new Error("Time must be finite and non-negative");
    if (time < this.lastEventTime)
      throw new Error("Events must use monotonic timestamps");
  }
  private begin(time: number) {
    this.assertTime(time);
    this.transition = { from: this.sampleBase(time), at: time };
    this.lastEventTime = time;
  }
  play(value: unknown, time: number): boolean {
    this.assertTime(time);
    const clip = validateBehavior(value, this.rig);
    if (this.state.pressed) return false;
    if (
      this.action &&
      !this.action.clip.loop &&
      time < this.action.at + this.action.clip.duration &&
      clip.priority < this.action.clip.priority
    )
      return false;
    this.begin(time);
    this.action = { clip, at: time };
    return true;
  }
  stop(time: number) {
    this.begin(time);
    this.action = null;
  }
  /** Play a behavior on a named multi-track mixer layer (supports looping, pingpong, weight, fade, and additive blending). */
  playLayer(
    value: unknown,
    time: number,
    options?: BehaviorLayerOptions,
  ): string {
    this.assertTime(time);
    const id = this.behaviorMixer.play(value, time, this.rig, options);
    this.lastEventTime = time;
    return id;
  }
  /** Smoothly fade out and stop a named behavior mixer layer. */
  stopLayer(id: string, time: number, fadeOut?: number): boolean {
    this.assertTime(time);
    const ok = this.behaviorMixer.stop(id, time, fadeOut);
    this.lastEventTime = time;
    return ok;
  }
  /** Stop all active behavior mixer layers (optionally with a smooth fade-out duration). */
  stopAllLayers(time: number, fadeOut = 0) {
    this.assertTime(time);
    this.behaviorMixer.stopAll(time, fadeOut);
    this.lastEventTime = time;
  }
  /** Smoothly ramp a named behavior mixer layer's blend weight to [0, 1]. */
  setLayerWeight(
    id: string,
    weight: number,
    time: number,
    rampSec = 0,
  ): boolean {
    this.assertTime(time);
    const ok = this.behaviorMixer.setWeight(id, weight, time, rampSec);
    this.lastEventTime = time;
    return ok;
  }
  /** Inspect active behavior mixer layers and their effective weights at `time`. */
  getLayers(time?: number): BehaviorLayerInfo[] {
    return this.behaviorMixer.getLayers(time);
  }
  /** Set a host-defined numeric signal channel exposed to declarative scenes as `{ signal: "custom.<name>" }`. */
  setSignal(name: string, value: number) {
    const key = normalizeCustomSignalName(name);
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`Custom signal value must be finite: ${name}`);
    }
    if (
      !Object.hasOwn(this.customSignals, key) &&
      Object.keys(this.customSignals).length >= MAX_CUSTOM_SIGNALS
    ) {
      throw new Error(`At most ${MAX_CUSTOM_SIGNALS} custom signals are supported`);
    }
    this.customSignals[key] = value;
  }
  /** Remove a single host-defined custom signal channel. */
  clearSignal(name: string) {
    const key = normalizeCustomSignalName(name);
    delete this.customSignals[key];
  }
  /** Clear all host-defined custom signal channels. */
  clearSignals() {
    this.customSignals = {};
  }
  /** Read a single host-defined custom signal channel value, if set. */
  getSignal(name: string): number | undefined {
    const key = normalizeCustomSignalName(name);
    return this.customSignals[key];
  }
  /** Read a shallow copy of all host-defined custom signal channels. */
  getSignals(): Record<string, number> {
    return { ...this.customSignals };
  }
  private state: PetState = {
    attention: 0,
    activity: "idle",
    mood: "calm",
    look: { x: 0, y: 0 },
    drag: { x: 0, y: 0 },
    pressed: false,
    reactionAt: -100,
    petting: 0,
    sleepiness: 0,
    intentAt: -100,
    intentElapsed: 0,
    audio: { level: 0, pulse: 0 },
  };
  private idleDozeAfter = 0;
  private lastActiveAt = 0;
  private pettingPeak = 0;
  private pettingAt = -100;
  private activeIntent: { name: SemanticIntent; at: number; duration?: number } | null = null;
  private audioSample: AudioSignal = { level: 0, pulse: 0 };
  private audioAt = -100;
  private activityTracker = new InputActivityTracker();
  private propStateTracker = new PropStateTracker();
  private bodyPhysicsTracker = new BodyPhysicsTracker();
  private cueTracker = new CueTracker();
  private handGuide: HandPoseGuide | undefined;
  private pettingAtTime(time: number): number {
    if (this.pettingPeak <= 0 || time < this.pettingAt) return 0;
    const v = this.pettingPeak * Math.exp(-(time - this.pettingAt) * 1.15);
    return v < 0.01 ? 0 : clamp(v, 0, 1);
  }
  private skin: RigBinding;
  private rigConfig: RigConfig;
  private pose: RigPose;
  private prepared: unknown;
  private skinAt = 0;
  constructor(
    readonly rig: Rig,
    skin: unknown,
    options: EngineOptions = {},
  ) {
    this.duration = options.transitionDuration ?? 0.22;
    if (
      !Number.isFinite(this.duration) ||
      this.duration < 0 ||
      this.duration > 2
    )
      throw new Error("Transition duration must be 0–2 seconds");
    this.idleDozeAfter = options.idleDozeAfter ?? 0;
    if (!Number.isFinite(this.idleDozeAfter) || this.idleDozeAfter < 0)
      throw new Error("idleDozeAfter must be finite and non-negative");
    const validSkin = validateSkin(skin, rig);
    this.rigConfig = validateRigConfig(
      { ...validSkin.rigConfig, ...options.rigConfig },
      rig,
    );
    this.pose = validateRigPose(options.pose ?? {}, rig);
    this.skin = {
      ...validSkin,
      parameters: { ...this.rigConfig, ...this.pose },
    };
    this.prepared = rig.prepare?.(structuredClone(this.skin));
  }
  /** Set a high-level semantic companion intent (rig-agnostic). */
  react(intent: SemanticIntent, time = this.lastEventTime, duration?: number) {
    this.handle({ type: "react", intent, duration }, time);
  }
  /** Configure inactivity auto-doze threshold in seconds (0 disables auto-doze). */
  setIdleDozeAfter(seconds: number, time = this.lastEventTime) {
    if (!Number.isFinite(seconds) || seconds < 0)
      throw new Error("idleDozeAfter must be finite and non-negative");
    this.idleDozeAfter = seconds;
    this.lastActiveAt = Math.max(this.lastActiveAt, time);
  }
  /** Set or clear the declarative prop HandPoseGuide so articulated hands adapt to worn props. */
  setHandGuide(guide: HandPoseGuide | null | undefined) {
    this.handGuide = guide ? structuredClone(guide) : undefined;
  }
  getHandGuide(): HandPoseGuide | undefined {
    return this.handGuide ? structuredClone(this.handGuide) : undefined;
  }
  /** Register declarative interactive states declared by the active prop attachment. */
  setPropStates(specs: readonly PropStateSpec[] | null | undefined) {
    this.propStateTracker.setSpecs(specs);
  }
  /** Discover declared interactive states supported by the currently active prop. */
  getPropStates(): PropStateSpec[] {
    return this.propStateTracker.getSpecs();
  }
  /** Switch the active interactive prop state (driven by downstream host/scene logic). */
  setPropState(
    stateOrSignal: string | PropStateSignal | null | undefined,
    time = this.lastEventTime,
  ) {
    if (!stateOrSignal) {
      this.handle({ type: "prop.state", state: "idle" }, time);
      return;
    }
    const signal: PropStateSignal =
      typeof stateOrSignal === "string"
        ? { state: stateOrSignal }
        : stateOrSignal;
    this.handle({ type: "prop.state", ...signal }, time);
  }
  /** Smoothly return the active interactive prop state to idle. */
  clearPropState(time = this.lastEventTime) {
    this.handle({ type: "prop.state", state: "idle" }, time);
  }
  /** Sample the current smoothed interactive prop state snapshot. */
  getPropState(time = this.lastEventTime, reducedMotion = false): PropStateSnapshot {
    return this.propStateTracker.sample(time, reducedMotion);
  }
  /** Inject a bounded 2nd-order physical jolt into the pet body (deterministic closed-form spring). */
  impulse(signal: PhysicsImpulse, time = this.lastEventTime) {
    this.handle({ type: "physics.impulse", ...signal }, time);
  }
  /** Feed external host velocity (e.g., dragging a desktop window) for smooth inertial lean and squash. */
  feedMotion(signal: BodyMotionSignal, time = this.lastEventTime) {
    this.handle({ type: "physics.motion", ...signal }, time);
  }
  /** Feed host-driven active locomotion state (crouch, airborne forward lean & stretch, bottom-squash landing). */
  setLocomotion(signal: BodyLocomotionSignal | null, time = this.lastEventTime) {
    this.handle({ type: "physics.locomotion", locomotion: signal }, time);
  }
  /** Clear active locomotion state smoothly back to idle. */
  clearLocomotion(time = this.lastEventTime) {
    this.handle({ type: "physics.locomotion", locomotion: null }, time);
  }
  /** Trigger a self-contained directional hop (crouch anticipation -> parabolic arc -> floor-squash landing). */
  hop(signal: HopSignal = {}, time = this.lastEventTime) {
    this.handle({ type: "physics.hop", hop: signal }, time);
  }
  /** Apply directional soft-body contact pressure (e.g., colliding with another pet or wall). */
  setContact(contact: BodyContactSignal | null, time = this.lastEventTime) {
    this.handle({ type: "physics.contact", contact }, time);
  }
  /** Apply up to 4 simultaneous directional soft-body contacts (e.g. pinched between multiple pets or a wall). */
  setContacts(contacts: readonly BodyContactSignal[], time = this.lastEventTime) {
    this.handle({ type: "physics.contacts", contacts }, time);
  }
  /** Release any active soft-body contact pressure with elastic rebound. */
  clearContact(time = this.lastEventTime) {
    this.handle({ type: "physics.contacts", contacts: [] }, time);
  }
  /** Emit a declarative vector transient cue (sparkle, heart, star, note, sweat, alert, check, burst, badge). */
  emitCue(signal: CueSignal, time = this.lastEventTime) {
    this.handle({ type: "cue.emit", cue: signal }, time);
  }
  /** Clear all active transient cues immediately. */
  clearCues() {
    this.cueTracker.clear();
  }
  setSkin(
    skin: unknown,
    time = this.lastEventTime,
    options: { restart?: boolean } = {},
  ) {
    const next = validateSkin(skin, this.rig);
    this.apply(next, next.rigConfig ?? {}, this.pose, time, {
      restart: false,
      ...options,
    });
  }
  private apply(
    skin: unknown,
    config: RigConfig,
    pose: RigPose,
    time: number,
    options: { restart?: boolean },
  ) {
    this.assertTime(time);
    const rigConfig = validateRigConfig(config, this.rig);
    const runtime = validateRigPose(pose, this.rig);
    const next: RigBinding = {
      ...validateSkin(skin, this.rig),
      parameters: { ...rigConfig, ...runtime },
    };
    const update = this.rig.updateSkin?.({
      skin: structuredClone(next),
      previousSkin: structuredClone(this.skin),
      prepared: this.prepared,
      time,
      skinTime: Math.max(0, time - this.skinAt),
      restart: options.restart !== false,
    });
    const prepared = update
      ? update.prepared
      : this.rig.prepare?.(structuredClone(next));
    if (update?.transition === "rig") {
      this.transition = null;
      this.lastEventTime = time;
    } else this.begin(time);
    this.prepared = prepared;
    if (options.restart !== false) this.skinAt = time;
    this.skin = next;
    this.rigConfig = rigConfig;
    this.pose = runtime;
  }
  getSkin(): Skin {
    const { parameters, ...skin } = this.skin;
    return structuredClone(skin);
  }
  /** Save current appearance and adjusted geometry as reusable skin data, without pose. */
  exportSkin(): Skin {
    return { ...this.getSkin(), rigConfig: this.getRigConfig() };
  }
  getRigConfig(): RigConfig {
    return structuredClone(this.rigConfig);
  }
  getPose(): RigPose {
    return structuredClone(this.pose);
  }
  getCharacter(): Character {
    return {
      skin: this.getSkin(),
      rigConfig: this.getRigConfig(),
      pose: this.getPose(),
    };
  }
  setRigConfig(value: RigConfig, time = this.lastEventTime) {
    this.apply(this.getSkin(), value, this.pose, time, { restart: false });
  }
  setPose(value: RigPose, time = this.lastEventTime) {
    this.apply(this.getSkin(), this.rigConfig, value, time, { restart: true });
  }
  setCharacter(
    value: Character,
    time = this.lastEventTime,
    options: { restart?: boolean } = {},
  ) {
    this.apply(value.skin, value.rigConfig, value.pose, time, options);
  }
  handle(event: PetEvent, time: number) {
    this.assertTime(time);
    const wakeUp = () => {
      this.lastActiveAt = time;
      if (this.activeIntent?.name === "sleep") {
        this.begin(time);
        this.activeIntent = null;
      }
    };
    if (event.type === "look" || event.type === "drag") {
      if (!Number.isFinite(event.value.x) || !Number.isFinite(event.value.y))
        return;
      const nx = clamp(event.value.x),
        ny = clamp(event.value.y);
      const moved =
        Math.hypot(nx - this.state[event.type].x, ny - this.state[event.type].y) >
        0.015;
      if (event.type === "look") {
        this.focus(true, time);
        this.gaze = { from: this.lookAt(time), at: time };
        if (moved) wakeUp();
      } else if (Math.hypot(nx, ny) > 0.015 || moved) {
        wakeUp();
      }
      this.state[event.type] = { x: nx, y: ny };
    } else if (event.type === "hover") {
      this.focus(event.value, time);
      if (event.value) wakeUp();
    } else if (event.type === "wake") {
      wakeUp();
    } else if (event.type === "pet") {
      if (!Number.isFinite(event.intensity) || event.intensity <= 0) return;
      wakeUp();
      const current = this.pettingAtTime(time);
      this.pettingPeak = clamp(
        Math.max(current, current + clamp(event.intensity, 0, 1) * 0.42),
        0,
        1,
      );
      this.pettingAt = time;
      if (
        event.point &&
        Number.isFinite(event.point.x) &&
        Number.isFinite(event.point.y)
      ) {
        this.state.pettingPoint = {
          x: clamp(event.point.x),
          y: clamp(event.point.y),
        };
      }
    } else if (event.type === "react") {
      if (!SEMANTIC_INTENTS.includes(event.intent))
        throw new Error(`Invalid semantic intent: ${String(event.intent)}`);
      if (
        event.duration !== undefined &&
        (!Number.isFinite(event.duration) || event.duration <= 0)
      )
        throw new Error("Intent duration must be finite and positive");
      if (event.intent !== "sleep") this.lastActiveAt = time;
      const same = Boolean(
        this.activeIntent &&
          this.activeIntent.name === event.intent &&
          (this.activeIntent.duration === undefined ||
            time < this.activeIntent.at + this.activeIntent.duration),
      );
      if (!same) this.begin(time);
      if (event.intent === "idle") {
        this.activeIntent = null;
        this.state.activity = "idle";
        this.state.mood = "calm";
      } else {
        this.activeIntent = {
          name: event.intent,
          at: time,
          duration: event.duration,
        };
        if (event.intent === "working") {
          this.state.activity = "working";
          this.state.mood = "calm";
        } else if (event.intent === "thinking" || event.intent === "curious") {
          this.state.activity = "waiting";
          this.state.mood = "curious";
        } else if (event.intent === "speaking") {
          this.state.activity = "working";
          this.state.mood = "happy";
        } else if (event.intent === "success") {
          this.state.activity = "success";
          this.state.mood = "happy";
        } else if (event.intent === "happy") {
          this.state.activity = "idle";
          this.state.mood = "happy";
        } else if (event.intent === "alert" || event.intent === "startled") {
          this.state.activity = "waiting";
          this.state.mood = "curious";
        } else if (event.intent === "sleep") {
          this.state.activity = "idle";
          this.state.mood = "calm";
        }
      }
    } else if (event.type === "audio") {
      if (!Number.isFinite(event.level)) return;
      const level = clamp(event.level, 0, 1);
      const pulse = Number.isFinite(event.pulse)
        ? clamp(event.pulse!, 0, 1)
        : 0;
      this.audioSample = { level, pulse };
      this.audioAt = time;
      if (level > 0.05) wakeUp();
    } else if (event.type === "input.key") {
      const accepted = this.activityTracker.handleKey(event, time);
      if (accepted && event.pressed !== false) wakeUp();
    } else if (event.type === "input.pointer") {
      if (
        !event.point ||
        !Number.isFinite(event.point.x) ||
        !Number.isFinite(event.point.y)
      )
        return;
      const nx = clamp(event.point.x),
        ny = clamp(event.point.y);
      const moved =
        Math.hypot(nx - this.state.look.x, ny - this.state.look.y) > 0.02;
      this.activityTracker.handlePointer(event, time);
      this.focus(true, time);
      this.gaze = { from: this.lookAt(time), at: time };
      this.state.look = { x: nx, y: ny };
      if (
        moved ||
        (event.button !== undefined && event.pressed !== false) ||
        (event.scroll !== undefined && event.scroll !== 0)
      ) {
        wakeUp();
      }
    } else if (event.type === "privacy") {
      this.activityTracker.handlePrivacy(Boolean(event.active), time);
      if (event.active) this.lastActiveAt = Math.max(this.lastActiveAt, time);
    } else if (event.type === "prop.state") {
      this.propStateTracker.handle(event, time);
      if (event.state !== "idle") wakeUp();
    } else if (event.type === "physics.impulse") {
      this.bodyPhysicsTracker.impulse(event, time);
      wakeUp();
    } else if (event.type === "physics.motion") {
      this.bodyPhysicsTracker.feedMotion(event, time);
      if (Math.hypot(event.vx, event.vy) > 0.15) wakeUp();
    } else if (event.type === "physics.locomotion") {
      this.bodyPhysicsTracker.setLocomotion(event.locomotion, time);
      if (
        event.locomotion &&
        (event.locomotion.phase !== "idle" ||
          event.locomotion.grounded === false ||
          Math.hypot(event.locomotion.vx ?? 0, event.locomotion.vy ?? 0) > 0.08)
      ) {
        wakeUp();
      }
    } else if (event.type === "physics.hop") {
      this.bodyPhysicsTracker.hop(event.hop, time);
      wakeUp();
    } else if (event.type === "physics.contact") {
      this.bodyPhysicsTracker.setContact(event.contact, time);
      if (event.contact && event.contact.depth > 0.05) wakeUp();
    } else if (event.type === "physics.contacts") {
      this.bodyPhysicsTracker.setContacts(event.contacts, time);
      if (event.contacts.some((c) => c.depth > 0.05)) wakeUp();
    } else if (event.type === "cue.emit") {
      this.cueTracker.emit(event.cue, time);
      wakeUp();
    } else if (event.type === "signal.set") {
      this.setSignal(event.name, event.value);
    } else if (event.type === "signal.clear") {
      if (event.name !== undefined) this.clearSignal(event.name);
      else this.clearSignals();
    } else if (event.type === "tap") {
      wakeUp();
      const click = this.clicks.next(event.hit ?? { region: 'body', point: {x:0,y:0} }, event.at ?? time, event.choice);
      if (!click) return;
      if (click.intense && this.state.click) {
        click.from = { reaction: { ...structuredClone(this.state.click), from: undefined }, elapsed: Math.max(0,time-this.state.reactionAt) };
      }
      this.state.click = click;
      this.state.reactionAt = time + (click.delay ?? 0);
    }
    else if (event.type === "activity") {
      if (!["idle", "working", "waiting", "success"].includes(event.value))
        throw new Error("Invalid activity");
      wakeUp();
      if (this.state.activity === event.value) return;
      this.begin(time);
      this.state.activity = event.value;
      this.state.click = undefined;
      this.state.reactionAt = time;
    } else if (event.type === "mood") {
      if (!["calm", "curious", "happy"].includes(event.value))
        throw new Error("Invalid mood");
      wakeUp();
      if (this.state.mood === event.value) return;
      this.begin(time);
      this.state.mood = event.value;
    } else if (event.type === "press") {
      wakeUp();
      if (this.state.pressed === event.value) return;
      this.begin(time);
      this.state.pressed = event.value;
      if (event.value) this.action = null;
    }
    this.lastEventTime = time;
  }
  private sampleInput(
    time: number,
    reducedMotion = false,
    intentOverride?: { name: SemanticIntent; at: number; duration?: number } | null,
  ): Parameters<Rig["sample"]>[0] {
    if (!Number.isFinite(time) || time < 0)
      throw new Error("Time must be finite and non-negative");
    let motion: Record<string, number> = Object.fromEntries(
      Object.entries(this.rig.channels ?? {}).map(([k, r]) => [k, r.default]),
    );
    if (!reducedMotion && this.action && time >= this.action.at)
      Object.assign(
        motion,
        sampleBehavior(this.action.clip, time - this.action.at),
      );
    if (!reducedMotion) {
      motion = this.behaviorMixer.apply(motion, time, this.rig);
    }
    const activeIntent =
      intentOverride !== undefined
        ? intentOverride
        : this.activeIntent &&
            (this.activeIntent.duration === undefined ||
              time < this.activeIntent.at + this.activeIntent.duration)
          ? this.activeIntent
          : null;
    const petting = reducedMotion ? 0 : this.pettingAtTime(time);
    let sleepiness = 0;
    if (activeIntent?.name === "sleep") {
      sleepiness = reducedMotion
        ? 1
        : clamp((time - activeIntent.at) / 0.85, 0, 1);
    } else if (!reducedMotion && this.idleDozeAfter > 0 && !activeIntent) {
      const idleFor = time - this.lastActiveAt;
      if (idleFor > this.idleDozeAfter) {
        sleepiness = clamp((idleFor - this.idleDozeAfter) / 5.5, 0, 1);
      }
    }
    let audio: AudioSignal = { level: 0, pulse: 0 };
    if (!reducedMotion && this.audioAt >= 0 && time >= this.audioAt) {
      const decay = Math.exp(-(time - this.audioAt) * 8);
      if (decay > 0.01) {
        audio = {
          level: this.audioSample.level * decay,
          pulse: this.audioSample.pulse * decay,
        };
      }
    }
    const input = this.activityTracker.sample(time, reducedMotion);
    const propState = this.propStateTracker.sample(time, reducedMotion);
    const { reaction: propReaction, handGuide: effectiveHandGuide } =
      resolvePropReaction(
        this.propStateTracker.getSpecs(),
        propState,
        this.handGuide,
      );
    let look = reducedMotion ? this.state.look : this.lookAt(time);
    if (!reducedMotion && input.active) {
      if (input.privacy > 0.02) {
        const p = input.privacy * 0.65;
        look = {
          x: clamp(look.x * (1 - p)),
          y: clamp(look.y * (1 - p) + 0.24 * p),
        };
      } else if (input.typingEnergy > 0.04 && input.lastKeyPos) {
        const k = clamp(input.typingEnergy * 0.42, 0, 0.42);
        look = {
          x: clamp(look.x * (1 - k) + input.lastKeyPos.x * 0.45 * k),
          y: clamp(look.y * (1 - k) + (0.28 + input.lastKeyPos.y * 0.16) * k),
        };
      }
    }
    if (
      !reducedMotion &&
      propReaction.active &&
      !(input.active && input.privacy > 0.02)
    ) {
      const pitchBias = propReaction.headPitch;
      if (Math.abs(pitchBias) > 0.005) {
        const k = clamp(Math.abs(pitchBias) * 0.52, 0, 0.55);
        look = {
          x: clamp(look.x * (1 - k * 0.3)),
          y: clamp(look.y * (1 - k) + Math.sign(pitchBias) * 0.55 * k),
        };
      }
    }
    const bodyPhysics = this.bodyPhysicsTracker.sample(time, reducedMotion);
    const hasCustomSignals = Object.keys(this.customSignals).length > 0;
    const customSignals = hasCustomSignals ? { ...this.customSignals } : undefined;
    return {
      time,
      skinTime: Math.max(0, time - this.skinAt),
      state: {
        ...structuredClone(this.state),
        ...(time < this.state.reactionAt ? { click: undefined, reactionAt: -100 } : {}),
        attention: reducedMotion
          ? this.attention.target
          : this.attentionAt(time),
        look,
        petting,
        sleepiness,
        intent: activeIntent?.name,
        intentAt: activeIntent ? activeIntent.at : -100,
        intentElapsed: activeIntent ? Math.max(0, time - activeIntent.at) : 0,
        audio,
        ...(input.active ? { input } : {}),
        ...(effectiveHandGuide ? { handGuide: effectiveHandGuide } : {}),
        ...(propState.active ? { propState, propReaction } : {}),
        ...(bodyPhysics.active ? { bodyPhysics } : {}),
        ...(customSignals ? { customSignals } : {}),
      },
      skin: structuredClone(this.skin),
      reducedMotion,
      motion,
      prepared: this.prepared,
    };
  }
  private sampleFrameAt(
    time: number,
    reducedMotion: boolean,
    intentOverride?: { name: SemanticIntent; at: number; duration?: number } | null,
  ): Frame {
    const sampleIn = this.sampleInput(time, reducedMotion, intentOverride);
    const raw = this.rig.sample(sampleIn);
    const audioActive =
      sampleIn.state.audio.level > 0.005 ||
      sampleIn.state.audio.pulse > 0.005 ||
      sampleIn.state.intent === "speaking";
    const resolvedAudio: AudioSignal | undefined = audioActive
      ? sampleIn.state.audio.level > 0.005 || sampleIn.state.audio.pulse > 0.005
        ? sampleIn.state.audio
        : {
            level: 0.42 + 0.24 * Math.sin(time * 9.5) * Math.sin(time * 3.7),
            pulse: Math.max(0, Math.sin(time * 11.2)) * 0.48,
          }
      : undefined;
    return sampleIn.state.input?.active ||
      resolvedAudio ||
      sampleIn.state.propState?.active ||
      sampleIn.state.customSignals
      ? {
          ...raw,
          ...(sampleIn.state.input?.active ? { input: sampleIn.state.input } : {}),
          ...(resolvedAudio ? { audio: resolvedAudio } : {}),
          ...(sampleIn.state.propState?.active
            ? { propState: sampleIn.state.propState }
            : {}),
          ...(sampleIn.state.customSignals
            ? { customSignals: sampleIn.state.customSignals }
            : {}),
        }
      : raw;
  }
  private sampleBase(time: number, reducedMotion = false): Frame {
    let frame: Frame;
    const expireAt =
      this.activeIntent?.duration !== undefined
        ? this.activeIntent.at + this.activeIntent.duration
        : undefined;
    const exitDur = Math.max(0.42, this.duration);
    if (
      !reducedMotion &&
      expireAt !== undefined &&
      this.duration > 0 &&
      time >= expireAt &&
      time < expireAt + exitDur
    ) {
      // Pure deterministic exit morph when a timed intent expires (no hard cut back to idle!)
      const from = this.sampleFrameAt(
        Math.max(this.activeIntent!.at, expireAt - 1e-4),
        false,
        this.activeIntent,
      );
      const to = this.sampleFrameAt(time, false, null);
      const u = clamp((time - expireAt) / exitDur, 0, 1);
      frame = blendFrames(from, to, u * u * (3 - 2 * u));
    } else {
      frame = this.sampleFrameAt(time, reducedMotion);
    }
    if (!reducedMotion && this.transition && this.duration > 0) {
      const u = clamp((time - this.transition.at) / this.duration, 0, 1);
      return blendFrames(this.transition.from, frame, u * u * (3 - 2 * u));
    }
    return frame;
  }
  sample(time: number, reducedMotion = false): Frame {
    return this.cueTracker.apply(
      this.sampleBase(time, reducedMotion),
      time,
      reducedMotion,
    );
  }
  /** Capture a pure JSON-serializable runtime snapshot of the engine for deterministic save/restore/replay. */
  snapshot(): PetEngineSnapshot {
    return structuredClone({
      version: 1 as const,
      rigId: this.rig.id,
      skin: this.getSkin(),
      rigConfig: this.getRigConfig(),
      pose: this.getPose(),
      skinAt: this.skinAt,
      duration: this.duration,
      idleDozeAfter: this.idleDozeAfter,
      lastActiveAt: this.lastActiveAt,
      lastEventTime: this.lastEventTime,
      state: this.state,
      attention: this.attention,
      gaze: this.gaze,
      pettingPeak: this.pettingPeak,
      pettingAt: this.pettingAt,
      activeIntent: this.activeIntent,
      audioSample: this.audioSample,
      audioAt: this.audioAt,
      action: this.action,
      layers: this.behaviorMixer.snapshot(),
      customSignals: this.customSignals,
      ...(this.handGuide ? { handGuide: this.handGuide } : {}),
      transition: this.transition,
      clicks: this.clicks.snapshot(),
      activity: this.activityTracker.snapshot(),
      propState: this.propStateTracker.snapshot(),
      bodyPhysics: this.bodyPhysicsTracker.snapshot(),
      cues: this.cueTracker.snapshot(),
    });
  }
  /** Restore engine runtime state from a previously captured PetEngineSnapshot (must target the same rig). */
  restore(snapshot: PetEngineSnapshot) {
    if (!snapshot || typeof snapshot !== "object" || snapshot.version !== 1) {
      throw new Error("Invalid PetEngine snapshot");
    }
    if (snapshot.rigId !== this.rig.id) {
      throw new Error(
        `Snapshot rig mismatch: expected "${this.rig.id}", got "${snapshot.rigId}"`,
      );
    }
    const validSkin = validateSkin(snapshot.skin, this.rig);
    const rigConfig = validateRigConfig(snapshot.rigConfig ?? {}, this.rig);
    const pose = validateRigPose(snapshot.pose ?? {}, this.rig);
    const nextBinding: RigBinding = {
      ...validSkin,
      parameters: { ...rigConfig, ...pose },
    };
    this.skin = nextBinding;
    this.rigConfig = rigConfig;
    this.pose = pose;
    this.prepared = this.rig.prepare?.(structuredClone(nextBinding));
    this.skinAt = Number.isFinite(snapshot.skinAt) ? snapshot.skinAt : 0;
    this.duration =
      Number.isFinite(snapshot.duration) && snapshot.duration >= 0 && snapshot.duration <= 2
        ? snapshot.duration
        : this.duration;
    this.idleDozeAfter =
      Number.isFinite(snapshot.idleDozeAfter) && snapshot.idleDozeAfter >= 0
        ? snapshot.idleDozeAfter
        : 0;
    this.lastActiveAt = Number.isFinite(snapshot.lastActiveAt) ? snapshot.lastActiveAt : 0;
    this.lastEventTime = Number.isFinite(snapshot.lastEventTime) ? snapshot.lastEventTime : 0;
    this.state = structuredClone(snapshot.state);
    this.attention = structuredClone(snapshot.attention);
    this.gaze = structuredClone(snapshot.gaze);
    this.pettingPeak = Number.isFinite(snapshot.pettingPeak) ? snapshot.pettingPeak : 0;
    this.pettingAt = Number.isFinite(snapshot.pettingAt) ? snapshot.pettingAt : -100;
    this.activeIntent = snapshot.activeIntent ? structuredClone(snapshot.activeIntent) : null;
    this.audioSample = structuredClone(snapshot.audioSample ?? { level: 0, pulse: 0 });
    this.audioAt = Number.isFinite(snapshot.audioAt) ? snapshot.audioAt : -100;
    this.action = snapshot.action
      ? {
          clip: validateBehavior(snapshot.action.clip, this.rig),
          at: snapshot.action.at,
        }
      : null;
    this.behaviorMixer.restore(snapshot.layers ?? [], this.rig);
    this.customSignals = {};
    for (const [k, v] of Object.entries(snapshot.customSignals ?? {})) {
      this.setSignal(k, v);
    }
    this.handGuide = snapshot.handGuide ? structuredClone(snapshot.handGuide) : undefined;
    this.transition = snapshot.transition ? structuredClone(snapshot.transition) : null;
    if (snapshot.clicks) this.clicks.restore(snapshot.clicks);
    if (snapshot.activity) this.activityTracker.restore(snapshot.activity);
    if (snapshot.propState) this.propStateTracker.restore(snapshot.propState);
    if (snapshot.bodyPhysics) this.bodyPhysicsTracker.restore(snapshot.bodyPhysics);
    if (snapshot.cues) this.cueTracker.restore(snapshot.cues);
  }
}

export interface TimelineEventEntry {
  at: number;
  event?: PetEvent;
  action?: (engine: PetEngine, time: number) => void;
}

export interface SampleTimelineOptions {
  /** Starting timestamp in seconds (default 0). */
  from?: number;
  /** Total timeline span in seconds (> 0, <= 60). */
  duration: number;
  /** Sampling frame rate in frames per second (default 24, clamped [1, 120]). */
  fps?: number;
  /** Render in reduced-motion mode (default false). */
  reducedMotion?: boolean;
  /** Optional attachments to compose onto each sampled frame. */
  attachments?: readonly AttachmentInstance[];
  /** Enable deterministic SecondaryMotionSolver spring stepping across frames (default true when attachments provided). */
  secondaryMotion?: boolean;
  /** Optional scheduled engine events or callbacks executed deterministically along the timeline. */
  events?: readonly TimelineEventEntry[];
  /** Restore engine state back to its pre-sampling snapshot after completion (default true). */
  preserveState?: boolean;
}

export interface SampledTimelineFrame {
  index: number;
  time: number;
  durationMs: number;
  frame: Frame;
}

/**
 * Pure, DOM-free deterministic timeline sampler for offline animation baking,
 * sprite-sheet generation, video/GIF frame extraction, and headless testing.
 */
export function sampleTimeline(
  engine: PetEngine,
  options: SampleTimelineOptions,
): SampledTimelineFrame[] {
  const from = options.from ?? 0;
  const duration = options.duration;
  const fps = options.fps ?? 24;
  if (!Number.isFinite(from) || from < 0) {
    throw new Error("sampleTimeline from must be finite and non-negative");
  }
  if (!Number.isFinite(duration) || duration <= 0 || duration > 60) {
    throw new Error("sampleTimeline duration must be in (0, 60] seconds");
  }
  if (!Number.isFinite(fps) || fps < 1 || fps > 120) {
    throw new Error("sampleTimeline fps must be in [1, 120]");
  }
  const dt = 1 / fps;
  const durationMs = Math.round(dt * 1000);
  const count = Math.max(1, Math.round(duration * fps));
  const reduced = Boolean(options.reducedMotion);
  const attachments = options.attachments ?? [];
  const useSprings =
    (options.secondaryMotion ?? attachments.length > 0) && !reduced;
  const springs = useSprings ? new SecondaryMotionSolver() : null;
  const events = [...(options.events ?? [])].sort((a, b) => a.at - b.at);
  const preserve = options.preserveState !== false;
  const saved = preserve ? engine.snapshot() : null;

  try {
    const out: SampledTimelineFrame[] = [];
    let evIdx = 0;
    for (let i = 0; i < count; i++) {
      const t = from + i * dt;
      while (evIdx < events.length && events[evIdx]!.at <= t + 1e-9) {
        const entry = events[evIdx++]!;
        const evTime = Math.max(0, entry.at);
        if (entry.event) engine.handle(entry.event, evTime);
        if (entry.action) entry.action(engine, evTime);
      }
      const base = engine.sample(t, reduced);
      const dyn = springs ? springs.step(base, i === 0 ? 0 : dt, reduced) : undefined;
      const frame = attachments.length
        ? composeAttachments(base, attachments, t, dyn)
        : base;
      out.push({ index: i, time: t, durationMs, frame });
    }
    return out;
  } finally {
    if (saved) engine.restore(saved);
  }
}

/** A skin package may export this ready-to-use rig/skin pair. */
export interface PetDefinition {
  rig: Rig;
  skin: Skin;
  rigConfig?: RigConfig;
}
export interface SkinInput {
  design?: unknown;
  variants?: Record<string, string>;
  markings?: SurfaceMark[];
  id: string;
  name: string;
  colors?: Record<string, string>;
  rigConfig?: RigConfig;
}
/** Used by rig packages to bind skin data to their protocol and constraints. */
export function defineSkin(rig: Rig, input: SkinInput): Skin {
  const skin = validateSkin(
    {
      ...input,
      version: 1,
      rig: rig.id,
      colors: input.colors ?? {},
    },
    rig,
  );
  return skin;
}
export { PoseController } from "./pose.js";
