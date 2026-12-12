import type { Rig } from "./index.js";

/** Named or cubic-bezier `[x1, y1, x2, y2]` keyframe easing curve. */
export type BehaviorEasing =
  | "smoothstep"
  | "linear"
  | "easeIn"
  | "easeOut"
  | "easeInOut"
  | "step"
  | readonly [number, number, number, number];

export type BehaviorBlendMode = "override" | "additive";
export type BehaviorLoopMode = boolean | "pingpong";

export interface Keyframe {
  at: number;
  value: number;
  /** Optional easing curve arriving at this keyframe (defaults to behavior.defaultEase ?? "smoothstep"). */
  ease?: BehaviorEasing;
}

/** Declarative channel animation; times are seconds. Supports one-shot, looping, pingpong, easing curves, fade, and layered blending. */
export interface Behavior {
  version: 1;
  id: string;
  duration: number;
  priority: number;
  tracks: Record<string, Keyframe[]>;
  /** Optional loop mode: true repeats [0..duration], "pingpong" reverses cleanly on alternate cycles. */
  loop?: BehaviorLoopMode;
  /** Default blend mode when played on BehaviorMixer ("override" replaces, "additive" offsets from channel default). */
  blendMode?: BehaviorBlendMode;
  /** Default blend weight in [0, 1] (default 1). */
  weight?: number;
  /** Optional smooth fade-in duration in seconds (default 0). */
  fadeIn?: number;
  /** Optional smooth fade-out duration in seconds (default 0). */
  fadeOut?: number;
  /** Optional default easing curve for segments without per-keyframe ease (default "smoothstep"). */
  defaultEase?: BehaviorEasing;
}

export interface BehaviorLayerOptions {
  /** Layer identifier (defaults to clip.id; playing with an existing layer id smoothly replaces it). */
  id?: string;
  /** Target blend weight in [0, 1] (defaults to clip.weight ?? 1). */
  weight?: number;
  /** Layer blend mode ("override" | "additive"; defaults to clip.blendMode ?? "override"). */
  blendMode?: BehaviorBlendMode;
  /** Loop mode override (defaults to clip.loop ?? false). */
  loop?: BehaviorLoopMode;
  /** Smooth fade-in seconds (defaults to clip.fadeIn ?? 0). */
  fadeIn?: number;
  /** Smooth fade-out seconds (defaults to clip.fadeOut ?? 0). */
  fadeOut?: number;
  /** Playback speed multiplier in [0.1, 4] (default 1). */
  speed?: number;
}

export interface BehaviorLayerInfo {
  id: string;
  clipId: string;
  priority: number;
  blendMode: BehaviorBlendMode;
  weight: number;
  loop: BehaviorLoopMode;
  startedAt: number;
  stoppingAt: number | null;
}

export interface BehaviorLayerSnapshot {
  id: string;
  clip: Behavior;
  startedAt: number;
  blendMode: BehaviorBlendMode;
  loop: BehaviorLoopMode;
  fadeIn: number;
  fadeOut: number;
  speed: number;
  weightFrom: number;
  weightTarget: number;
  weightAt: number;
  weightDur: number;
  stoppingAt: number | null;
  stopFade: number;
  order: number;
}

const VALID_NAMED_EASINGS = new Set([
  "smoothstep",
  "linear",
  "easeIn",
  "easeOut",
  "easeInOut",
  "step",
]);

const ALLOWED_BEHAVIOR_FIELDS = new Set([
  "version",
  "id",
  "duration",
  "priority",
  "tracks",
  "loop",
  "blendMode",
  "weight",
  "fadeIn",
  "fadeOut",
  "defaultEase",
]);

const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

function validateEasing(raw: unknown): BehaviorEasing {
  if (typeof raw === "string") {
    if (!VALID_NAMED_EASINGS.has(raw)) {
      throw new Error(`Unsupported behavior easing: ${raw}`);
    }
    return raw as BehaviorEasing;
  }
  if (Array.isArray(raw) && raw.length === 4) {
    const [x1, y1, x2, y2] = raw;
    if (
      ![x1, y1, x2, y2].every((n) => typeof n === "number" && Number.isFinite(n)) ||
      x1 < 0 ||
      x1 > 1 ||
      x2 < 0 ||
      x2 > 1 ||
      y1 < -2 ||
      y1 > 3 ||
      y2 < -2 ||
      y2 > 3
    ) {
      throw new Error("Invalid cubic-bezier easing control points");
    }
    return [x1, y1, x2, y2] as const;
  }
  throw new Error("Invalid behavior easing");
}

function cubicBezierSample(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  u: number,
): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;

  let t = u;
  for (let i = 0; i < 6; i++) {
    const err = sampleX(t) - u;
    if (Math.abs(err) < 1e-6) return sampleY(t);
    const d = sampleDX(t);
    if (Math.abs(d) < 1e-6) break;
    t = clamp(t - err / d, 0, 1);
  }
  let lo = 0;
  let hi = 1;
  t = u;
  for (let i = 0; i < 12; i++) {
    const x = sampleX(t);
    if (Math.abs(x - u) < 1e-5) break;
    if (x < u) lo = t;
    else hi = t;
    t = (lo + hi) * 0.5;
  }
  return sampleY(t);
}

/** Evaluate any supported behavior easing curve for normalized u in [0, 1]. */
export function evaluateBehaviorEasing(
  ease: BehaviorEasing | undefined,
  u: number,
): number {
  const t = clamp(u, 0, 1);
  if (!ease || ease === "smoothstep") return t * t * (3 - 2 * t);
  if (ease === "linear") return t;
  if (ease === "easeIn") return t * t * t;
  if (ease === "easeOut") return 1 - (1 - t) ** 3;
  if (ease === "easeInOut") {
    return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  }
  if (ease === "step") return t >= 1 ? 1 : 0;
  return cubicBezierSample(ease[0], ease[1], ease[2], ease[3], t);
}

export function validateBehavior(value: unknown, rig: Rig): Behavior {
  if (
    !record(value) ||
    Object.keys(value).some((k) => !ALLOWED_BEHAVIOR_FIELDS.has(k))
  )
    throw new Error("Invalid behavior fields");
  if (
    value.version !== 1 ||
    typeof value.id !== "string" ||
    !/^[a-z0-9][a-z0-9-]{0,63}$/.test(value.id)
  )
    throw new Error("Invalid behavior identity");
  if (
    typeof value.duration !== "number" ||
    !Number.isFinite(value.duration) ||
    value.duration <= 0 ||
    value.duration > 30
  )
    throw new Error("Behavior duration must be 0–30 seconds");
  if (
    typeof value.priority !== "number" ||
    !Number.isInteger(value.priority) ||
    value.priority < 0 ||
    value.priority > 100
  )
    throw new Error("Behavior priority must be 0–100");
  if (
    value.loop !== undefined &&
    typeof value.loop !== "boolean" &&
    value.loop !== "pingpong"
  ) {
    throw new Error("Behavior loop must be boolean or 'pingpong'");
  }
  if (
    value.blendMode !== undefined &&
    value.blendMode !== "override" &&
    value.blendMode !== "additive"
  ) {
    throw new Error("Behavior blendMode must be 'override' or 'additive'");
  }
  if (
    value.weight !== undefined &&
    (typeof value.weight !== "number" ||
      !Number.isFinite(value.weight) ||
      value.weight < 0 ||
      value.weight > 1)
  ) {
    throw new Error("Behavior weight must be 0–1");
  }
  if (
    value.fadeIn !== undefined &&
    (typeof value.fadeIn !== "number" ||
      !Number.isFinite(value.fadeIn) ||
      value.fadeIn < 0 ||
      value.fadeIn > value.duration)
  ) {
    throw new Error("Behavior fadeIn must be 0–duration");
  }
  if (
    value.fadeOut !== undefined &&
    (typeof value.fadeOut !== "number" ||
      !Number.isFinite(value.fadeOut) ||
      value.fadeOut < 0 ||
      value.fadeOut > value.duration)
  ) {
    throw new Error("Behavior fadeOut must be 0–duration");
  }
  const defaultEase =
    value.defaultEase !== undefined
      ? validateEasing(value.defaultEase)
      : undefined;

  if (!record(value.tracks) || !Object.keys(value.tracks).length)
    throw new Error("Behavior needs tracks");

  const hasLoop = value.loop === true || value.loop === "pingpong";
  const hasFade =
    (typeof value.fadeIn === "number" && value.fadeIn > 0) ||
    (typeof value.fadeOut === "number" && value.fadeOut > 0);
  const relaxNeutralEndpoints = hasLoop || hasFade;

  const tracks: Record<string, Keyframe[]> = {};
  for (const [key, frames] of Object.entries(value.tracks)) {
    const rule = rig.channels?.[key];
    if (!rule) throw new Error(`Unsupported motion channel: ${key}`);
    if (!Array.isArray(frames) || frames.length < 2 || frames.length > 128)
      throw new Error("A track needs 2–128 keyframes");
    let last = -1;
    tracks[key] = frames.map((f) => {
      if (
        !record(f) ||
        Object.keys(f).some((k) => !["at", "value", "ease"].includes(k)) ||
        typeof f.at !== "number" ||
        !Number.isFinite(f.at) ||
        f.at <= last ||
        f.at < 0 ||
        f.at > Number(value.duration) ||
        typeof f.value !== "number" ||
        !Number.isFinite(f.value) ||
        f.value < rule.min ||
        f.value > rule.max
      )
        throw new Error(`Invalid keyframe: ${key}`);
      const ease = f.ease !== undefined ? validateEasing(f.ease) : undefined;
      last = f.at;
      return ease !== undefined
        ? { at: f.at, value: f.value, ease }
        : { at: f.at, value: f.value };
    });
    const first = tracks[key]![0]!;
    const end = tracks[key]!.at(-1)!;
    if (first.at !== 0 || end.at !== value.duration) {
      throw new Error(`Track ${key} must span [0, duration]`);
    }
    if (!relaxNeutralEndpoints) {
      if (first.value !== rule.default || end.value !== rule.default)
        throw new Error(`Track ${key} must start and end at its neutral value`);
    } else if (value.loop === true && !hasFade && first.value !== end.value) {
      throw new Error(
        `Looping track ${key} must start and end at matching values (or use 'pingpong' / fade)`,
      );
    }
  }
  return {
    version: 1,
    id: value.id,
    duration: value.duration,
    priority: value.priority,
    tracks,
    ...(value.loop !== undefined ? { loop: value.loop } : {}),
    ...(value.blendMode !== undefined ? { blendMode: value.blendMode } : {}),
    ...(value.weight !== undefined ? { weight: value.weight } : {}),
    ...(value.fadeIn !== undefined ? { fadeIn: value.fadeIn } : {}),
    ...(value.fadeOut !== undefined ? { fadeOut: value.fadeOut } : {}),
    ...(defaultEase !== undefined ? { defaultEase } : {}),
  };
}

function foldBehaviorTime(
  elapsed: number,
  duration: number,
  loop: BehaviorLoopMode | undefined,
): number {
  if (elapsed <= 0) return 0;
  if (loop === true) {
    return elapsed % duration;
  }
  if (loop === "pingpong") {
    const cycle = duration * 2;
    const m = elapsed % cycle;
    return m <= duration ? m : cycle - m;
  }
  return Math.min(elapsed, duration);
}

export function sampleBehavior(
  behavior: Behavior,
  elapsed: number,
  loopOverride?: BehaviorLoopMode,
): Record<string, number> {
  const t = foldBehaviorTime(elapsed, behavior.duration, loopOverride ?? behavior.loop);
  const values: Record<string, number> = {};
  for (const [key, frames] of Object.entries(behavior.tracks)) {
    const index = frames.findIndex((f) => f.at >= t);
    if (index <= 0) {
      values[key] = (index === 0 ? frames[0] : frames.at(-1))!.value;
      continue;
    }
    const a = frames[index - 1]!;
    const b = frames[index]!;
    const u = (t - a.at) / (b.at - a.at);
    const ease = evaluateBehaviorEasing(b.ease ?? behavior.defaultEase, u);
    values[key] = a.value + (b.value - a.value) * ease;
  }
  return values;
}

const smooth01 = (u: number) => {
  const c = clamp(u, 0, 1);
  return c * c * (3 - 2 * c);
};

interface InternalLayer {
  id: string;
  clip: Behavior;
  startedAt: number;
  blendMode: BehaviorBlendMode;
  loop: BehaviorLoopMode;
  fadeIn: number;
  fadeOut: number;
  speed: number;
  weightFrom: number;
  weightTarget: number;
  weightAt: number;
  weightDur: number;
  stoppingAt: number | null;
  stopFade: number;
  order: number;
}

/**
 * Pure, clock-free multi-track Behavior mixer supporting concurrent named layers,
 * smooth weight ramps, fade-in/fade-out envelopes, looping/pingpong, and override/additive blending.
 */
export class BehaviorMixer {
  private layers = new Map<string, InternalLayer>();
  private serial = 0;

  private evalWeight(layer: InternalLayer, at: number): number {
    if (layer.weightDur <= 0 || at >= layer.weightAt + layer.weightDur) {
      return layer.weightTarget;
    }
    if (at <= layer.weightAt) return layer.weightFrom;
    const u = (at - layer.weightAt) / layer.weightDur;
    return layer.weightFrom + (layer.weightTarget - layer.weightFrom) * smooth01(u);
  }

  private evalEnvelope(layer: InternalLayer, at: number): number {
    if (at < layer.startedAt) return 0;
    const elapsed = at - layer.startedAt;
    const baseWeight = this.evalWeight(layer, at);
    if (baseWeight <= 1e-4) return 0;

    let env = baseWeight;
    if (layer.fadeIn > 0 && elapsed < layer.fadeIn) {
      env *= smooth01(elapsed / layer.fadeIn);
    }
    if (layer.stoppingAt !== null) {
      if (at >= layer.stoppingAt + layer.stopFade) return 0;
      if (at > layer.stoppingAt) {
        env *=
          layer.stopFade > 0
            ? 1 - smooth01((at - layer.stoppingAt) / layer.stopFade)
            : 0;
      }
    } else if (!layer.loop) {
      const scaledDuration = layer.clip.duration / layer.speed;
      if (elapsed >= scaledDuration) return 0;
      if (layer.fadeOut > 0 && elapsed > scaledDuration - layer.fadeOut) {
        env *= smooth01((scaledDuration - elapsed) / layer.fadeOut);
      }
    }
    return clamp(env, 0, 1);
  }

  private pruneExpired(at: number) {
    for (const [id, layer] of this.layers) {
      if (layer.stoppingAt !== null && at >= layer.stoppingAt + layer.stopFade) {
        this.layers.delete(id);
      } else if (
        !layer.loop &&
        layer.stoppingAt === null &&
        at >= layer.startedAt + layer.clip.duration / layer.speed
      ) {
        this.layers.delete(id);
      }
    }
  }

  play(
    value: unknown,
    at: number,
    rig: Rig,
    options: BehaviorLayerOptions = {},
  ): string {
    if (!Number.isFinite(at) || at < 0) {
      throw new Error("Time must be finite and non-negative");
    }
    const clip = validateBehavior(value, rig);
    const id = options.id ?? clip.id;
    if (typeof id !== "string" || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(id)) {
      throw new Error(`Invalid behavior layer id: ${String(id)}`);
    }
    const weight = options.weight ?? clip.weight ?? 1;
    if (!Number.isFinite(weight) || weight < 0 || weight > 1) {
      throw new Error("Behavior layer weight must be 0–1");
    }
    const blendMode = options.blendMode ?? clip.blendMode ?? "override";
    if (blendMode !== "override" && blendMode !== "additive") {
      throw new Error("Behavior layer blendMode must be 'override' or 'additive'");
    }
    const loop = options.loop ?? clip.loop ?? false;
    const fadeIn = options.fadeIn ?? clip.fadeIn ?? 0;
    const fadeOut = options.fadeOut ?? clip.fadeOut ?? 0;
    const speed = options.speed ?? 1;
    if (
      ![fadeIn, fadeOut, speed].every(Number.isFinite) ||
      fadeIn < 0 ||
      fadeOut < 0 ||
      speed < 0.1 ||
      speed > 4
    ) {
      throw new Error("Invalid behavior layer timing options");
    }
    this.pruneExpired(at);
    this.layers.set(id, {
      id,
      clip,
      startedAt: at,
      blendMode,
      loop,
      fadeIn,
      fadeOut,
      speed,
      weightFrom: weight,
      weightTarget: weight,
      weightAt: at,
      weightDur: 0,
      stoppingAt: null,
      stopFade: fadeOut,
      order: ++this.serial,
    });
    return id;
  }

  stop(id: string, at: number, fadeOut?: number): boolean {
    if (!Number.isFinite(at) || at < 0) {
      throw new Error("Time must be finite and non-negative");
    }
    const layer = this.layers.get(id);
    if (!layer) return false;
    const fade = fadeOut ?? layer.fadeOut;
    if (!Number.isFinite(fade) || fade < 0) {
      throw new Error("Behavior stop fadeOut must be non-negative");
    }
    if (fade === 0) {
      this.layers.delete(id);
      return true;
    }
    layer.stoppingAt = at;
    layer.stopFade = fade;
    return true;
  }

  stopAll(at: number, fadeOut = 0) {
    if (!Number.isFinite(at) || at < 0) {
      throw new Error("Time must be finite and non-negative");
    }
    if (fadeOut === 0) {
      this.layers.clear();
      return;
    }
    for (const id of [...this.layers.keys()]) {
      this.stop(id, at, fadeOut);
    }
  }

  setWeight(id: string, weight: number, at: number, rampSec = 0): boolean {
    if (!Number.isFinite(at) || at < 0) {
      throw new Error("Time must be finite and non-negative");
    }
    if (!Number.isFinite(weight) || weight < 0 || weight > 1) {
      throw new Error("Behavior layer weight must be 0–1");
    }
    if (!Number.isFinite(rampSec) || rampSec < 0) {
      throw new Error("Behavior layer weight rampSec must be non-negative");
    }
    const layer = this.layers.get(id);
    if (!layer) return false;
    const cur = this.evalWeight(layer, at);
    layer.weightFrom = cur;
    layer.weightTarget = weight;
    layer.weightAt = at;
    layer.weightDur = rampSec;
    return true;
  }

  getLayers(at?: number): BehaviorLayerInfo[] {
    const out: BehaviorLayerInfo[] = [];
    for (const layer of this.layers.values()) {
      const effectiveWeight =
        at !== undefined ? this.evalEnvelope(layer, at) : layer.weightTarget;
      if (at !== undefined && effectiveWeight <= 1e-4) continue;
      out.push({
        id: layer.id,
        clipId: layer.clip.id,
        priority: layer.clip.priority,
        blendMode: layer.blendMode,
        weight: effectiveWeight,
        loop: layer.loop,
        startedAt: layer.startedAt,
        stoppingAt: layer.stoppingAt,
      });
    }
    return out;
  }

  /** Pure non-mutating sample: applies all active layers on top of baseMotion and clamps to rig bounds. */
  apply(
    baseMotion: Record<string, number>,
    at: number,
    rig: Rig,
  ): Record<string, number> {
    if (this.layers.size === 0) return baseMotion;
    const active: { layer: InternalLayer; env: number }[] = [];
    for (const layer of this.layers.values()) {
      const env = this.evalEnvelope(layer, at);
      if (env > 1e-4) active.push({ layer, env });
    }
    if (active.length === 0) return baseMotion;
    active.sort(
      (a, b) =>
        a.layer.clip.priority - b.layer.clip.priority ||
        a.layer.order - b.layer.order,
    );
    const out = { ...baseMotion };
    const rules = rig.channels ?? {};
    for (const { layer, env } of active) {
      const sampled = sampleBehavior(
        layer.clip,
        (at - layer.startedAt) * layer.speed,
        layer.loop,
      );
      for (const [key, val] of Object.entries(sampled)) {
        const rule = rules[key];
        if (!rule) continue;
        const cur = out[key] ?? rule.default;
        const next =
          layer.blendMode === "additive"
            ? cur + (val - rule.default) * env
            : cur + (val - cur) * env;
        out[key] = clamp(next, rule.min, rule.max);
      }
    }
    return out;
  }

  snapshot(): BehaviorLayerSnapshot[] {
    return [...this.layers.values()].map((l) => structuredClone(l));
  }

  restore(entries: readonly BehaviorLayerSnapshot[], rig: Rig) {
    this.layers.clear();
    let maxOrder = 0;
    for (const e of entries) {
      const clip = validateBehavior(e.clip, rig);
      const order = Number.isFinite(e.order) ? e.order : ++maxOrder;
      if (order > maxOrder) maxOrder = order;
      this.layers.set(e.id, {
        ...structuredClone(e),
        clip,
        order,
      });
    }
    this.serial = maxOrder;
  }
}

export const greeting: Behavior = {
  version: 1,
  id: "greeting",
  duration: 0.9,
  priority: 20,
  tracks: {
    lift: [
      { at: 0, value: 0 },
      { at: 0.3, value: 22 },
      { at: 0.6, value: 5 },
      { at: 0.9, value: 0 },
    ],
  },
};

export const celebration: Behavior = {
  version: 1,
  id: "celebration",
  duration: 1.2,
  priority: 40,
  tracks: {
    lift: [
      { at: 0, value: 0 },
      { at: 0.25, value: 32 },
      { at: 0.55, value: 0 },
      { at: 0.85, value: 20 },
      { at: 1.2, value: 0 },
    ],
  },
};
