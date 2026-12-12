import {
  createAgentAdapter,
  type AgentState,
} from "./agent.js";
import type { AudioSource } from "./audio.js";
import {
  createPet,
  type AttachmentSpecInput,
  type AttachmentTapEvent,
  type PetController,
  type PetEventMap,
  type PetPerformanceState,
  type PetRendererOption,
} from "./browser.js";
import type { AttachmentRef, PetRegistry } from "./pet-config.js";
import type {
  BodyContactSignal,
  BodyLocomotionSignal,
  BodyMotionSignal,
  CueSignal,
  EngineOptions,
  HopSignal,
  PetSequence,
  PhysicsImpulse,
  PropStateSignal,
  PropStateSpec,
  Rig,
  SemanticIntent,
  SkinSurfaceStyle,
  WardrobeTransitionOptions,
} from "./index.js";

export type FloatingPetOptions = {
  /** Mount container (defaults to document.body). */
  parent?: HTMLElement;
  /** Pet viewport square size in px (default 124). */
  size?: number;
  /** Initial corner anchor (default "bottom-right"). */
  position?: "bottom-right" | "bottom-left";
  /** Edge margin in px (default 20). */
  offset?: { x?: number; y?: number };
  /** Allow dragging the widget to any screen position (default true). */
  draggable?: boolean;
  /** z-index of floating host (default 9999). */
  zIndex?: number;
  /** Rendering backend: "svg" (default), "canvas", or a custom FrameRenderer / factory. */
  renderer?: PetRendererOption;
  /** Idle seconds before gentle doze (default 18). */
  idleDozeAfter?: number;
  reducedMotion?: boolean;
  /** Cap active render frame rate (e.g. 30 for low-power floating widgets). */
  maxFps?: number | null;
  /** Lower frame rate while sleeping/dozing (e.g. 15). */
  idleFps?: number | null;
  pauseWhenOffscreen?: boolean;
  pauseWhenHidden?: boolean;
  rigConfig?: EngineOptions["rigConfig"];
  pose?: EngineOptions["pose"];
  onPet?: (intensity: number) => void;
  onTap?: () => void;
  onPropTap?: (event: AttachmentTapEvent) => void;
  onAttachmentTap?: (event: AttachmentTapEvent) => void;
} & (
  | { rig: Rig; skin: unknown; registry?: never; config?: never }
  | { registry: PetRegistry; config: unknown; rig?: never; skin?: never }
);

export interface FloatingPetController {
  readonly element: HTMLElement;
  readonly pet: PetController;
  say(text: string, options?: { stream?: boolean; ttl?: number }): void;
  clearBubble(): void;
  react(intent: SemanticIntent, duration?: number): void;
  setAgentState(state: AgentState, message?: string): void;
  setPropState(stateOrSignal: string | PropStateSignal | null | undefined): void;
  clearPropState(): void;
  getPropStates(): PropStateSpec[];
  setAttachments(
    items: readonly AttachmentSpecInput[],
    transition?: WardrobeTransitionOptions,
  ): void;
  wear(item: AttachmentSpecInput, transition?: WardrobeTransitionOptions): void;
  unwear(idOrMount: string, transition?: WardrobeTransitionOptions): void;
  clearAttachments(transition?: WardrobeTransitionOptions): void;
  getAttachments(): AttachmentRef[];
  impulse(signal: PhysicsImpulse): void;
  feedMotion(signal: BodyMotionSignal): void;
  setLocomotion(signal: BodyLocomotionSignal | null): void;
  clearLocomotion(): void;
  hop(signal?: HopSignal): void;
  setContact(contact: BodyContactSignal | null): void;
  setContacts(contacts: readonly BodyContactSignal[]): void;
  clearContact(): void;
  emitCue(signal: CueSignal): void;
  playSequence(sequence: PetSequence): boolean;
  stopSequence(): void;
  on<K extends keyof PetEventMap>(
    event: K,
    listener: (payload: PetEventMap[K]) => void,
  ): () => void;
  lookAtClientPoint(
    clientX: number,
    clientY: number,
    options?: { attention?: number; radius?: number },
  ): void;
  clearLookTarget(): void;
  getMountClientPoint(
    mountId: string,
    member?: string,
  ): { x: number; y: number; scale: number; visibility: number } | null;
  streamText(chunk: string): void;
  finishStream(nextState?: AgentState, options?: { keepBubbleMs?: number }): void;
  connectAudio(source: AudioSource, audioContext?: AudioContext): Promise<void>;
  connectMicrophone(): Promise<void>;
  setSurface(surface: SkinSurfaceStyle | null): void;
  setMaxFps(fps: number | null): void;
  setIdleFps(fps: number | null): void;
  getPerformanceState(): PetPerformanceState;
  setPosition(x: number, y: number): void;
  destroy(): void;
}

const WIDGET_CSS = `
:host {
  position: fixed;
  z-index: var(--mofli-z, 9999);
  pointer-events: none;
  user-select: none;
  -webkit-user-select: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
.shell {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}
.shell.left {
  align-items: flex-start;
}
.bubble {
  pointer-events: auto;
  max-width: 240px;
  min-width: 48px;
  padding: 9px 13px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.94);
  color: #181818;
  border: 1px solid rgba(24, 24, 24, 0.12);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
  font-size: 13px;
  line-height: 1.45;
  word-break: break-word;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  opacity: 0;
  transform: translateY(6px) scale(0.96);
  transition: opacity 0.2s ease, transform 0.2s ease;
  display: none;
}
.bubble.visible {
  display: block;
  opacity: 1;
  transform: translateY(0) scale(1);
}
.pet-wrap {
  pointer-events: auto;
  position: relative;
  border-radius: 999px;
}
.drag-pill {
  position: absolute;
  top: -6px;
  left: 50%;
  transform: translateX(-50%);
  width: 30px;
  height: 10px;
  border-radius: 999px;
  background: rgba(24, 24, 24, 0.14);
  cursor: grab;
  opacity: 0;
  transition: opacity 0.18s ease, background 0.18s ease;
  pointer-events: auto;
}
.pet-wrap:hover .drag-pill,
.drag-pill:active {
  opacity: 1;
}
.drag-pill:active {
  cursor: grabbing;
  background: rgba(24, 24, 24, 0.32);
}
`;

/**
 * Mount a floating, draggable corner companion with a streaming speech bubble and AI Agent bindings.
 */
export function createFloatingPet(
  options: FloatingPetOptions,
): FloatingPetController {
  const parent = options.parent ?? document.body;
  const size = Math.max(64, Math.min(320, options.size ?? 124));
  const corner = options.position ?? "bottom-right";
  const offX = options.offset?.x ?? 20;
  const offY = options.offset?.y ?? 20;
  const draggable = options.draggable !== false;

  const host = document.createElement("div");
  host.className = "mofli-floating-host";
  host.style.setProperty("--mofli-z", String(options.zIndex ?? 9999));
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = WIDGET_CSS;

  const shell = document.createElement("div");
  shell.className = corner === "bottom-left" ? "shell left" : "shell";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.setAttribute("role", "status");
  bubble.setAttribute("aria-live", "polite");

  const petWrap = document.createElement("div");
  petWrap.className = "pet-wrap";
  petWrap.style.width = `${size}px`;
  petWrap.style.height = `${size}px`;

  const dragPill = document.createElement("div");
  dragPill.className = "drag-pill";
  dragPill.setAttribute("title", "Drag companion");
  dragPill.setAttribute("aria-label", "Drag companion");

  const stage = document.createElement("div");
  stage.style.cssText = "width:100%;height:100%";

  if (draggable) petWrap.append(dragPill);
  petWrap.append(stage);
  shell.append(bubble, petWrap);
  shadow.append(style, shell);
  parent.append(host);

  const setPosition = (x: number, y: number) => {
    const maxX = Math.max(8, window.innerWidth - size - 8);
    const maxY = Math.max(8, window.innerHeight - size - 8);
    const cx = Math.max(8, Math.min(maxX, x));
    const cy = Math.max(8, Math.min(maxY, y));
    host.style.left = `${cx}px`;
    host.style.top = `${cy}px`;
    host.style.right = "auto";
    host.style.bottom = "auto";
    shell.className = cx < window.innerWidth / 2 ? "shell left" : "shell";
  };

  if (corner === "bottom-left") {
    host.style.left = `${offX}px`;
    host.style.bottom = `${offY}px`;
  } else {
    host.style.right = `${offX}px`;
    host.style.bottom = `${offY}px`;
  }

  const pet = options.registry
    ? createPet({
        container: stage,
        renderer: options.renderer,
        registry: options.registry,
        config: options.config,
        reducedMotion: options.reducedMotion,
        idleDozeAfter: options.idleDozeAfter,
        maxFps: options.maxFps,
        idleFps: options.idleFps,
        pauseWhenOffscreen: options.pauseWhenOffscreen,
        pauseWhenHidden: options.pauseWhenHidden,
        onPet: options.onPet,
        onTap: options.onTap,
        onPropTap: options.onPropTap,
        onAttachmentTap: options.onAttachmentTap,
        onSay: (text, opts) => say(text, opts),
      })
    : createPet({
        container: stage,
        renderer: options.renderer,
        rig: options.rig!,
        skin: options.skin,
        reducedMotion: options.reducedMotion,
        rigConfig: options.rigConfig,
        pose: options.pose,
        idleDozeAfter: options.idleDozeAfter,
        maxFps: options.maxFps,
        idleFps: options.idleFps,
        pauseWhenOffscreen: options.pauseWhenOffscreen,
        pauseWhenHidden: options.pauseWhenHidden,
        onPet: options.onPet,
        onTap: options.onTap,
        onPropTap: options.onPropTap,
        onAttachmentTap: options.onAttachmentTap,
        onSay: (text, opts) => say(text, opts),
      });

  let bubbleTimer: ReturnType<typeof setTimeout> | null = null;
  let typeTimer: ReturnType<typeof setInterval> | null = null;
  let targetText = "";
  let shownLen = 0;

  const stopBubbleTimers = () => {
    if (bubbleTimer) {
      clearTimeout(bubbleTimer);
      bubbleTimer = null;
    }
    if (typeTimer) {
      clearInterval(typeTimer);
      typeTimer = null;
    }
  };

  const clearBubble = () => {
    stopBubbleTimers();
    targetText = "";
    shownLen = 0;
    bubble.textContent = "";
    bubble.classList.remove("visible");
  };

  const say = (text: string, opts?: { stream?: boolean; ttl?: number }) => {
    const clean = String(text ?? "");
    if (!clean.trim()) {
      clearBubble();
      return;
    }
    if (bubbleTimer) {
      clearTimeout(bubbleTimer);
      bubbleTimer = null;
    }
    bubble.classList.add("visible");
    if (opts?.stream) {
      targetText = clean;
      if (!typeTimer) {
        typeTimer = setInterval(() => {
          if (shownLen >= targetText.length) {
            if (typeTimer) {
              clearInterval(typeTimer);
              typeTimer = null;
            }
            return;
          }
          shownLen = Math.min(targetText.length, shownLen + 2);
          bubble.textContent = targetText.slice(0, shownLen);
        }, 24);
      }
    } else {
      if (typeTimer) {
        clearInterval(typeTimer);
        typeTimer = null;
      }
      targetText = clean;
      shownLen = clean.length;
      bubble.textContent = clean;
    }
    if (opts?.ttl && opts.ttl > 0) {
      bubbleTimer = setTimeout(clearBubble, opts.ttl);
    }
  };

  const adapter = createAgentAdapter({
    react: (intent, duration) => pet.react(intent, duration),
    say,
    clearBubble,
  });

  // Widget drag support via top drag handle (with live motion inertia!)
  const abort = new AbortController();
  if (draggable) {
    let dragging: {
      id: number;
      dx: number;
      dy: number;
      lastX: number;
      lastY: number;
      lastAt: number;
      vx: number;
      vy: number;
    } | null = null;
    dragPill.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const rect = host.getBoundingClientRect();
        dragging = {
          id: e.pointerId,
          dx: e.clientX - rect.left,
          dy: e.clientY - rect.top,
          lastX: e.clientX,
          lastY: e.clientY,
          lastAt: performance.now() / 1000,
          vx: 0,
          vy: 0,
        };
        try {
          dragPill.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic or already-released pointer ids
        }
      },
      { signal: abort.signal },
    );
    dragPill.addEventListener(
      "pointermove",
      (e) => {
        if (!dragging || e.pointerId !== dragging.id) return;
        const nowSec = performance.now() / 1000;
        const dt = Math.max(0.008, nowSec - dragging.lastAt);
        const vx = Math.max(-3.5, Math.min(3.5, ((e.clientX - dragging.lastX) / size) / dt * 0.45));
        const vy = Math.max(-3.5, Math.min(3.5, ((e.clientY - dragging.lastY) / size) / dt * 0.45));
        dragging.lastX = e.clientX;
        dragging.lastY = e.clientY;
        dragging.lastAt = nowSec;
        dragging.vx = vx;
        dragging.vy = vy;
        setPosition(e.clientX - dragging.dx, e.clientY - dragging.dy);
        pet.feedMotion({ vx, vy });
      },
      { signal: abort.signal },
    );
    const stopDrag = (e: PointerEvent) => {
      if (dragging && e.pointerId === dragging.id) {
        if (Math.hypot(dragging.vx, dragging.vy) > 0.7) {
          pet.impulse({
            x: dragging.vx * 0.4,
            y: dragging.vy * 0.4,
            spin: dragging.vx * 0.35,
            squash: 0.4,
          });
        }
        dragging = null;
      }
    };
    dragPill.addEventListener("pointerup", stopDrag, { signal: abort.signal });
    dragPill.addEventListener("pointercancel", stopDrag, { signal: abort.signal });
  }

  return {
    element: host,
    pet,
    say,
    clearBubble,
    react: (intent, duration) => pet.react(intent, duration),
    setAgentState: (state, message) => adapter.setState(state, message),
    setPropState: (stateOrSignal) => pet.setPropState(stateOrSignal),
    clearPropState: () => pet.clearPropState(),
    getPropStates: () => pet.getPropStates(),
    setAttachments: (items, tr) => pet.setAttachments(items, tr),
    wear: (item, tr) => pet.wear(item, tr),
    unwear: (target, tr) => pet.unwear(target, tr),
    clearAttachments: (tr) => pet.clearAttachments(tr),
    getAttachments: () => pet.getAttachments(),
    impulse: (sig) => pet.impulse(sig),
    feedMotion: (sig) => pet.feedMotion(sig),
    setLocomotion: (sig) => pet.setLocomotion(sig),
    clearLocomotion: () => pet.clearLocomotion(),
    hop: (sig) => pet.hop(sig),
    setContact: (contact) => pet.setContact(contact),
    setContacts: (contacts) => pet.setContacts(contacts),
    clearContact: () => pet.clearContact(),
    emitCue: (sig) => pet.emitCue(sig),
    playSequence: (seq) => pet.playSequence(seq),
    stopSequence: () => pet.stopSequence(),
    on: (ev, fn) => pet.on(ev, fn),
    lookAtClientPoint: (x, y, opts) => pet.lookAtClientPoint(x, y, opts),
    clearLookTarget: () => pet.clearLookTarget(),
    getMountClientPoint: (m, mem) => pet.getMountClientPoint(m, mem),
    streamText: (chunk) => adapter.streamText(chunk),
    finishStream: (nextState, opts) => adapter.finishStream(nextState, opts),
    connectAudio: (source, ctx) => pet.connectAudio(source, ctx),
    connectMicrophone: () => pet.connectMicrophone(),
    setSurface: (surface) => pet.setSurface(surface),
    setMaxFps: (fps) => pet.setMaxFps(fps),
    setIdleFps: (fps) => pet.setIdleFps(fps),
    getPerformanceState: () => pet.getPerformanceState(),
    setPosition,
    destroy() {
      abort.abort();
      stopBubbleTimers();
      pet.destroy();
      host.remove();
    },
  };
}
