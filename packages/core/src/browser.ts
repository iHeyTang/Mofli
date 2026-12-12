import { PetRegistry, type AttachmentRef, type PetConfig } from "./pet-config.js";
import {
  resolveHandGuide,
  type AttachmentInstance,
} from "./attachments.js";
import { resolvePropStates } from "./prop-state.js";
import {
  WardrobeController,
  type WardrobeTransitionOptions,
} from "./wardrobe.js";
import {
  SequencePlayer,
  type PetSequence,
  type SequenceEndEvent,
} from "./sequence.js";
import { SecondaryMotionSolver } from "./springs.js";
import { PettingDetector } from "./petting.js";
import { agentStateProfile, type AgentState } from "./agent.js";
import {
  createAudioReactivity,
  type AudioReactivityController,
  type AudioSource,
} from "./audio.js";
import {
  bindDomActivity,
  classifyKeyboardCode,
  type DomActivityController,
  type DomActivityOptions,
  type DomActivityTarget,
} from "./dom-activity.js";
import { createSvgRenderer } from "./svg.js";
export { createSvgRenderer } from "./svg.js";
export {
  disposeSharedGlEngine,
  getSharedGlStats,
  setGlCanvasFactory,
  renderSurfaceToOffscreen,
  type SharedGlStats,
  type GlSurfaceCanvas,
  type GlCanvas2DContext,
  type GlCanvasFactory,
} from "./surface-gl.js";
import {
  renderFrameToCanvas,
  createCanvasRenderer,
  renderSpriteSheet,
  parseSvgPathCommands,
  computeCanvasViewport,
  canvasPointToViewBox,
  viewBoxPointToCanvas,
  hitTestFrame,
  hitTestFrameAttachment,
  getFrameMountPoint,
  type Canvas2DLike,
  type CanvasSurfaceLike,
  type CanvasSurfaceFactory,
  type CanvasRenderOptions,
  type CanvasScratchPool,
  type CanvasRenderer,
  type SpriteSheetOptions,
  type SpriteSheetAtlas,
  type SpriteSheetAtlasFrame,
  type SpriteSheetAtlasMount,
  type SpriteSheetResult,
} from "./canvas.js";
export {
  renderFrameToCanvas,
  createCanvasRenderer,
  renderSpriteSheet,
  parseSvgPathCommands,
  computeCanvasViewport,
  canvasPointToViewBox,
  viewBoxPointToCanvas,
  hitTestFrame,
  hitTestFrameAttachment,
  getFrameMountPoint,
  type Canvas2DLike,
  type CanvasSurfaceLike,
  type CanvasSurfaceFactory,
  type CanvasRenderOptions,
  type CanvasScratchPool,
  type CanvasRenderer,
  type SpriteSheetOptions,
  type SpriteSheetAtlas,
  type SpriteSheetAtlasFrame,
  type SpriteSheetAtlasMount,
  type SpriteSheetResult,
};
export {
  bindDomActivity,
  classifyKeyboardCode,
  type DomActivityController,
  type DomActivityOptions,
  type DomActivityTarget,
} from "./dom-activity.js";
export {
  createAudioReactivity,
  type AudioReactivityController,
  type AudioReactivityOptions,
  type AudioSource,
} from "./audio.js";
export {
  createFloatingPet,
  type FloatingPetOptions,
  type FloatingPetController,
} from "./widget.js";
export {
  defineMofliElement,
  type MofliPetElement,
} from "./web-component.js";
export {
  createReactPet,
  type ReactLike,
  type MofliPetProps,
} from "./react.js";
import {
  PetEngine,
  clamp,
  createIdleGlanceState,
  stepIdleGlance,
  type Rig,
  type Skin,
  type Activity,
  type Mood,
  type SemanticIntent,
  type Frame,
  type Behavior,
  type BehaviorLayerInfo,
  type BehaviorLayerOptions,
  type ClickHit,
  type EngineOptions,
  type PetEngineSnapshot,
  type KeyInputSignal,
  type PointerInputSignal,
  type PropStateSignal,
  type PropStateSnapshot,
  type PropStateSpec,
  type PhysicsImpulse,
  type BodyMotionSignal,
  type BodyLocomotionSignal,
  type HopSignal,
  type BodyContactSignal,
  type CueSignal,
  type Point,
  type SurfaceMark,
  type SkinSurfaceStyle,
  validateSkinSurfaceStyle,
} from "./index.js";

export type AttachmentSpecInput = string | AttachmentRef | AttachmentInstance;

export interface PetPerformanceState {
  running: boolean;
  paused: boolean;
  offscreen: boolean;
  hidden: boolean;
  sleeping: boolean;
  maxFps: number | null;
  idleFps: number | null;
  activeFps: number | null;
  renderedFrames: number;
}

export interface AttachmentTapEvent {
  id: string;
  type: string;
  mount: string;
  point: Point;
}

/**
 * Pluggable rendering backend contract consumed by `createPet({ renderer })`.
 * Both the built-in SVG+WebGL2 renderer and Canvas2D renderer implement this interface,
 * and third-party WebGL/WebGPU/Canvas renderers can plug straight in.
 */
export interface FrameRenderer {
  readonly kind: string;
  readonly element: Element;
  render(frame: Frame): void;
  hitTest(clientX: number, clientY: number): ClickHit;
  hitTestAttachment(clientX: number, clientY: number): AttachmentTapEvent | null;
  getMountClientPoint(
    mountId: string,
    member?: string,
  ): { x: number; y: number; scale: number; visibility: number } | null;
  toSvgString?(): string;
  toDataURL?(type?: string, quality?: number): string;
  setDebug?(value: boolean): void;
  destroy(): void;
}

export type FrameRendererFactory = (
  container: HTMLElement,
  options: { debug?: boolean },
) => FrameRenderer;

export type PetRendererOption =
  | "svg"
  | "canvas"
  | FrameRenderer
  | FrameRendererFactory;

/**
 * Responsive browser `<canvas>` renderer implementing the unified `FrameRenderer` contract.
 * Supports full regional tap hit-testing, attachment/prop hit-testing, mount projection,
 * Retina DPR scaling, and lightweight Canvas2D 3D shading with zero SVG DOM nodes.
 */
export function createCanvasFrameRenderer(
  container: HTMLElement,
  options: {
    debug?: boolean;
    surfaceShading?: boolean;
    background?: string;
    maxDpr?: number;
  } = {},
): FrameRenderer {
  const canvas = document.createElement("canvas");
  canvas.style.cssText =
    "width:100%;height:100%;display:block;touch-action:none;cursor:grab;";
  container.append(canvas);

  let dead = false;
  let debug = Boolean(options.debug);
  let currentFrame: Frame | undefined;
  let cssW = 320;
  let cssH = 320;
  const maxDpr = Math.max(1, Math.min(3, options.maxDpr ?? 2));

  const syncSize = (rectW?: number, rectH?: number) => {
    const r =
      rectW !== undefined && rectH !== undefined
        ? { width: rectW, height: rectH }
        : canvas.getBoundingClientRect();
    const w = r.width > 1 ? r.width : container.clientWidth || 320;
    const h = r.height > 1 ? r.height : container.clientHeight || 320;
    cssW = w;
    cssH = h;
    const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
  };
  syncSize();

  const lowLevel = createCanvasRenderer(canvas, {
    clear: true,
    surfaceShading: options.surfaceShading ?? true,
    background: options.background,
  });

  const drawDebugMounts = (frame: Frame) => {
    if (!debug || !frame.mounts) return;
    const vb = frame.viewBox ?? frame.bounds;
    if (!vb || vb.width <= 0 || vb.height <= 0) return;
    const vp = computeCanvasViewport(vb, canvas.width, canvas.height, "contain");
    const ctx = lowLevel.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const [id, m] of Object.entries(frame.mounts)) {
      const ox = m.volume ? m.volume.origin.x : m.matrix[4];
      const oy = m.volume ? m.volume.origin.y : m.matrix[5];
      const x = ox * vp.scaleX + vp.offsetX;
      const y = oy * vp.scaleY + vp.offsetY;
      ctx.strokeStyle = m.visibility > 0.2 ? "#16a34a" : "#9ca3af";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, 4, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      void id;
    }
    ctx.restore();
  };

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && (rect.width > 1 || rect.height > 1)) {
        syncSize(rect.width, rect.height);
        if (currentFrame && !dead) {
          lowLevel.render(currentFrame);
          drawDebugMounts(currentFrame);
        }
      }
    });
    resizeObserver.observe(canvas);
  }

  return {
    kind: "canvas",
    element: canvas,
    render(frame: Frame) {
      if (dead) throw new Error("Renderer is destroyed");
      const r = canvas.getBoundingClientRect();
      if (
        r.width > 1 &&
        r.height > 1 &&
        (Math.abs(r.width - cssW) > 0.5 || Math.abs(r.height - cssH) > 0.5)
      ) {
        syncSize(r.width, r.height);
      }
      currentFrame = frame;
      lowLevel.render(frame);
      if (debug) drawDebugMounts(frame);
    },
    hitTest(clientX: number, clientY: number): ClickHit {
      const bounds = canvas.getBoundingClientRect();
      const outside: ClickHit = {
        region: "outside",
        point: {
          x: clamp((2 * (clientX - bounds.left)) / Math.max(1, bounds.width) - 1),
          y: clamp((2 * (clientY - bounds.top)) / Math.max(1, bounds.height) - 1),
        },
      };
      if (!currentFrame || !bounds.width || !bounds.height) return outside;
      const pt = canvasPointToViewBox(
        currentFrame,
        clientX - bounds.left,
        clientY - bounds.top,
        bounds.width,
        bounds.height,
        "contain",
      );
      if (!pt) return outside;
      return hitTestFrame(currentFrame, pt.x, pt.y);
    },
    hitTestAttachment(clientX: number, clientY: number): AttachmentTapEvent | null {
      const bounds = canvas.getBoundingClientRect();
      if (!currentFrame || !bounds.width || !bounds.height) return null;
      const pt = canvasPointToViewBox(
        currentFrame,
        clientX - bounds.left,
        clientY - bounds.top,
        bounds.width,
        bounds.height,
        "contain",
      );
      if (!pt) return null;
      return hitTestFrameAttachment(currentFrame, pt.x, pt.y);
    },
    getMountClientPoint(
      mountId: string,
      member?: string,
    ): { x: number; y: number; scale: number; visibility: number } | null {
      const bounds = canvas.getBoundingClientRect();
      if (!currentFrame || !bounds.width || !bounds.height) return null;
      const mp = getFrameMountPoint(currentFrame, mountId, member);
      if (!mp) return null;
      const p0 = viewBoxPointToCanvas(
        currentFrame,
        mp.x,
        mp.y,
        bounds.width,
        bounds.height,
        "contain",
      );
      const p1 = viewBoxPointToCanvas(
        currentFrame,
        mp.x + mp.scale,
        mp.y,
        bounds.width,
        bounds.height,
        "contain",
      );
      if (!p0 || !p1) return null;
      return {
        x: bounds.left + p0.x,
        y: bounds.top + p0.y,
        scale: Math.hypot(p1.x - p0.x, p1.y - p0.y),
        visibility: mp.visibility,
      };
    },
    toDataURL(type = "image/png", quality?: number) {
      return canvas.toDataURL(type, quality);
    },
    setDebug(value: boolean) {
      debug = Boolean(value);
      if (currentFrame && !dead) {
        lowLevel.render(currentFrame);
        drawDebugMounts(currentFrame);
      }
    },
    destroy() {
      if (dead) return;
      dead = true;
      resizeObserver?.disconnect();
      resizeObserver = null;
      lowLevel.destroy();
      canvas.remove();
    },
  };
}

export interface PetEventMap {
  tap: {
    region: string;
    point: Point;
    attachment?: AttachmentTapEvent;
  };
  "attachment.tap": AttachmentTapEvent;
  "prop.tap": AttachmentTapEvent;
  pet: { intensity: number; point: Point };
  drag: { phase: "start" | "move" | "end"; point: Point; velocity: Point };
  "sleep.change": { sleeping: boolean; sleepiness: number };
  "prop.state": { state: string; previousState?: string };
  "attachments.change": { attachments: AttachmentRef[] };
  "sequence.end": SequenceEndEvent;
  "lifecycle.sleep": {
    reason: "paused" | "hidden" | "offscreen" | "active";
    running: boolean;
  };
}

export type PetController = ReturnType<typeof createPet>;
export function createPet(
  options: {
    container: HTMLElement;
    /** Rendering backend: "svg" (default, SVG + WebGL2 surface), "canvas" (Canvas2D), or a custom FrameRenderer / factory. */
    renderer?: PetRendererOption;
    debug?: boolean;
    reducedMotion?: boolean;
    rigConfig?: EngineOptions["rigConfig"];
    pose?: EngineOptions["pose"];
    transitionDuration?: EngineOptions["transitionDuration"];
    /** Seconds of inactivity before gently dozing off (default 18; set 0 to disable). */
    idleDozeAfter?: number;
    /** When true, the pet naturally glances around freely while idle (default false). */
    idleGlance?: boolean;
    /** Cap active render frame rate (e.g. 30 for low-power tray pets; omit/null for native display rate). */
    maxFps?: number | null;
    /** Optional lower frame rate while calmly sleeping/dozing (e.g. 15; snaps back instantly on interaction). */
    idleFps?: number | null;
    /** Automatically pause the rAF loop when scrolled out of viewport via IntersectionObserver (default false; opt in for long scrolling feeds/galleries). */
    pauseWhenOffscreen?: boolean;
    /** Automatically pause the rAF loop when document.hidden is true via visibilitychange (default true). */
    pauseWhenHidden?: boolean;
    /** Optional initial attachment instances when mounting directly with { rig, skin }. */
    attachments?: readonly AttachmentInstance[];
    onPet?: (intensity: number) => void;
    onTap?: () => void;
    onPropTap?: (event: AttachmentTapEvent) => void;
    onAttachmentTap?: (event: AttachmentTapEvent) => void;
    onSay?: (text: string, opts?: { ttl?: number }) => void;
  } & (
    | { rig: Rig; skin: unknown; registry?: never; config?: never }
    | { registry: PetRegistry; config: unknown; rig?: never; skin?: never }
  ),
) {
  const resolved = options.registry?.resolve(options.config);
  let idleDozeAfter = options.idleDozeAfter ?? 18;
  let reducedMotionOverride = options.reducedMotion;
  const normalizeFps = (
    fps: number | null | undefined,
    maxAllowed: number,
  ): number | null => {
    if (fps === null || fps === undefined) return null;
    if (typeof fps !== "number" || !Number.isFinite(fps) || fps <= 0) return null;
    return clamp(fps, 1, maxAllowed);
  };
  let maxFps = normalizeFps(options.maxFps, 120);
  let idleFps = normalizeFps(options.idleFps, 60);
  let pauseWhenOffscreen = options.pauseWhenOffscreen ?? false;
  let pauseWhenHidden = options.pauseWhenHidden ?? true;
  let inViewport = true;
  let renderedFrames = 0;
  const engine =
    resolved?.engine ??
    new PetEngine(options.rig!, options.skin, {
      transitionDuration: options.transitionDuration,
      rigConfig: options.rigConfig,
      pose: options.pose,
      idleDozeAfter,
    });
  if (resolved) engine.setIdleDozeAfter(idleDozeAfter, 0);

  const initialInstances: AttachmentInstance[] =
    resolved?.instances ?? [...(options.attachments ?? [])];
  let attachmentRefs: AttachmentRef[] =
    resolved?.config.attachments
      ? structuredClone(resolved.config.attachments)
      : initialInstances.map((inst) => ({
          id: inst.id,
          type: inst.attachment.id,
          version: 1,
          ...(inst.parameters ? { parameters: structuredClone(inst.parameters) } : {}),
          ...(inst.color ? { color: inst.color } : {}),
        }));
  const wardrobe = new WardrobeController(initialInstances);
  if (!resolved && initialInstances.length > 0) {
    engine.setHandGuide(resolveHandGuide(initialInstances));
    engine.setPropStates(resolvePropStates(initialInstances));
  }

  const listeners = new Map<keyof PetEventMap, Set<(payload: never) => void>>();
  const emitEvent = <K extends keyof PetEventMap>(
    type: K,
    payload: PetEventMap[K],
  ) => {
    const bucket = listeners.get(type);
    if (!bucket || bucket.size === 0) return;
    for (const fn of [...bucket]) {
      (fn as (p: PetEventMap[K]) => void)(payload);
    }
  };
  const on = <K extends keyof PetEventMap>(
    type: K,
    listener: (payload: PetEventMap[K]) => void,
  ): (() => void) => {
    let bucket = listeners.get(type);
    if (!bucket) {
      bucket = new Set();
      listeners.set(type, bucket);
    }
    bucket.add(listener as (payload: never) => void);
    return () => {
      bucket?.delete(listener as (payload: never) => void);
    };
  };

  const resolveAttachmentSpec = (
    input: AttachmentSpecInput,
  ): { ref: AttachmentRef; instance: AttachmentInstance } => {
    if (options.registry) {
      return options.registry.resolveAttachment(input);
    }
    if (input && typeof input === "object" && "attachment" in input) {
      const inst = input as AttachmentInstance;
      if (
        typeof inst.id !== "string" ||
        !/^[\w-]+$/.test(inst.id) ||
        !inst.attachment ||
        typeof inst.attachment.id !== "string"
      ) {
        throw new Error("Invalid attachment instance");
      }
      return {
        ref: {
          id: inst.id,
          type: inst.attachment.id,
          version: 1,
          ...(inst.parameters ? { parameters: structuredClone(inst.parameters) } : {}),
          ...(inst.color ? { color: inst.color } : {}),
        },
        instance: {
          id: inst.id,
          attachment: inst.attachment,
          ...(inst.parameters ? { parameters: structuredClone(inst.parameters) } : {}),
          ...(inst.color ? { color: inst.color } : {}),
        },
      };
    }
    throw new Error(
      "String/ref attachment lookup requires createPet({ registry, config })",
    );
  };

  const renderer: FrameRenderer =
    typeof options.renderer === "function"
      ? options.renderer(options.container, { debug: options.debug })
      : options.renderer && typeof options.renderer === "object"
        ? options.renderer
        : options.renderer === "canvas"
          ? createCanvasFrameRenderer(options.container, {
              debug: options.debug,
            })
          : createSvgRenderer(options.container, {
              debug: options.debug,
            });
  const surfaceEl = renderer.element;
  surfaceEl.setAttribute("role", "button");
  surfaceEl.setAttribute("tabindex", "0");
  surfaceEl.setAttribute(
    "aria-label",
    `${engine.getSkin().name}, interactive pet. Press Enter to greet.`,
  );
  if ("style" in surfaceEl) {
    (surfaceEl as HTMLElement | SVGElement).style.cssText =
      renderer.kind === "svg"
        ? "width:100%;height:100%;touch-action:none;display:block;cursor:grab;overflow:visible"
        : "width:100%;height:100%;touch-action:none;display:block;cursor:grab";
  }
  let dead = false,
    paused = false,
    time = 0,
    last = 0,
    lastRenderMs = 0,
    raf = 0,
    lastLifecycleReason: "paused" | "hidden" | "offscreen" | "active" = "active",
    pointer: number | null = null,
    start = { x: 0, y: 0 },
    prevPointer = { x: 0, y: 0, at: 0 },
    lastDragVel = { x: 0, y: 0 },
    moved = false,
    externalLookActive = false,
    pointerHovering = false,
    lastUserActiveAt = -10,
    wasSleeping = false,
    lastPropStateId = "idle";
  const idleGlanceState = options.idleGlance
    ? createIdleGlanceState(engine.getSkin().id)
    : null;
  let dragTarget = { x: 0, y: 0 },
    dragCurrent = { x: 0, y: 0 };
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const isReduced = () => reducedMotionOverride ?? media.matches;
  const springs = new SecondaryMotionSolver();
  const petting = new PettingDetector();
  const sequencePlayer = new SequencePlayer();
  let audioCtrl: AudioReactivityController | null = null;
  let lastDynamics = {};

  const syncAttachmentRefs = () => {
    attachmentRefs = wardrobe.getInstances().map((inst) => ({
      id: inst.id,
      type: inst.attachment.id,
      version: 1,
      ...(inst.parameters ? { parameters: structuredClone(inst.parameters) } : {}),
      ...(inst.color ? { color: inst.color } : {}),
    }));
  };

  const applyWardrobeChange = (
    commit: () => { added: AttachmentInstance[]; removed: AttachmentInstance[] },
    transition?: WardrobeTransitionOptions,
  ) => {
    const prevPropId = wardrobe
      .getInstances()
      .find((i) => i.attachment.mount === "character.prop")?.attachment.id;
    const prevSnapshot = wardrobe.getInstances();
    const { added, removed } = commit();
    const nextInstances = wardrobe.getInstances();
    // Atomic compatibility validation before syncing engine state
    try {
      wardrobe.compose(engine.sample(time, true), time, undefined, true);
    } catch (err) {
      wardrobe.set(prevSnapshot, time, { style: "none" });
      throw err;
    }
    syncAttachmentRefs();
    engine.setHandGuide(resolveHandGuide(nextInstances));
    engine.setPropStates(resolvePropStates(nextInstances));
    const nextPropId = nextInstances.find(
      (i) => i.attachment.mount === "character.prop",
    )?.attachment.id;
    if (prevPropId !== nextPropId && lastPropStateId !== "idle") {
      engine.clearPropState(time);
      const prev = lastPropStateId;
      lastPropStateId = "idle";
      emitEvent("prop.state", { state: "idle", previousState: prev });
    }
    if (
      !isReduced() &&
      transition?.style !== "none" &&
      (added.length > 0 || removed.length > 0)
    ) {
      springs.impulse(0, -1.6, 0);
    }
    emitEvent("attachments.change", {
      attachments: structuredClone(attachmentRefs),
    });
    draw();
  };

  const setPropStateInternal = (
    stateOrSignal: string | PropStateSignal | null | undefined,
  ) => {
    const prev = lastPropStateId;
    engine.setPropState(stateOrSignal, time);
    const nextId =
      !stateOrSignal
        ? "idle"
        : typeof stateOrSignal === "string"
          ? stateOrSignal.trim() || "idle"
          : stateOrSignal.state.trim() || "idle";
    if (nextId !== prev) {
      lastPropStateId = nextId;
      emitEvent("prop.state", { state: nextId, previousState: prev });
    }
    draw();
  };

  const interruptSequenceIfAllowed = () => {
    if (sequencePlayer.active && sequencePlayer.interruptible) {
      const ended = sequencePlayer.stop();
      if (ended) emitEvent("sequence.end", ended);
    }
  };

  const dispatchSequenceStep = (
    step: Exclude<PetSequence["steps"][number], { type: "wait" }>,
    at: number,
  ) => {
    if (step.type === "react") {
      engine.react(step.intent, at, step.duration);
    } else if (step.type === "pose") {
      engine.setPose(step.pose, at);
    } else if (step.type === "look") {
      engine.handle({ type: "hover", value: (step.attention ?? 1) > 0 }, at);
      engine.handle({ type: "look", value: step.point }, at);
    } else if (step.type === "prop.state") {
      setPropStateInternal({
        state: step.state,
        intensity: step.intensity,
        tempo: step.tempo,
        duration: step.duration,
      });
    } else if (step.type === "impulse") {
      engine.impulse(step, at);
      if (!isReduced()) {
        springs.impulse(
          (step.x ?? 0) * 2.2,
          (step.y ?? 0) * 2.2,
          (step.spin ?? 0) * 1.4,
        );
      }
    } else if (step.type === "hop") {
      engine.hop(step, at);
      if (!isReduced()) {
        springs.impulse(
          (step.dx ?? 0) * 1.8,
          -(step.height ?? 0.85) * 2.4,
          (step.dx ?? 0) * 1.2 + (step.spin ?? 0) * 1.4,
        );
      }
    } else if (step.type === "cue") {
      engine.emitCue(step.cue, at);
    } else if (step.type === "wear") {
      const { instance } = resolveAttachmentSpec(step.attachment);
      applyWardrobeChange(
        () => wardrobe.wear(instance, at, step.transition),
        step.transition,
      );
    } else if (step.type === "unwear") {
      applyWardrobeChange(
        () => wardrobe.unwear(step.target, at, step.transition),
        step.transition,
      );
    } else if (step.type === "say") {
      options.onSay?.(step.text, step.ttl ? { ttl: step.ttl } : undefined);
    }
  };

  const draw = (dt = 0) => {
    if (dead) return;
    const reduced = isReduced();
    const base = engine.sample(time, reduced);
    if (dt > 0 || reduced) {
      lastDynamics = springs.step(base, dt, reduced);
    }
    renderer.render(wardrobe.compose(base, time, lastDynamics, reduced));
    renderedFrames++;
    if (idleDozeAfter > 0) {
      const sleepNow = base.shapes.some((s) => s.id.startsWith("life-doze-z-"));
      if (sleepNow !== wasSleeping) {
        wasSleeping = sleepNow;
        emitEvent("sleep.change", {
          sleeping: sleepNow,
          sleepiness: sleepNow ? 1 : 0,
        });
      }
    }
    const curProp = engine.getPropState(time, reduced).state;
    if (curProp !== lastPropStateId) {
      const prev = lastPropStateId;
      lastPropStateId = curProp;
      emitEvent("prop.state", { state: curProp, previousState: prev });
    }
  };
  const isHiddenNow = () =>
    pauseWhenHidden && typeof document !== "undefined" && Boolean(document.hidden);
  const isOffscreenNow = () => pauseWhenOffscreen && !inViewport;
  const computeSleepReason = (): "paused" | "hidden" | "offscreen" | "active" => {
    if (paused) return "paused";
    if (isHiddenNow()) return "hidden";
    if (isOffscreenNow()) return "offscreen";
    return "active";
  };
  const getActiveFps = (): number | null => {
    const lowPowerIdle =
      idleFps !== null &&
      wasSleeping &&
      pointer === null &&
      !sequencePlayer.active;
    if (lowPowerIdle) {
      return maxFps !== null ? Math.min(maxFps, idleFps!) : idleFps;
    }
    return maxFps;
  };
  const tick = (ms: number) => {
    raf = 0;
    if (dead || computeSleepReason() !== "active") {
      last = 0;
      lastRenderMs = 0;
      return;
    }
    const capFps = getActiveFps();
    if (capFps !== null && lastRenderMs > 0) {
      const minInterval = 1000 / capFps;
      if (ms - lastRenderMs < minInterval - 0.5) {
        raf = requestAnimationFrame(tick);
        return;
      }
    }
    const dt = last ? Math.min((ms - last) / 1000, 0.08) : 0;
    time += dt;
    last = ms;
    lastRenderMs = ms;
    const seqEnded = sequencePlayer.advance(time, dispatchSequenceStep);
    if (seqEnded) emitEvent("sequence.end", seqEnded);
    const reduced = isReduced();
    const k = reduced ? 1 : 1 - Math.exp(-18 * dt);
    dragCurrent = {
      x: dragCurrent.x + (dragTarget.x - dragCurrent.x) * k,
      y: dragCurrent.y + (dragTarget.y - dragCurrent.y) * k,
    };
    engine.handle({ type: "drag", value: dragCurrent }, time);
    if (
      idleGlanceState &&
      dt > 0 &&
      !reduced &&
      !externalLookActive &&
      !pointerHovering &&
      pointer === null &&
      time - lastUserActiveAt > 1.2 &&
      !(idleDozeAfter > 0 && time - lastUserActiveAt > idleDozeAfter * 0.85)
    ) {
      const g = stepIdleGlance(idleGlanceState, dt);
      engine.handle({ type: "look", value: { x: g.x, y: g.y } }, time);
    }
    draw(dt);
    if (!dead && computeSleepReason() === "active") {
      raf = requestAnimationFrame(tick);
    }
  };
  const syncLoop = () => {
    if (dead) return;
    const reason = computeSleepReason();
    const shouldRun = reason === "active";
    if (shouldRun) {
      if (!raf) {
        last = 0;
        lastRenderMs = 0;
        raf = requestAnimationFrame(tick);
      }
    } else {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      last = 0;
      lastRenderMs = 0;
    }
    if (reason !== lastLifecycleReason) {
      lastLifecycleReason = reason;
      emitEvent("lifecycle.sleep", { reason, running: shouldRun });
    }
  };
  const abort = new AbortController(),
    signal = abort.signal;
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => syncLoop(), { signal });
  }
  let intersectionObserver: IntersectionObserver | null = null;
  const syncOffscreenObserver = () => {
    if (pauseWhenOffscreen) {
      if (!intersectionObserver && typeof IntersectionObserver !== "undefined") {
        intersectionObserver = new IntersectionObserver(
          (entries) => {
            const entry = entries[entries.length - 1];
            if (!entry) return;
            const nextInView = entry.isIntersecting || entry.intersectionRatio > 0;
            if (nextInView !== inViewport) {
              inViewport = nextInView;
              syncLoop();
              if (inViewport && !dead && !paused) draw();
            }
          },
          { rootMargin: "64px", threshold: 0 },
        );
        intersectionObserver.observe(options.container);
      }
    } else {
      if (intersectionObserver) {
        intersectionObserver.disconnect();
        intersectionObserver = null;
      }
      inViewport = true;
    }
  };
  syncOffscreenObserver();
  surfaceEl.addEventListener(
    "pointermove",
    (e: Event) => {
      const pe = e as PointerEvent;
      pointerHovering = true;
      lastUserActiveAt = time;
      const box = surfaceEl.getBoundingClientRect();
      if (!box.width || !box.height) return;
      if (!externalLookActive) {
        engine.handle(
          {
            type: "look",
            value: {
              x: clamp(((pe.clientX - box.left) / box.width) * 2 - 1),
              y: clamp(((pe.clientY - box.top) / box.height) * 2 - 1),
            },
          },
          time,
        );
      }
      if (pointer === pe.pointerId) {
        const dx = ((pe.clientX - start.x) / box.width) * 3,
          dy = ((pe.clientY - start.y) / box.height) * 3;
        const wasMoved = moved;
        moved ||= Math.hypot(pe.clientX - start.x, pe.clientY - start.y) > 5;
        dragTarget = { x: clamp(dx), y: clamp(dy) };
        const nowSec = performance.now() / 1000;
        const stepDt = Math.max(0.008, nowSec - prevPointer.at);
        const vx = clamp(
          ((pe.clientX - prevPointer.x) / Math.max(24, box.width)) / stepDt * 0.45,
          -3.5,
          3.5,
        );
        const vy = clamp(
          ((pe.clientY - prevPointer.y) / Math.max(24, box.height)) / stepDt * 0.45,
          -3.5,
          3.5,
        );
        prevPointer = { x: pe.clientX, y: pe.clientY, at: nowSec };
        lastDragVel = { x: vx, y: vy };
        if (moved) {
          if (!wasMoved) {
            interruptSequenceIfAllowed();
            emitEvent("drag", {
              phase: "start",
              point: dragTarget,
              velocity: lastDragVel,
            });
          } else {
            emitEvent("drag", {
              phase: "move",
              point: dragTarget,
              velocity: lastDragVel,
            });
          }
          if (!isReduced()) {
            engine.feedMotion({ vx: vx * 0.65, vy: vy * 0.65 }, time);
          }
        }
        if (paused) {
          dragCurrent = dragTarget;
          engine.handle({ type: "drag", value: dragCurrent }, time);
        }
      }
      const hit = renderer.hitTest(pe.clientX, pe.clientY);
      const stroke = petting.feed(
        pe.clientX,
        pe.clientY,
        performance.now() / 1000,
        hit?.point,
      );
      if (stroke) {
        engine.handle(
          { type: "pet", intensity: stroke.intensity, point: stroke.point },
          time,
        );
        if (!isReduced()) {
          springs.impulse(
            stroke.point.x * 0.45,
            0.55 * stroke.intensity,
            stroke.point.x * 0.3,
          );
        }
        options.onPet?.(stroke.intensity);
        emitEvent("pet", { intensity: stroke.intensity, point: stroke.point });
      }
      draw();
    },
    { signal },
  );
  surfaceEl.addEventListener(
    "pointerdown",
    (e: Event) => {
      const pe = e as PointerEvent;
      if (pointer !== null || pe.button !== 0) return;
      pointer = pe.pointerId;
      start = { x: pe.clientX, y: pe.clientY };
      prevPointer = { x: pe.clientX, y: pe.clientY, at: performance.now() / 1000 };
      lastDragVel = { x: 0, y: 0 };
      moved = false;
      try {
        surfaceEl.setPointerCapture(pointer);
      } catch {
        // Ignore synthetic or already-released pointer ids
      }
      engine.handle({ type: "press", value: true }, time);
      draw();
    },
    { signal },
  );
  const release = (e: Event) => {
    const pe = e as PointerEvent;
    if (pointer !== pe.pointerId) return;
    pointer = null;
    engine.handle({ type: "press", value: false }, time);
    if (moved) {
      emitEvent("drag", {
        phase: "end",
        point: dragTarget,
        velocity: lastDragVel,
      });
      if (
        !isReduced() &&
        Math.hypot(lastDragVel.x, lastDragVel.y) > 0.6
      ) {
        engine.impulse(
          {
            x: clamp(lastDragVel.x * 0.45, -2, 2),
            y: clamp(lastDragVel.y * 0.45, -2, 2),
            spin: clamp(lastDragVel.x * 0.35, -2, 2),
            squash: 0.45,
          },
          time,
        );
      }
    }
    dragTarget = { x: 0, y: 0 };
    if (paused) {
      dragCurrent = dragTarget;
      engine.handle({ type: "drag", value: dragCurrent }, time);
    }
    if (pe.type === "pointerup" && !moved) {
      interruptSequenceIfAllowed();
      const attHit = renderer.hitTestAttachment(pe.clientX, pe.clientY);
      const hit = renderer.hitTest(pe.clientX, pe.clientY);
      if (attHit) {
        if (!isReduced()) {
          springs.impulse(
            attHit.point.x * -1.4,
            2.1,
            attHit.point.x * 0.9,
            attHit.mount,
          );
        }
        options.onAttachmentTap?.(attHit);
        emitEvent("attachment.tap", attHit);
        if (attHit.mount === "character.prop") {
          options.onPropTap?.(attHit);
          emitEvent("prop.tap", attHit);
        }
      }
      if (!attHit || hit.region !== "outside") {
        engine.handle(
          {
            type: "tap",
            hit,
            at: performance.now() / 1000,
            choice: Math.random(),
          },
          time,
        );
        if (!isReduced()) {
          springs.impulse((hit?.point.x ?? 0) * -1.4, 2.4, (hit?.point.x ?? 0) * 0.9);
        }
      }
      options.onTap?.();
      emitEvent("tap", {
        region: hit.region,
        point: hit.point,
        ...(attHit ? { attachment: attHit } : {}),
      });
    }
    draw();
  };
  surfaceEl.addEventListener("pointerup", release, { signal });
  surfaceEl.addEventListener("pointercancel", release, { signal });
  surfaceEl.addEventListener("lostpointercapture", release, { signal });
  surfaceEl.addEventListener(
    "pointerleave",
    () => {
      pointerHovering = false;
      lastUserActiveAt = time;
      petting.reset();
      if (pointer === null && !externalLookActive) {
        engine.handle({ type: "hover", value: false }, time);
        draw();
      }
    },
    { signal },
  );
  surfaceEl.addEventListener(
    "keydown",
    (e: Event) => {
      const ke = e as KeyboardEvent;
      if (ke.key === "Enter" || ke.key === " ") {
        ke.preventDefault();
        engine.handle(
          { type: "tap", at: performance.now() / 1000, choice: Math.random() },
          time,
        );
        draw();
      }
    },
    { signal },
  );
  draw();
  syncLoop();
  return {
    getRenderer: () => renderer.kind,
    play(behavior: Behavior) {
      const accepted = engine.play(behavior, time);
      draw();
      return accepted;
    },
    stop() {
      engine.stop(time);
      draw();
    },
    /** Play a behavior on a named multi-track mixer layer (looping, pingpong, weight, fade, additive/override). */
    playLayer(behavior: Behavior, layerOptions?: BehaviorLayerOptions): string {
      const id = engine.playLayer(behavior, time, layerOptions);
      draw();
      return id;
    },
    /** Smoothly fade out and stop a named behavior mixer layer. */
    stopLayer(id: string, fadeOut?: number): boolean {
      const ok = engine.stopLayer(id, time, fadeOut);
      draw();
      return ok;
    },
    /** Stop all active behavior mixer layers. */
    stopAllLayers(fadeOut = 0) {
      engine.stopAllLayers(time, fadeOut);
      draw();
    },
    /** Smoothly ramp a named behavior mixer layer's blend weight to [0, 1]. */
    setLayerWeight(id: string, weight: number, rampSec = 0): boolean {
      const ok = engine.setLayerWeight(id, weight, time, rampSec);
      draw();
      return ok;
    },
    /** Inspect active behavior mixer layers and effective weights. */
    getLayers(): BehaviorLayerInfo[] {
      return engine.getLayers(time);
    },
    /** Set a host-defined numeric signal channel exposed to declarative scenes as `{ signal: "custom.<name>" }`. */
    setSignal(name: string, value: number) {
      engine.setSignal(name, value);
      if (paused) draw();
    },
    /** Clear a single custom signal channel. */
    clearSignal(name: string) {
      engine.clearSignal(name);
      if (paused) draw();
    },
    /** Clear all custom signal channels. */
    clearSignals() {
      engine.clearSignals();
      if (paused) draw();
    },
    getSignal(name: string) {
      return engine.getSignal(name);
    },
    getSignals() {
      return engine.getSignals();
    },
    /** Capture a pure JSON-serializable engine runtime state snapshot. */
    snapshot(): PetEngineSnapshot {
      return engine.snapshot();
    },
    /** Restore engine runtime state from a previously captured snapshot and re-render immediately. */
    restore(snap: PetEngineSnapshot) {
      engine.restore(snap);
      time = snap.lastEventTime;
      last = 0;
      draw();
    },
    setActivity(value: Activity) {
      engine.handle({ type: "activity", value }, time);
      draw();
    },
    setMood(value: Mood) {
      engine.handle({ type: "mood", value }, time);
      draw();
    },
    react(intent: SemanticIntent, duration?: number) {
      engine.react(intent, time, duration);
      if (!isReduced()) {
        if (intent === "success" || intent === "happy") springs.impulse(0, 2.6, 0.7);
        else if (intent === "startled" || intent === "alert") springs.impulse(0, -2.8, 1.2);
      }
      draw();
    },
    setAgentState(state: AgentState) {
      const profile = agentStateProfile(state);
      engine.react(profile.intent, time, profile.duration);
      if (!isReduced()) {
        if (profile.intent === "success") springs.impulse(0, 2.6, 0.7);
        else if (profile.intent === "alert") springs.impulse(0, -2.6, 1.1);
      }
      draw();
    },
    wake() {
      engine.handle({ type: "wake" }, time);
      draw();
    },
    setAudio(level: number, pulse = 0) {
      engine.handle({ type: "audio", level, pulse }, time);
      if (paused) draw();
    },
    async connectAudio(source: AudioSource, audioContext?: AudioContext) {
      if (!audioCtrl) {
        audioCtrl = createAudioReactivity((level, pulse) => {
          if (!dead) {
            engine.handle({ type: "audio", level, pulse }, time);
          }
        });
      }
      await audioCtrl.connect(source, audioContext);
    },
    async connectMicrophone() {
      if (!audioCtrl) {
        audioCtrl = createAudioReactivity((level, pulse) => {
          if (!dead) {
            engine.handle({ type: "audio", level, pulse }, time);
          }
        });
      }
      await audioCtrl.connectMicrophone();
    },
    disconnectAudio() {
      audioCtrl?.disconnect();
    },
    pet(intensity = 0.65, point = { x: 0, y: -0.35 }) {
      engine.handle({ type: "pet", intensity, point }, time);
      draw();
    },
    feedKey(signal: KeyInputSignal) {
      engine.handle({ type: "input.key", ...signal }, time);
      if (paused) draw();
    },
    feedPointer(signal: PointerInputSignal) {
      engine.handle({ type: "input.pointer", ...signal }, time);
      if (paused) draw();
    },
    setPrivacy(active: boolean) {
      engine.handle({ type: "privacy", active }, time);
      draw();
    },
    setPropState(stateOrSignal: string | PropStateSignal | null | undefined) {
      setPropStateInternal(stateOrSignal);
    },
    clearPropState() {
      setPropStateInternal("idle");
    },
    getPropStates(): PropStateSpec[] {
      return engine.getPropStates();
    },
    getPropState(): PropStateSnapshot {
      return engine.getPropState(time, isReduced());
    },
    /** Subscribe to typed interaction & lifecycle events; returns an unsubscribe callback. */
    on,
    /** Replace all worn attachments at runtime with smooth animated enter/exit swap transitions. */
    setAttachments(
      items: readonly AttachmentSpecInput[],
      transition?: WardrobeTransitionOptions,
    ) {
      const instances = items.map((item) => resolveAttachmentSpec(item).instance);
      applyWardrobeChange(
        () => wardrobe.set(instances, time, transition),
        transition,
      );
    },
    /** Equip one attachment or interactive prop at runtime, smoothly replacing any item on the same mount. */
    wear(
      item: AttachmentSpecInput,
      transition?: WardrobeTransitionOptions,
    ) {
      const { instance } = resolveAttachmentSpec(item);
      applyWardrobeChange(
        () => wardrobe.wear(instance, time, transition),
        transition,
      );
    },
    /** Remove attachments by instance id, attachment type id, or mount name with smooth exit animation. */
    unwear(idOrMount: string, transition?: WardrobeTransitionOptions) {
      applyWardrobeChange(
        () => wardrobe.unwear(idOrMount, time, transition),
        transition,
      );
    },
    /** Clear all worn attachments with smooth exit animation. */
    clearAttachments(transition?: WardrobeTransitionOptions) {
      applyWardrobeChange(() => wardrobe.clear(time, transition), transition);
    },
    /** Return current serializable attachment references. */
    getAttachments(): AttachmentRef[] {
      return structuredClone(attachmentRefs);
    },
    /** Inject a bounded 2nd-order physical jolt into the whole pet body and secondary mount springs. */
    impulse(signal: PhysicsImpulse) {
      engine.impulse(signal, time);
      if (!isReduced()) {
        springs.impulse(
          (signal.x ?? 0) * 2.2,
          (signal.y ?? 0) * 2.2,
          (signal.spin ?? 0) * 1.4,
        );
      }
      draw();
    },
    /** Feed external host velocity (e.g. moving a desktop window) for smooth inertial body lean and spring sway. */
    feedMotion(signal: BodyMotionSignal) {
      engine.feedMotion(signal, time);
      if (!isReduced()) {
        springs.impulse(
          clamp(-signal.vx * 0.35, -3, 3),
          clamp(-signal.vy * 0.35, -3, 3),
          clamp(-signal.vx * 0.25, -2, 2),
        );
      }
      if (paused) draw();
    },
    /** Feed host-driven active locomotion state (crouch, airborne forward lean/stretch, bottom-squash landing). */
    setLocomotion(signal: BodyLocomotionSignal | null) {
      engine.setLocomotion(signal, time);
      if (signal && !isReduced()) {
        const vx = signal.vx ?? 0;
        const vy = signal.vy ?? 0;
        if (Math.hypot(vx, vy) > 0.1 || signal.phase === "land") {
          springs.impulse(
            clamp(-vx * 0.28, -2.5, 2.5),
            clamp(-vy * 0.32 + (signal.phase === "land" ? 1.8 : 0), -2.5, 2.5),
            clamp(-vx * 0.22, -2, 2),
          );
        }
      }
      if (paused) draw();
    },
    /** Clear active host locomotion state smoothly back to idle. */
    clearLocomotion() {
      engine.clearLocomotion(time);
      if (paused) draw();
    },
    /** Trigger a self-contained directional hop (crouch -> parabolic arc -> bottom-squash landing). */
    hop(signal: HopSignal = {}) {
      engine.hop(signal, time);
      if (!isReduced()) {
        springs.impulse(
          (signal.dx ?? 0) * 1.8,
          -(signal.height ?? 0.85) * 2.4,
          (signal.dx ?? 0) * 1.2 + (signal.spin ?? 0) * 1.4,
        );
      }
      draw();
    },
    /** Apply directional soft-body contact squish (e.g. colliding with another pet or wall). */
    setContact(contact: BodyContactSignal | null) {
      engine.setContact(contact, time);
      if (paused) draw();
    },
    /** Apply up to 4 simultaneous directional soft-body contacts (e.g. pinched between multiple pets). */
    setContacts(contacts: readonly BodyContactSignal[]) {
      engine.setContacts(contacts, time);
      if (paused) draw();
    },
    /** Release active soft-body contact pressure with elastic pop-back wobble. */
    clearContact() {
      engine.clearContact(time);
      if (paused) draw();
    },
    /** Emit a pure vector transient cue anchored to any live mount (e.g. sparkle, heart, star, note, sweat, badge). */
    emitCue(signal: CueSignal) {
      engine.emitCue(signal, time);
      draw();
    },
    /** Clear all currently visible transient cues. */
    clearCues() {
      engine.clearCues();
      draw();
    },
    /** Play a declarative, interruptible choreography sequence (look, react, wear, propState, impulse, cue, wait). */
    playSequence(sequence: PetSequence): boolean {
      const res = sequencePlayer.play(sequence, time);
      if (res.ended) emitEvent("sequence.end", res.ended);
      if (res.started) {
        const ended = sequencePlayer.advance(time, dispatchSequenceStep);
        if (ended) emitEvent("sequence.end", ended);
        draw();
      }
      return res.started;
    },
    /** Stop any active choreography sequence immediately. */
    stopSequence() {
      const ended = sequencePlayer.stop();
      if (ended) emitEvent("sequence.end", ended);
    },
    /** Add or replace a 3D surface marking (painted brushstroke or decal) on the active skin without restarting animation. */
    addMarking(mark: SurfaceMark) {
      const curSkin = engine.getSkin();
      const nextMarkings = [
        ...(curSkin.markings ?? []).filter((m) => m.id !== mark.id),
        structuredClone(mark),
      ];
      engine.setCharacter(
        {
          skin: { ...curSkin, markings: nextMarkings },
          rigConfig: engine.getRigConfig(),
          pose: engine.getPose(),
        },
        time,
        { restart: false },
      );
      draw();
    },
    /** Remove a surface marking by id. */
    removeMarking(id: string) {
      const curSkin = engine.getSkin();
      const nextMarkings = (curSkin.markings ?? []).filter((m) => m.id !== id);
      engine.setCharacter(
        {
          skin: {
            ...curSkin,
            ...(nextMarkings.length ? { markings: nextMarkings } : { markings: undefined }),
          },
          rigConfig: engine.getRigConfig(),
          pose: engine.getPose(),
        },
        time,
        { restart: false },
      );
      draw();
    },
    /** Clear all surface markings on the active skin. */
    clearMarkings() {
      const curSkin = engine.getSkin();
      const { markings: _removed, ...rest } = curSkin;
      engine.setCharacter(
        {
          skin: rest,
          rigConfig: engine.getRigConfig(),
          pose: engine.getPose(),
        },
        time,
        { restart: false },
      );
      draw();
    },
    /** Return current skin surface markings. */
    getMarkings(): SurfaceMark[] {
      return structuredClone(engine.getSkin().markings ?? []);
    },
    /** Aim the pet's gaze toward any viewport client coordinate (ideal for multi-pet eye contact or UI pinning). */
    lookAtClientPoint(
      clientX: number,
      clientY: number,
      lookOpts: { attention?: number; radius?: number } = {},
    ) {
      const box = surfaceEl.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const cx = box.left + box.width * 0.5;
      const cy = box.top + box.height * 0.5;
      const rad = Math.max(24, lookOpts.radius ?? Math.max(box.width, box.height) * 1.1);
      const nx = clamp((clientX - cx) / rad, -1, 1);
      const ny = clamp((clientY - cy) / rad, -1, 1);
      const att = lookOpts.attention ?? 1;
      externalLookActive = att > 0;
      engine.handle({ type: "hover", value: att > 0 }, time);
      engine.handle({ type: "look", value: { x: nx, y: ny } }, time);
      if (paused) draw();
    },
    /** Release external gaze targeting and return smoothly to natural ambient gaze. */
    clearLookTarget() {
      externalLookActive = false;
      engine.handle({ type: "hover", value: false }, time);
      if (paused) draw();
    },
    /** Map any live mount point (e.g. "head.crown", "head.eyes", "hand.right") into viewport client coordinates. */
    getMountClientPoint(mountId: string, member?: string) {
      return renderer.getMountClientPoint(mountId, member);
    },
    /** Serialize the currently rendered SVG frame to a standalone SVG string (SVG renderer only). */
    toSvgString() {
      if (typeof renderer.toSvgString !== "function") {
        throw new Error(
          `toSvgString() is not supported by renderer "${renderer.kind}"`,
        );
      }
      return renderer.toSvgString();
    },
    /** Export the currently rendered canvas frame as a data URL (Canvas renderer or custom renderers that support it). */
    toDataURL(type = "image/png", quality?: number) {
      if (typeof renderer.toDataURL !== "function") {
        throw new Error(
          `toDataURL() is not supported by renderer "${renderer.kind}"`,
        );
      }
      return renderer.toDataURL(type, quality);
    },
    bindDomActivity(
      bindOptions: Omit<DomActivityOptions, "getTime" | "onEvent"> = {},
    ): DomActivityController {
      return bindDomActivity(engine, {
        ...bindOptions,
        getTime: () => time,
        onEvent: () => {
          if (paused) draw();
        },
      });
    },
    /** Hot-update skin, rigConfig, and/or pose in place without destroying DOM, WebGL2 state, or animation phase. */
    setCharacter(
      next: {
        skin?: unknown;
        rigConfig?: EngineOptions["rigConfig"];
        pose?: EngineOptions["pose"];
      },
      opts?: { restart?: boolean },
    ) {
      engine.setCharacter(
        {
          skin: (next.skin ?? engine.getSkin()) as Skin,
          rigConfig: next.rigConfig ?? engine.getRigConfig(),
          pose: next.pose ?? engine.getPose(),
        },
        time,
        { restart: opts?.restart ?? false },
      );
      surfaceEl.setAttribute(
        "aria-label",
        `${engine.getSkin().name}, interactive pet. Press Enter to greet.`,
      );
      draw();
    },
    /**
     * Hot-update a complete registry PetConfig in place (skin, rigConfig, pose, and attachments).
     * Returns true if applied without remounting, or false when the config targets a different rig.
     */
    setConfig(
      config: unknown,
      transition?: WardrobeTransitionOptions,
    ): boolean {
      if (!options.registry) {
        throw new Error(
          "setConfig requires createPet({ registry, config })",
        );
      }
      const nextResolved = options.registry.resolve(config);
      if (nextResolved.config.skin.rig !== engine.getSkin().rig) {
        return false;
      }
      engine.setCharacter(
        {
          skin: nextResolved.config.skin,
          rigConfig: nextResolved.config.rigConfig,
          pose: nextResolved.config.pose,
        },
        time,
        { restart: false },
      );
      surfaceEl.setAttribute(
        "aria-label",
        `${engine.getSkin().name}, interactive pet. Press Enter to greet.`,
      );
      applyWardrobeChange(
        () => wardrobe.set(nextResolved.instances, time, transition),
        transition,
      );
      return true;
    },
    /** Hot-update the active skin's multi-color gradient and/or parametric material tuning in place. */
    setSurface(surface: SkinSurfaceStyle | null) {
      const curSkin = engine.getSkin();
      let nextSkin: Skin;
      if (surface === null) {
        const { surface: _removed, ...rest } = curSkin;
        nextSkin = rest;
      } else {
        const clean = validateSkinSurfaceStyle(surface);
        nextSkin =
          clean.gradient || clean.params
            ? { ...curSkin, surface: clean }
            : (() => {
                const { surface: _removed, ...rest } = curSkin;
                return rest;
              })();
      }
      engine.setCharacter(
        {
          skin: nextSkin,
          rigConfig: engine.getRigConfig(),
          pose: engine.getPose(),
        },
        time,
        { restart: false },
      );
      draw();
    },
    setSkin(value: unknown) {
      engine.setSkin(value, time);
      surfaceEl.setAttribute(
        "aria-label",
        `${engine.getSkin().name}, interactive pet. Press Enter to greet.`,
      );
      draw();
    },
    setRigConfig: (value: NonNullable<EngineOptions["rigConfig"]>) => {
      engine.setRigConfig(value, time);
      draw();
    },
    setPose: (value: NonNullable<EngineOptions["pose"]>) => {
      engine.setPose(value, time);
      draw();
    },
    setIdleDozeAfter(seconds: number) {
      idleDozeAfter =
        typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0
          ? seconds
          : 0;
      engine.setIdleDozeAfter(idleDozeAfter, time);
      draw();
    },
    setReducedMotion(value: boolean | undefined) {
      reducedMotionOverride = value;
      draw();
    },
    setMaxFps(fps: number | null) {
      maxFps = normalizeFps(fps, 120);
      lastRenderMs = 0;
    },
    setIdleFps(fps: number | null) {
      idleFps = normalizeFps(fps, 60);
      lastRenderMs = 0;
    },
    setPauseWhenOffscreen(value: boolean) {
      pauseWhenOffscreen = Boolean(value);
      syncOffscreenObserver();
      syncLoop();
    },
    setPauseWhenHidden(value: boolean) {
      pauseWhenHidden = Boolean(value);
      syncLoop();
    },
    isRunning: () => raf !== 0,
    getPerformanceState: (): PetPerformanceState => ({
      running: raf !== 0,
      paused,
      offscreen: isOffscreenNow(),
      hidden: isHiddenNow(),
      sleeping: wasSleeping,
      maxFps,
      idleFps,
      activeFps: getActiveFps(),
      renderedFrames,
    }),
    getRigConfig: () => engine.getRigConfig(),
    getPose: () => engine.getPose(),
    getCharacter: () => engine.getCharacter(),
    exportSkin: () => engine.exportSkin(),
    exportConfig: (): PetConfig => ({
      version: 1,
      skin: engine.getSkin(),
      rigConfig: engine.getRigConfig(),
      pose: engine.getPose(),
      attachments: structuredClone(attachmentRefs),
    }),
    getSkin: () => engine.getSkin(),
    setDebug(value: boolean) {
      renderer.setDebug?.(value);
      draw();
    },
    setPaused(value: boolean) {
      paused = value;
      syncLoop();
      draw();
    },
    destroy() {
      if (dead) return;
      dead = true;
      intersectionObserver?.disconnect();
      intersectionObserver = null;
      audioCtrl?.destroy();
      audioCtrl = null;
      abort.abort();
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      renderer.destroy();
    },
  };
}
