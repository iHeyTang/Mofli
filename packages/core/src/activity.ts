import type { Point } from "./index.js";

export type InputHandSide = "left" | "right" | "both";
export type KeyAccent = "normal" | "confirm" | "space" | "esc";
export type PointerButton = "left" | "right" | "middle";
export type HandActivityMode = "rest" | "key" | "pointer" | "privacy";

export interface KeyInputSignal {
  hand: InputHandSide;
  /** Optional normalized strike coordinate in [-1, 1] x [-1, 1]. */
  pos?: Point;
  accent?: KeyAccent;
  /** true = key press/hold, false = key release, omitted = instant tap pulse. */
  pressed?: boolean;
  /**
   * Optional short physical keycap legend for visual keycap popups (e.g. "A", "↵", "␣", "ESC").
   * Sanitized to max 5 printable chars and automatically wiped whenever privacy shield is active.
   */
  label?: string;
}

export interface FloatingKeyState {
  id: number;
  /** Normalized keyboard coordinate in [-1, 1] x [-1, 1]. */
  pos: Point;
  hand: InputHandSide;
  accent: KeyAccent;
  /** Short physical keycap legend, if provided. */
  label?: string;
  /** Elapsed seconds since keycap launched. */
  age: number;
  /** Lifetime in seconds. */
  duration: number;
  /** Normalized progress in [0, 1]. */
  progress: number;
}

export interface PointerInputSignal {
  /** Normalized pointer direction/position in [-1, 1] x [-1, 1]. */
  point: Point;
  button?: PointerButton;
  pressed?: boolean;
  /** Normalized scroll impulse in [-1, 1]. */
  scroll?: number;
}

export interface HandActivityState {
  /** Normalized hand target in [-1, 1] x [-1, 1]. */
  x: number;
  y: number;
  /** Smooth downward press intensity 0..1 (1 = fully tapped down). */
  press: number;
  /** Subtle horizontal strike tilt (-1..1). */
  tilt: number;
  /** Current driving mode for this hand. */
  mode: HandActivityMode;
  /** Seconds since this hand last tapped (Infinity if never tapped). */
  sinceTap: number;
}

/** Declarative local-space zone describing how one hand rests on or operates a mounted prop. */
export interface HandZoneTarget {
  /** Base position in prop mount local units (normalized by host radius). */
  rest: Point;
  /** Optional travel half-extents along local X/Y driven by normalized [-1, 1] input. */
  span?: Point;
  /** Optional local in-plane tilt bias in radians. */
  tilt?: number;
  /** Local displacement when pressing/tapping/strumming (defaults to downward tap { x: 0, y: 0.14 }). */
  pressOffset?: Point;
}

/**
 * Pure declarative hand-interaction contract optionally declared by an Attachment.
 * Lets any rig's hands automatically hold, tap, glide, or strum diverse props without
 * coupling rig code to specific attachments.
 */
export interface HandPoseGuide {
  /** Mount coordinate space in which target coordinates are authored (defaults to "character.prop"). */
  mount?: string;
  /** Uniform scale multiplier applied from the worn instance's size parameter (defaults to 1). */
  scale?: number;
  /** How strongly resting hands adopt leftRest/rightRest when idle (0..1, default 0.8). */
  restStrength?: number;
  /** Resting pose for left hand on this prop. */
  leftRest?: HandZoneTarget;
  /** Resting pose for right hand on this prop. */
  rightRest?: HandZoneTarget;
  /** Keyboard/primary active zone for left hand (defaults to leftRest). */
  leftKey?: HandZoneTarget;
  /** Keyboard/primary active zone for right hand (defaults to rightRest). */
  rightKey?: HandZoneTarget;
  /** Pointer/secondary active zone for right hand (mouse, trackpad, stylus, strum). */
  rightPointer?: HandZoneTarget;
  /** When true, both hands smoothly glide together into their active zone using engageWeight (e.g. lifting a camera to face level). */
  coupledLift?: boolean;
}

export interface InputActivityState {
  /** Smooth keyboard typing intensity 0..1. */
  typingEnergy: number;
  /** Decaying pulse 0..1 on confirm/space accents. */
  celebratePulse: number;
  /** Whether privacy shield (cover eyes, ignore keys) is currently active. */
  privacyActive: boolean;
  /** Smooth 0..1 cover-eyes blend factor. */
  privacy: number;
  /** Left hand kinematic target. */
  leftHand: HandActivityState;
  /** Right hand kinematic target. */
  rightHand: HandActivityState;
  /** Smooth 0..1 blend weight for right hand transitioning smoothly onto/off pointer zone. */
  pointerWeight: number;
  /** Smooth 0..1 two-handed prop engagement envelope (rises smoothly on input, holds across bursts, lowers smoothly when idle). */
  engageWeight: number;
  /** Smoothed normalized pointer position in [-1, 1] x [-1, 1]. */
  pointer: Point;
  /** Smooth pointer button press envelopes (0..1). */
  pointerLeft: number;
  pointerRight: number;
  /** Decaying scroll impulse (-1..1). */
  scrollPulse: number;
  /** Smooth desk/keyboard vertical cushion recoil (0..1). */
  deskRecoil: number;
  /** Last struck normalized key position in [-1, 1] x [-1, 1], if active. */
  lastKeyPos?: Point;
  /** Last key accent, if active. */
  lastKeyAccent?: KeyAccent;
  /** Smooth highlight intensity (0..1) for lastKeyPos. */
  keyHighlight: number;
  /** Active floating keycap popups for recent keystrokes (always empty during privacy shield). */
  floatingKeys: readonly FloatingKeyState[];
  /** Seconds since the last keystroke (Infinity if none). */
  sinceKey: number;
  /** Seconds since the last pointer activity (Infinity if none). */
  sincePointer: number;
  /** True when real-time input activity is actively driving pose/props. */
  active: boolean;
}

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const u = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return u * u * (3 - 2 * u);
};

const MIN_PRESS_HOLD = 0.088;
const MAX_PRESS_HOLD = 1.6;
const PRIVACY_TRANSITION = 0.22;

const REST_LEFT_POS: Point = { x: -0.45, y: 0.05 };
const REST_RIGHT_POS: Point = { x: 0.45, y: 0.05 };

export const IDLE_INPUT_ACTIVITY: Readonly<InputActivityState> = Object.freeze({
  typingEnergy: 0,
  celebratePulse: 0,
  privacyActive: false,
  privacy: 0,
  leftHand: Object.freeze({
    x: REST_LEFT_POS.x,
    y: REST_LEFT_POS.y,
    press: 0,
    tilt: 0,
    mode: "rest" as const,
    sinceTap: Infinity,
  }),
  rightHand: Object.freeze({
    x: REST_RIGHT_POS.x,
    y: REST_RIGHT_POS.y,
    press: 0,
    tilt: 0,
    mode: "rest" as const,
    sinceTap: Infinity,
  }),
  pointerWeight: 0,
  engageWeight: 0,
  pointer: Object.freeze({ x: 0, y: 0 }),
  pointerLeft: 0,
  pointerRight: 0,
  scrollPulse: 0,
  deskRecoil: 0,
  keyHighlight: 0,
  floatingKeys: Object.freeze([]),
  sinceKey: Infinity,
  sincePointer: Infinity,
  active: false,
});

interface KeyPopRecord {
  id: number;
  at: number;
  duration: number;
  pos: Point;
  hand: InputHandSide;
  accent: KeyAccent;
  label?: string;
}

function sanitizeKeyLabel(raw?: string): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 5);
  if (!cleaned) return undefined;
  return /^[a-z0-9\-=[\];',./\\`^]+$/i.test(cleaned)
    ? cleaned.toUpperCase()
    : cleaned;
}

interface HandTrack {
  rest: Point;
  from: Point;
  target: Point;
  movedAt: number;
  tapAt: number;
  releaseAt: number;
  held: boolean;
  tiltPeak: number;
}

interface ButtonTrack {
  downAt: number;
  releaseAt: number;
  held: boolean;
}

function createHandTrack(rest: Point): HandTrack {
  return {
    rest: { ...rest },
    from: { ...rest },
    target: { ...rest },
    movedAt: -100,
    tapAt: -100,
    releaseAt: -100,
    held: false,
    tiltPeak: 0,
  };
}

function createButtonTrack(): ButtonTrack {
  return { downAt: -100, releaseAt: -100, held: false };
}

function evalButtonPress(track: ButtonTrack, time: number): number {
  if (track.downAt < 0 || time < track.downAt) return 0;
  const elapsed = time - track.downAt;
  const attack = clamp(elapsed / 0.022, 0, 1);
  const autoRelease = track.downAt + MAX_PRESS_HOLD;
  const effectiveRelease = track.held
    ? autoRelease
    : Math.min(autoRelease, track.releaseAt);
  if (time <= effectiveRelease) return attack;
  const v = attack * Math.exp(-(time - effectiveRelease) * 18);
  return v < 0.004 ? 0 : v;
}

function evalHandPos(track: HandTrack, time: number): Point {
  if (track.movedAt < 0 || time < track.movedAt) return { ...track.rest };
  const dt = time - track.movedAt;
  const k = 1 - Math.exp(-16 * dt);
  let x = lerp(track.from.x, track.target.x, k);
  let y = lerp(track.from.y, track.target.y, k);
  // Gently relax back toward home rest after 1.15s of inactivity on this hand
  const sinceTap = track.tapAt >= 0 ? Math.max(0, time - track.tapAt) : Infinity;
  if (!track.held && sinceTap > 1.15) {
    const relax = smoothstep(1.15, 1.85, sinceTap);
    x = lerp(x, track.rest.x, relax);
    y = lerp(y, track.rest.y, relax);
  }
  return { x, y };
}

function evalHandPress(track: HandTrack, time: number): number {
  if (track.tapAt < 0 || time < track.tapAt) return 0;
  const elapsed = time - track.tapAt;
  const attack = clamp(elapsed / 0.024, 0, 1);
  const autoRelease = track.tapAt + MAX_PRESS_HOLD;
  const effectiveRelease = track.held
    ? autoRelease
    : Math.min(autoRelease, track.releaseAt);
  if (time <= effectiveRelease) return attack;
  const v = attack * Math.exp(-(time - effectiveRelease) * 18);
  return v < 0.004 ? 0 : v;
}

/**
 * Pure, deterministic, environment-independent input activity kinematics solver.
 * Evaluates analytically at any monotonic time without internal timers or DOM state.
 */
export class InputActivityTracker {
  private left = createHandTrack(REST_LEFT_POS);
  private right = createHandTrack(REST_RIGHT_POS);
  private keyTimes: number[] = [];
  private keyPops: KeyPopRecord[] = [];
  private nextPopId = 1;
  private lastKeyAt = -100;
  private lastKeyPos: Point | undefined;
  private lastKeyAccent: KeyAccent | undefined;
  private celebratePeak = 0;
  private celebrateAt = -100;
  private recoilPeak = 0;
  private recoilAt = -100;

  private pointerFrom: Point = { x: 0, y: 0 };
  private pointerTarget: Point = { x: 0, y: 0 };
  private pointerAt = -100;
  private lastPointerAt = -100;
  private ptrWeightFrom = 0;
  private ptrWeightTarget = 0;
  private ptrWeightAt = -100;
  private mouseLeft = createButtonTrack();
  private mouseRight = createButtonTrack();
  private scrollPeak = 0;
  private scrollAt = -100;

  private privacyActive = false;
  private privacyFrom = 0;
  private privacyTarget = 0;
  private privacyAt = -100;
  private engageFrom = 0;
  private engageTarget: 0 | 1 = 0;
  private engageAt = -100;
  private engageHoldUntil = -100;

  private evalEngage(time: number, reducedMotion = false): number {
    if (reducedMotion || this.engageAt < 0 || time <= this.engageAt) {
      return reducedMotion ? 0 : this.engageFrom;
    }
    if (this.engageTarget === 0) {
      const u = smoothstep(0, 0.22, time - this.engageAt);
      return lerp(this.engageFrom, 0, u);
    }
    const riseDur = 0.16;
    if (time < this.engageHoldUntil) {
      const u = clamp((time - this.engageAt) / riseDur, 0, 1);
      const ease = 1 - Math.pow(1 - u, 3);
      return lerp(this.engageFrom, 1, ease);
    }
    const holdU = clamp((this.engageHoldUntil - this.engageAt) / riseDur, 0, 1);
    const holdVal = lerp(this.engageFrom, 1, 1 - Math.pow(1 - holdU, 3));
    const downU = smoothstep(0, 0.34, time - this.engageHoldUntil);
    return lerp(holdVal, 0, downU);
  }

  private triggerEngage(time: number) {
    this.engageFrom = this.evalEngage(time);
    this.engageTarget = 1;
    this.engageAt = time;
    this.engageHoldUntil = time + 0.85;
  }

  private clearEngage(time: number) {
    this.engageFrom = this.evalEngage(time);
    this.engageTarget = 0;
    this.engageAt = time;
    this.engageHoldUntil = time;
  }

  private evalPrivacy(time: number, reducedMotion = false): number {
    if (reducedMotion) return this.privacyTarget;
    if (this.privacyAt < 0 || time <= this.privacyAt) return this.privacyFrom;
    const u = smoothstep(0, PRIVACY_TRANSITION, time - this.privacyAt);
    return lerp(this.privacyFrom, this.privacyTarget, u);
  }

  private evalPointer(time: number): Point {
    if (this.pointerAt < 0 || time <= this.pointerAt)
      return { ...this.pointerFrom };
    const k = 1 - Math.exp(-16 * (time - this.pointerAt));
    return {
      x: lerp(this.pointerFrom.x, this.pointerTarget.x, k),
      y: lerp(this.pointerFrom.y, this.pointerTarget.y, k),
    };
  }

  private evalPtrWeight(time: number): number {
    if (this.ptrWeightAt < 0 || time <= this.ptrWeightAt)
      return this.ptrWeightFrom;
    const dur = this.ptrWeightTarget > this.ptrWeightFrom ? 0.16 : 0.14;
    const u = clamp((time - this.ptrWeightAt) / dur, 0, 1);
    const ease = 1 - Math.pow(1 - u, 3);
    return lerp(this.ptrWeightFrom, this.ptrWeightTarget, ease);
  }

  private setPtrWeightTarget(target: 0 | 1, time: number) {
    if (this.ptrWeightTarget === target) return;
    this.ptrWeightFrom = this.evalPtrWeight(time);
    this.ptrWeightTarget = target;
    this.ptrWeightAt = time;
  }

  isPrivacyActive(): boolean {
    return this.privacyActive;
  }

  handlePrivacy(active: boolean, time: number): boolean {
    const next = Boolean(active);
    if (next === this.privacyActive) return false;
    this.privacyFrom = this.evalPrivacy(time);
    this.privacyActive = next;
    this.privacyTarget = next ? 1 : 0;
    this.privacyAt = time;
    if (next) {
      // Hard privacy guarantee: clear all pending key traces immediately
      this.left.held = false;
      this.right.held = false;
      this.left.releaseAt = Math.min(this.left.releaseAt, time);
      this.right.releaseAt = Math.min(this.right.releaseAt, time);
      this.keyTimes = [];
      this.keyPops = [];
      this.lastKeyAt = -100;
      this.lastKeyPos = undefined;
      this.lastKeyAccent = undefined;
      this.recoilPeak = 0;
      this.recoilAt = -100;
      this.celebratePeak = 0;
      this.celebrateAt = -100;
      this.clearEngage(time);
    }
    return true;
  }

  handleKey(signal: KeyInputSignal, time: number): boolean {
    if (this.privacyActive) return false;
    if (
      signal.hand !== "left" &&
      signal.hand !== "right" &&
      signal.hand !== "both"
    ) {
      return false;
    }

    const releaseOnly = signal.pressed === false;
    const releaseHand = (track: HandTrack) => {
      track.held = false;
      track.releaseAt = Math.max(track.tapAt + MIN_PRESS_HOLD, time);
    };

    if (releaseOnly) {
      if (signal.hand === "left" || signal.hand === "both")
        releaseHand(this.left);
      if (signal.hand === "right" || signal.hand === "both")
        releaseHand(this.right);
      return true;
    }

    const hasPos =
      signal.pos !== undefined &&
      Number.isFinite(signal.pos.x) &&
      Number.isFinite(signal.pos.y);
    const defaultPos: Point =
      signal.hand === "left"
        ? { x: -0.45, y: 0.05 }
        : signal.hand === "right"
          ? { x: 0.45, y: 0.05 }
          : { x: 0, y: 0.72 };
    const pos: Point = hasPos
      ? { x: clamp(signal.pos!.x, -1, 1), y: clamp(signal.pos!.y, -1, 1) }
      : defaultPos;
    const accent: KeyAccent = signal.accent ?? "normal";

    const strikeHand = (track: HandTrack, side: -1 | 1, targetPos: Point) => {
      track.from = evalHandPos(track, time);
      track.target = { ...targetPos };
      track.movedAt = time;
      track.tapAt = time;
      track.held = signal.pressed === true;
      track.releaseAt = time + MIN_PRESS_HOLD;
      track.tiltPeak = clamp((targetPos.x - track.rest.x) * 0.65 + side * 0.22, -1, 1);
    };

    if (signal.hand === "left") {
      strikeHand(this.left, -1, pos);
    } else if (signal.hand === "right") {
      strikeHand(this.right, 1, pos);
      this.setPtrWeightTarget(0, time);
    } else {
      strikeHand(this.left, -1, {
        x: clamp(pos.x - 0.24, -0.95, 0.1),
        y: pos.y,
      });
      strikeHand(this.right, 1, {
        x: clamp(pos.x + 0.24, -0.1, 0.95),
        y: pos.y,
      });
      this.setPtrWeightTarget(0, time);
    }

    this.lastKeyAt = time;
    this.lastKeyPos = pos;
    this.lastKeyAccent = accent;
    this.triggerEngage(time);

    const popLabel = sanitizeKeyLabel(signal.label);
    const popDuration = accent === "normal" ? 0.68 : 0.78;
    this.keyPops.push({
      id: this.nextPopId++,
      at: time,
      duration: popDuration,
      pos,
      hand: signal.hand,
      accent,
      ...(popLabel ? { label: popLabel } : {}),
    });
    const popCutoff = time - 1.1;
    let keepFrom = 0;
    while (keepFrom < this.keyPops.length && this.keyPops[keepFrom]!.at < popCutoff) {
      keepFrom++;
    }
    if (keepFrom > 0) this.keyPops.splice(0, keepFrom);
    if (this.keyPops.length > 6) this.keyPops.splice(0, this.keyPops.length - 6);

    // Maintain 2.2s sliding cadence window for smooth typingEnergy
    this.keyTimes.push(time);
    const cutoff = time - 2.2;
    let firstValid = 0;
    while (firstValid < this.keyTimes.length && this.keyTimes[firstValid]! < cutoff) {
      firstValid++;
    }
    if (firstValid > 0) this.keyTimes.splice(0, firstValid);

    const recoilStrength =
      accent === "confirm" ? 1 : accent === "space" ? 0.85 : 0.65;
    this.recoilPeak = Math.max(
      this.recoilAt >= 0 ? this.recoilPeak * Math.exp(-(time - this.recoilAt) * 14) : 0,
      recoilStrength,
    );
    this.recoilAt = time;

    if (accent === "confirm" || accent === "space") {
      this.celebratePeak = Math.max(
        this.celebrateAt >= 0
          ? this.celebratePeak * Math.exp(-(time - this.celebrateAt) * 4.4)
          : 0,
        accent === "confirm" ? 0.92 : 0.55,
      );
      this.celebrateAt = time;
    }

    return true;
  }

  handlePointer(signal: PointerInputSignal, time: number): boolean {
    if (
      !signal.point ||
      !Number.isFinite(signal.point.x) ||
      !Number.isFinite(signal.point.y)
    ) {
      return false;
    }
    const nx = clamp(signal.point.x, -1, 1);
    const ny = clamp(signal.point.y, -1, 1);
    this.pointerFrom = this.evalPointer(time);
    this.pointerTarget = { x: nx, y: ny };
    this.pointerAt = time;
    this.lastPointerAt = time;
    const rightSince =
      this.right.tapAt >= 0 && time >= this.right.tapAt ? time - this.right.tapAt : Infinity;
    const clicked = signal.pressed === true && (signal.button === "left" || signal.button === "right");
    if (rightSince > 0.22 || clicked || (signal.scroll !== undefined && Math.abs(signal.scroll) > 0.05)) {
      this.setPtrWeightTarget(1, time);
    }
    if (clicked && !this.privacyActive) {
      this.triggerEngage(time);
    }

    if (signal.button === "left" || signal.button === "right") {
      const track = signal.button === "left" ? this.mouseLeft : this.mouseRight;
      if (signal.pressed === false) {
        track.held = false;
        track.releaseAt = Math.max(track.downAt + MIN_PRESS_HOLD, time);
      } else {
        track.downAt = time;
        track.held = signal.pressed === true;
        track.releaseAt = time + MIN_PRESS_HOLD;
      }
    }

    if (signal.scroll !== undefined && Number.isFinite(signal.scroll) && signal.scroll !== 0) {
      this.scrollPeak = clamp(signal.scroll, -1, 1);
      this.scrollAt = time;
    }

    return true;
  }

  sample(time: number, reducedMotion = false): InputActivityState {
    const privacy = this.evalPrivacy(time, reducedMotion);
    const sinceKey =
      this.lastKeyAt >= 0 && time >= this.lastKeyAt
        ? time - this.lastKeyAt
        : Infinity;
    const sincePointer =
      this.lastPointerAt >= 0 && time >= this.lastPointerAt
        ? time - this.lastPointerAt
        : Infinity;
    const pointer = this.evalPointer(time);

    if (reducedMotion) {
      const active = this.privacyActive;
      if (!active) return IDLE_INPUT_ACTIVITY;
      return {
        ...IDLE_INPUT_ACTIVITY,
        privacyActive: true,
        privacy: 1,
        leftHand: { ...IDLE_INPUT_ACTIVITY.leftHand, mode: "privacy" },
        rightHand: { ...IDLE_INPUT_ACTIVITY.rightHand, mode: "privacy" },
        pointerWeight: 0,
        pointer,
        active: true,
      };
    }

    // Typing cadence energy (smooth ramp from sliding window + smooth decay after typing stops)
    let typingEnergy = 0;
    if (!this.privacyActive && sinceKey < 6) {
      const cutoff = time - 2.2;
      let count = 0;
      for (let i = this.keyTimes.length - 1; i >= 0; i--) {
        const kt = this.keyTimes[i]!;
        if (kt > time) continue;
        if (kt < cutoff) break;
        count++;
      }
      const raw = clamp(count / 9, 0, 1);
      const tail = sinceKey <= 0.35 ? 1 : Math.exp(-(sinceKey - 0.35) * 1.65);
      typingEnergy = raw * tail;
      if (typingEnergy < 0.005) typingEnergy = 0;
    }

    let celebratePulse = 0;
    if (this.celebrateAt >= 0 && time >= this.celebrateAt && !this.privacyActive) {
      celebratePulse = this.celebratePeak * Math.exp(-(time - this.celebrateAt) * 4.4);
      if (celebratePulse < 0.005) celebratePulse = 0;
    }

    let deskRecoil = 0;
    if (this.recoilAt >= 0 && time >= this.recoilAt && !this.privacyActive) {
      deskRecoil = this.recoilPeak * Math.exp(-(time - this.recoilAt) * 14);
      if (deskRecoil < 0.004) deskRecoil = 0;
    }

    let keyHighlight = 0;
    if (this.lastKeyAt >= 0 && time >= this.lastKeyAt && !this.privacyActive) {
      keyHighlight = Math.exp(-(time - this.lastKeyAt) * 5.2);
      if (keyHighlight < 0.008) keyHighlight = 0;
    }

    const pointerLeft = evalButtonPress(this.mouseLeft, time);
    const pointerRight = evalButtonPress(this.mouseRight, time);
    let scrollPulse = 0;
    if (this.scrollAt >= 0 && time >= this.scrollAt) {
      scrollPulse = this.scrollPeak * Math.exp(-(time - this.scrollAt) * 8.5);
      if (Math.abs(scrollPulse) < 0.005) scrollPulse = 0;
    }

    const leftSince =
      this.left.tapAt >= 0 && time >= this.left.tapAt ? time - this.left.tapAt : Infinity;
    const rightSince =
      this.right.tapAt >= 0 && time >= this.right.tapAt
        ? time - this.right.tapAt
        : Infinity;

    const leftPos = evalHandPos(this.left, time);
    const leftPress = this.privacyActive ? 0 : evalHandPress(this.left, time);
    const leftTilt =
      this.privacyActive || leftSince > 1
        ? 0
        : this.left.tiltPeak * Math.exp(-leftSince * 9);
    const leftMode: HandActivityMode =
      privacy > 0.05
        ? "privacy"
        : leftPress > 0.02 || leftSince < 1.3
          ? "key"
          : "rest";

    const rightPressKey = this.privacyActive ? 0 : evalHandPress(this.right, time);
    const pointerIdleFade = 1 - smoothstep(1.15, 1.65, sincePointer);
    const pointerWeight =
      privacy > 0.05 || sincePointer >= 1.65
        ? 0
        : clamp(this.evalPtrWeight(time) * pointerIdleFade, 0, 1);
    const rightOnPointer = pointerWeight > 0.01;

    let rightPos = evalHandPos(this.right, time);
    let rightPress = rightPressKey;
    let rightTilt =
      this.privacyActive || rightSince > 1
        ? 0
        : this.right.tiltPeak * Math.exp(-rightSince * 9);
    let rightMode: HandActivityMode;

    if (privacy > 0.05) {
      rightMode = "privacy";
    } else if (rightOnPointer && pointerWeight >= 0.5) {
      rightMode = "pointer";
      rightPos = {
        x: lerp(rightPos.x, pointer.x, pointerWeight),
        y: lerp(rightPos.y, pointer.y, pointerWeight),
      };
      rightPress = lerp(rightPressKey, Math.max(pointerLeft, pointerRight) * 0.72, pointerWeight);
      rightTilt = lerp(rightTilt, clamp(pointer.x * 0.25, -0.4, 0.4), pointerWeight);
    } else if (rightPressKey > 0.02 || rightSince < 1.3) {
      rightMode = "key";
    } else if (rightOnPointer) {
      rightMode = "pointer";
    } else {
      rightMode = "rest";
    }

    const floatingKeys: FloatingKeyState[] = [];
    if (!this.privacyActive && this.keyPops.length > 0) {
      for (const pop of this.keyPops) {
        const age = time - pop.at;
        if (age >= 0 && age < pop.duration) {
          floatingKeys.push({
            id: pop.id,
            pos: pop.pos,
            hand: pop.hand,
            accent: pop.accent,
            ...(pop.label ? { label: pop.label } : {}),
            age,
            duration: pop.duration,
            progress: clamp(age / pop.duration, 0, 1),
          });
        }
      }
    }

    const engageWeight =
      privacy > 0.05 ? 0 : clamp(this.evalEngage(time, reducedMotion), 0, 1);

    const active =
      privacy > 0.005 ||
      typingEnergy > 0.005 ||
      celebratePulse > 0.005 ||
      deskRecoil > 0.004 ||
      engageWeight > 0.005 ||
      floatingKeys.length > 0 ||
      leftMode !== "rest" ||
      rightMode !== "rest" ||
      sinceKey < 2.2 ||
      sincePointer < 2.0 ||
      pointerLeft > 0.01 ||
      pointerRight > 0.01 ||
      Math.abs(scrollPulse) > 0.01;

    if (!active) return IDLE_INPUT_ACTIVITY;

    return {
      typingEnergy,
      celebratePulse,
      privacyActive: this.privacyActive,
      privacy,
      leftHand: {
        x: leftPos.x,
        y: leftPos.y,
        press: leftPress,
        tilt: leftTilt,
        mode: leftMode,
        sinceTap: leftSince,
      },
      rightHand: {
        x: rightPos.x,
        y: rightPos.y,
        press: rightPress,
        tilt: rightTilt,
        mode: rightMode,
        sinceTap: rightSince,
      },
      pointerWeight,
      engageWeight,
      pointer,
      pointerLeft,
      pointerRight,
      scrollPulse,
      deskRecoil,
      ...(this.lastKeyPos && keyHighlight > 0 ? { lastKeyPos: this.lastKeyPos } : {}),
      ...(this.lastKeyAccent && keyHighlight > 0
        ? { lastKeyAccent: this.lastKeyAccent }
        : {}),
      keyHighlight,
      floatingKeys,
      sinceKey,
      sincePointer,
      active,
    };
  }

  snapshot() {
    return structuredClone({
      left: this.left,
      right: this.right,
      keyTimes: this.keyTimes,
      keyPops: this.keyPops,
      nextPopId: this.nextPopId,
      lastKeyAt: this.lastKeyAt,
      lastKeyPos: this.lastKeyPos ?? null,
      lastKeyAccent: this.lastKeyAccent ?? null,
      celebratePeak: this.celebratePeak,
      celebrateAt: this.celebrateAt,
      recoilPeak: this.recoilPeak,
      recoilAt: this.recoilAt,
      pointerFrom: this.pointerFrom,
      pointerTarget: this.pointerTarget,
      pointerAt: this.pointerAt,
      lastPointerAt: this.lastPointerAt,
      ptrWeightFrom: this.ptrWeightFrom,
      ptrWeightTarget: this.ptrWeightTarget,
      ptrWeightAt: this.ptrWeightAt,
      mouseLeft: this.mouseLeft,
      mouseRight: this.mouseRight,
      scrollPeak: this.scrollPeak,
      scrollAt: this.scrollAt,
      privacyActive: this.privacyActive,
      privacyFrom: this.privacyFrom,
      privacyTarget: this.privacyTarget,
      privacyAt: this.privacyAt,
      engageFrom: this.engageFrom,
      engageTarget: this.engageTarget,
      engageAt: this.engageAt,
      engageHoldUntil: this.engageHoldUntil,
    });
  }

  restore(data: ReturnType<InputActivityTracker["snapshot"]>) {
    const c = structuredClone(data);
    this.left = c.left ?? createHandTrack(REST_LEFT_POS);
    this.right = c.right ?? createHandTrack(REST_RIGHT_POS);
    this.keyTimes = c.keyTimes ?? [];
    this.keyPops = c.keyPops ?? [];
    this.nextPopId = c.nextPopId ?? 1;
    this.lastKeyAt = c.lastKeyAt ?? -100;
    this.lastKeyPos = c.lastKeyPos ?? undefined;
    this.lastKeyAccent = c.lastKeyAccent ?? undefined;
    this.celebratePeak = c.celebratePeak ?? 0;
    this.celebrateAt = c.celebrateAt ?? -100;
    this.recoilPeak = c.recoilPeak ?? 0;
    this.recoilAt = c.recoilAt ?? -100;
    this.pointerFrom = c.pointerFrom ?? { x: 0, y: 0 };
    this.pointerTarget = c.pointerTarget ?? { x: 0, y: 0 };
    this.pointerAt = c.pointerAt ?? -100;
    this.lastPointerAt = c.lastPointerAt ?? -100;
    this.ptrWeightFrom = c.ptrWeightFrom ?? 0;
    this.ptrWeightTarget = c.ptrWeightTarget ?? 0;
    this.ptrWeightAt = c.ptrWeightAt ?? -100;
    this.mouseLeft = c.mouseLeft ?? createButtonTrack();
    this.mouseRight = c.mouseRight ?? createButtonTrack();
    this.scrollPeak = c.scrollPeak ?? 0;
    this.scrollAt = c.scrollAt ?? -100;
    this.privacyActive = Boolean(c.privacyActive);
    this.privacyFrom = c.privacyFrom ?? 0;
    this.privacyTarget = c.privacyTarget ?? 0;
    this.privacyAt = c.privacyAt ?? -100;
    this.engageFrom = c.engageFrom ?? 0;
    this.engageTarget = c.engageTarget ?? 0;
    this.engageAt = c.engageAt ?? -100;
    this.engageHoldUntil = c.engageHoldUntil ?? -100;
  }
}
