import { PetRegistry, type PetConfig } from "./pet-config.js";
import { composeAttachments } from "./attachments.js";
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
  type Rig,
  type Activity,
  type Mood,
  type SemanticIntent,
  type Frame,
  type Behavior,
  type EngineOptions,
  type KeyInputSignal,
  type PointerInputSignal,
} from "./index.js";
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
    onPet?: (intensity: number) => void;
    onTap?: () => void;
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
    moved = false;
  let dragTarget = { x: 0, y: 0 },
    dragCurrent = { x: 0, y: 0 };
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const springs = new SecondaryMotionSolver();
  const petting = new PettingDetector();
  let audioCtrl: AudioReactivityController | null = null;
  let lastDynamics = {};
  const draw = (dt = 0) => {
    if (dead) return;
    const reduced = options.reducedMotion ?? media.matches;
    const base = engine.sample(time, reduced);
    if (dt > 0 || reduced) {
      lastDynamics = springs.step(base, dt, reduced);
    }
    renderer.render(
      composeAttachments(
        base,
        resolved?.instances ?? [],
        reduced ? 0 : time,
        lastDynamics,
      ),
    );
  };
  const tick = (ms: number) => {
    if (dead) return;
    const dt = last ? Math.min((ms - last) / 1000, 0.05) : 0;
    if (!paused && !document.hidden) time += dt;
    last = ms;
    if (!paused && !document.hidden) {
      const k =
        (options.reducedMotion ?? media.matches) ? 1 : 1 - Math.exp(-18 * dt);
      dragCurrent = {
        x: dragCurrent.x + (dragTarget.x - dragCurrent.x) * k,
        y: dragCurrent.y + (dragTarget.y - dragCurrent.y) * k,
      };
      engine.handle({ type: "drag", value: dragCurrent }, time);
      draw(dt);
    }
    raf = requestAnimationFrame(tick);
  };
  const abort = new AbortController(),
    signal = abort.signal;
  svg.addEventListener(
    "pointermove",
    (e) => {
      const box = svg.getBoundingClientRect();
      if (!box.width || !box.height) return;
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
      if (pointer === e.pointerId) {
        const dx = ((e.clientX - start.x) / box.width) * 3,
          dy = ((e.clientY - start.y) / box.height) * 3;
        moved ||= Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5;
        dragTarget = { x: clamp(dx), y: clamp(dy) };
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
      moved = false;
      svg.setPointerCapture(pointer);
      engine.handle({ type: "press", value: true }, time);
      draw();
    },
    { signal },
  );
  const release = (e: PointerEvent) => {
    if (pointer !== e.pointerId) return;
    pointer = null;
    engine.handle({ type: "press", value: false }, time);
    dragTarget = { x: 0, y: 0 };
    if (paused) {
      dragCurrent = dragTarget;
      engine.handle({ type: "drag", value: dragCurrent }, time);
    }
    if (e.type === "pointerup" && !moved) {
      const hit = renderer.hitTest(e.clientX, e.clientY);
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
      options.onTap?.();
    }
    draw();
  };
  svg.addEventListener("pointerup", release, { signal });
  svg.addEventListener("pointercancel", release, { signal });
  svg.addEventListener("lostpointercapture", release, { signal });
  svg.addEventListener(
    "pointerleave",
    () => {
      petting.reset();
      if (pointer === null) {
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
      attachments: structuredClone(resolved?.config.attachments ?? []),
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
