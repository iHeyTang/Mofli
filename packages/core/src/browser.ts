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
  type Activity,
  type Mood,
  type SemanticIntent,
  type Frame,
  type Behavior,
  type EngineOptions,
  type KeyInputSignal,
  type PointerInputSignal,
  type PropStateSignal,
  type PropStateSnapshot,
  type PropStateSpec,
  type PhysicsImpulse,
  type BodyMotionSignal,
  type BodyContactSignal,
  type CueSignal,
  type Point,
  type SurfaceMark,
} from "./index.js";

export type AttachmentSpecInput = string | AttachmentRef | AttachmentInstance;

export interface AttachmentTapEvent {
  id: string;
  type: string;
  mount: string;
  point: Point;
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
}

export type PetController = ReturnType<typeof createPet>;
export function createPet(
  options: {
    container: HTMLElement;
    debug?: boolean;
    reducedMotion?: boolean;
    rigConfig?: EngineOptions["rigConfig"];
    pose?: EngineOptions["pose"];
    transitionDuration?: EngineOptions["transitionDuration"];
    /** Seconds of inactivity before gently dozing off (default 18; set 0 to disable). */
    idleDozeAfter?: number;
    /** When true, the pet naturally glances around freely while idle (default false). */
    idleGlance?: boolean;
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
  const idleDozeAfter = options.idleDozeAfter ?? 18;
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

  const renderer = createSvgRenderer(options.container, {
    debug: options.debug,
  });
  const svg = renderer.svg;
  svg.setAttribute("role", "button");
  svg.setAttribute("tabindex", "0");
  svg.setAttribute(
    "aria-label",
    `${engine.getSkin().name}, interactive pet. Press Enter to greet.`,
  );
  svg.style.cssText =
    "width:100%;height:100%;touch-action:none;display:block;cursor:grab;overflow:visible";
  let dead = false,
    paused = false,
    time = 0,
    last = 0,
    raf = 0,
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
      !(options.reducedMotion ?? media.matches) &&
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
      if (!(options.reducedMotion ?? media.matches)) {
        springs.impulse(
          (step.x ?? 0) * 2.2,
          (step.y ?? 0) * 2.2,
          (step.spin ?? 0) * 1.4,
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
    const reduced = options.reducedMotion ?? media.matches;
    const base = engine.sample(time, reduced);
    if (dt > 0 || reduced) {
      lastDynamics = springs.step(base, dt, reduced);
    }
    renderer.render(wardrobe.compose(base, time, lastDynamics, reduced));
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
  const tick = (ms: number) => {
    if (dead) return;
    const dt = last ? Math.min((ms - last) / 1000, 0.05) : 0;
    if (!paused && !document.hidden) time += dt;
    last = ms;
    if (!paused && !document.hidden) {
      const seqEnded = sequencePlayer.advance(time, dispatchSequenceStep);
      if (seqEnded) emitEvent("sequence.end", seqEnded);
      const k =
        (options.reducedMotion ?? media.matches) ? 1 : 1 - Math.exp(-18 * dt);
      dragCurrent = {
        x: dragCurrent.x + (dragTarget.x - dragCurrent.x) * k,
        y: dragCurrent.y + (dragTarget.y - dragCurrent.y) * k,
      };
      engine.handle({ type: "drag", value: dragCurrent }, time);
      if (
        idleGlanceState &&
        dt > 0 &&
        !(options.reducedMotion ?? media.matches) &&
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
    }
    raf = requestAnimationFrame(tick);
  };
  const abort = new AbortController(),
    signal = abort.signal;
  svg.addEventListener(
    "pointermove",
    (e) => {
      pointerHovering = true;
      lastUserActiveAt = time;
      const box = svg.getBoundingClientRect();
      if (!box.width || !box.height) return;
      if (!externalLookActive) {
        engine.handle(
          {
            type: "look",
            value: {
              x: clamp(((e.clientX - box.left) / box.width) * 2 - 1),
              y: clamp(((e.clientY - box.top) / box.height) * 2 - 1),
            },
          },
          time,
        );
      }
      if (pointer === e.pointerId) {
        const dx = ((e.clientX - start.x) / box.width) * 3,
          dy = ((e.clientY - start.y) / box.height) * 3;
        const wasMoved = moved;
        moved ||= Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5;
        dragTarget = { x: clamp(dx), y: clamp(dy) };
        const nowSec = performance.now() / 1000;
        const stepDt = Math.max(0.008, nowSec - prevPointer.at);
        const vx = clamp(
          ((e.clientX - prevPointer.x) / Math.max(24, box.width)) / stepDt * 0.45,
          -3.5,
          3.5,
        );
        const vy = clamp(
          ((e.clientY - prevPointer.y) / Math.max(24, box.height)) / stepDt * 0.45,
          -3.5,
          3.5,
        );
        prevPointer = { x: e.clientX, y: e.clientY, at: nowSec };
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
          if (!(options.reducedMotion ?? media.matches)) {
            engine.feedMotion({ vx: vx * 0.65, vy: vy * 0.65 }, time);
          }
        }
        if (paused) {
          dragCurrent = dragTarget;
          engine.handle({ type: "drag", value: dragCurrent }, time);
        }
      }
      const hit = renderer.hitTest(e.clientX, e.clientY);
      const stroke = petting.feed(
        e.clientX,
        e.clientY,
        performance.now() / 1000,
        hit?.point,
      );
      if (stroke) {
        engine.handle(
          { type: "pet", intensity: stroke.intensity, point: stroke.point },
          time,
        );
        if (!(options.reducedMotion ?? media.matches)) {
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
  svg.addEventListener(
    "pointerdown",
    (e) => {
      if (pointer !== null || e.button !== 0) return;
      pointer = e.pointerId;
      start = { x: e.clientX, y: e.clientY };
      prevPointer = { x: e.clientX, y: e.clientY, at: performance.now() / 1000 };
      lastDragVel = { x: 0, y: 0 };
      moved = false;
      try {
        svg.setPointerCapture(pointer);
      } catch {
        // Ignore synthetic or already-released pointer ids
      }
      engine.handle({ type: "press", value: true }, time);
      draw();
    },
    { signal },
  );
  const release = (e: PointerEvent) => {
    if (pointer !== e.pointerId) return;
    pointer = null;
    engine.handle({ type: "press", value: false }, time);
    if (moved) {
      emitEvent("drag", {
        phase: "end",
        point: dragTarget,
        velocity: lastDragVel,
      });
      if (
        !(options.reducedMotion ?? media.matches) &&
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
    if (e.type === "pointerup" && !moved) {
      interruptSequenceIfAllowed();
      const attHit = renderer.hitTestAttachment(e.clientX, e.clientY);
      const hit = renderer.hitTest(e.clientX, e.clientY);
      if (attHit) {
        if (!(options.reducedMotion ?? media.matches)) {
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
        if (!(options.reducedMotion ?? media.matches)) {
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
  svg.addEventListener("pointerup", release, { signal });
  svg.addEventListener("pointercancel", release, { signal });
  svg.addEventListener("lostpointercapture", release, { signal });
  svg.addEventListener(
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
  svg.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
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
  raf = requestAnimationFrame(tick);
  return {
    getRenderer: () => "svg" as const,
    play(behavior: Behavior) {
      const accepted = engine.play(behavior, time);
      draw();
      return accepted;
    },
    stop() {
      engine.stop(time);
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
      if (!(options.reducedMotion ?? media.matches)) {
        if (intent === "success" || intent === "happy") springs.impulse(0, 2.6, 0.7);
        else if (intent === "startled" || intent === "alert") springs.impulse(0, -2.8, 1.2);
      }
      draw();
    },
    setAgentState(state: AgentState) {
      const profile = agentStateProfile(state);
      engine.react(profile.intent, time, profile.duration);
      if (!(options.reducedMotion ?? media.matches)) {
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
      return engine.getPropState(time, options.reducedMotion ?? media.matches);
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
      if (!(options.reducedMotion ?? media.matches)) {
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
      if (!(options.reducedMotion ?? media.matches)) {
        springs.impulse(
          clamp(-signal.vx * 0.35, -3, 3),
          clamp(-signal.vy * 0.35, -3, 3),
          clamp(-signal.vx * 0.25, -2, 2),
        );
      }
      if (paused) draw();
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
      const box = svg.getBoundingClientRect();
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
    /** Serialize the currently rendered SVG frame to a standalone SVG string. */
    toSvgString() {
      return renderer.toSvgString();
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
    setSkin(value: unknown) {
      engine.setSkin(value, time);
      svg.setAttribute(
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
      renderer.setDebug(value);
      draw();
    },
    setPaused(value: boolean) {
      paused = value;
      draw();
    },
    destroy() {
      if (dead) return;
      dead = true;
      audioCtrl?.destroy();
      audioCtrl = null;
      abort.abort();
      cancelAnimationFrame(raf);
      renderer.destroy();
    },
  };
}
