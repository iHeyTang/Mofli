import type { HandPoseGuide } from "./activity.js";
import type { AttachmentInstance } from "./attachments.js";

export type PropFaceCue =
  | "neutral"
  | "focused"
  | "excited"
  | "cozy"
  | "strain";

export type PropHandPattern =
  | "idle"
  | "alternate"
  | "strum"
  | "hold"
  | "tap-right"
  | "glide";

/**
 * Declarative, rig-interpretable pet embodiment hint for a prop state.
 * Rigs translate these generic bounded channels into head, face, body, and hand
 * motion without coupling to any specific prop ID or downstream scene rule.
 */
export interface PropPetReaction {
  /** Subtle head pitch bias in [-1, 1] (+ leans/looks down toward prop, - looks up). */
  headPitch?: number;
  /** Rhythmic horizontal head sway / groove amplitude in [0, 1]. */
  headSway?: number;
  /** Rhythmic body bounce / squash-and-stretch amplitude in [0, 1]. */
  bodyBounce?: number;
  /** Base cadence frequency in Hz in [0, 8] (scaled smoothly by tempo). */
  rhythmHz?: number;
  /** Subtle facial demeanor cue interpreted by the rig. */
  faceCue?: PropFaceCue;
  /** Continuous paw/hand animation drive in [0, 1] when no live per-key events override it. */
  handDrive?: number;
  /** Declarative hand motion pattern hint for articulated hands. */
  handPattern?: PropHandPattern;
}

/**
 * Declarative interactive state optionally exposed by an Attachment so hosts
 * (e.g. desktop pets, apps, Studio) can discover supported prop states without hardcoding.
 */
export interface PropStateSpec {
  /** Stable state identifier (e.g. "slow", "rapid", "solo", "aim"). */
  id: string;
  /** Short human-readable English label for metadata / tooling discovery. */
  label: string;
  /** Optional concise English description. */
  description?: string;
  /** Default intensity in [0, 1] when host calls setPropState(id) without explicit intensity. */
  defaultIntensity?: number;
  /** Default tempo multiplier in [0.25, 3]. */
  defaultTempo?: number;
  /** Optional hand pose guide overrides active during this state. */
  handGuide?: Partial<HandPoseGuide>;
  /** Optional pet-wide head/face/body/hand reaction hint for this state. */
  petReaction?: PropPetReaction;
}

/** Public input signal sent by downstream hosts to switch a prop's interactive state. */
export interface PropStateSignal {
  /** Prop-defined semantic state ID ("idle" clears the active state). */
  state: string;
  /** Optional normalized intensity in [0, 1] (defaults to spec defaultIntensity or 1; 0 for "idle"). */
  intensity?: number;
  /** Optional cadence/speed multiplier in [0.25, 3] (defaults to spec defaultTempo or 1). */
  tempo?: number;
  /** Optional finite duration in seconds before smoothly returning to "idle". */
  duration?: number;
}

/** Deterministic sampled prop-state snapshot forwarded to rigs and attachments. */
export interface PropStateSnapshot {
  /** Active state ID ("idle" when inactive). */
  state: string;
  /** Previous state ID while cross-fading (undefined once settled). */
  previousState?: string;
  /** Smooth cross-fade progress in [0, 1] from previousState -> state. */
  blend: number;
  /** Smooth normalized intensity in [0, 1]. */
  intensity: number;
  /** Smooth normalized tempo multiplier in [0.25, 3]. */
  tempo: number;
  /** Monotonically integrated rhythmic phase in cycles (C1-smooth across speed changes). */
  phase: number;
  /** Seconds elapsed since entering the current state. */
  elapsed: number;
  /** True when a non-idle state is active or still blending back to idle. */
  active: boolean;
}

/** Smoothly blended rig-ready embodiment channels derived from PropStateSpec + PropStateSnapshot. */
export interface ResolvedPropReaction {
  active: boolean;
  state: string;
  intensity: number;
  tempo: number;
  phase: number;
  headPitch: number;
  headSway: number;
  bodyBounce: number;
  rhythmHz: number;
  /** Smooth per-cue weights in [0, 1] for C1-continuous facial blending. */
  faceWeights: {
    focused: number;
    excited: number;
    cozy: number;
    strain: number;
  };
  faceCue: PropFaceCue;
  handDrive: number;
  handPattern: PropHandPattern;
  /** Smooth 0..1 coupled-lift weight when the active state uses coupledLift. */
  liftWeight: number;
}

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (u: number) => {
  const c = clamp(u, 0, 1);
  return c * c * (3 - 2 * c);
};

const STATE_ID_RE = /^[a-zA-Z0-9._-]{1,48}$/;
const TRANSITION_SEC = 0.24;

export const IDLE_PROP_STATE: Readonly<PropStateSnapshot> = Object.freeze({
  state: "idle",
  blend: 1,
  intensity: 0,
  tempo: 1,
  phase: 0,
  elapsed: 0,
  active: false,
});

export const NEUTRAL_PROP_REACTION: Readonly<ResolvedPropReaction> =
  Object.freeze({
    active: false,
    state: "idle",
    intensity: 0,
    tempo: 1,
    phase: 0,
    headPitch: 0,
    headSway: 0,
    bodyBounce: 0,
    rhythmHz: 0,
    faceWeights: Object.freeze({ focused: 0, excited: 0, cozy: 0, strain: 0 }),
    faceCue: "neutral",
    handDrive: 0,
    handPattern: "idle",
    liftWeight: 0,
  });

export function validatePropStateId(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new Error("Prop state id must be a string");
  }
  const id = raw.trim();
  if (!STATE_ID_RE.test(id)) {
    throw new Error(`Invalid prop state id: ${raw}`);
  }
  return id;
}

/** Extract declared interactive PropStateSpec list from the active prop attachment. */
export function resolvePropStates(
  instances: readonly AttachmentInstance[],
): PropStateSpec[] {
  for (let i = instances.length - 1; i >= 0; i--) {
    const states = instances[i]!.attachment.states;
    if (states && states.length > 0) {
      return structuredClone([...states]);
    }
  }
  return [];
}

function specHz(spec: PropStateSpec | undefined, state: string): number {
  if (state === "idle") return 0;
  const raw = spec?.petReaction?.rhythmHz;
  return raw !== undefined && Number.isFinite(raw) ? clamp(raw, 0, 8) : 1.5;
}

function integrateLinearRamp(
  phase0: number,
  hz0: number,
  hz1: number,
  dt: number,
  dur: number,
): number {
  if (dt <= 0) return phase0;
  if (dur <= 0 || dt >= dur) {
    const rampDist = dur > 0 ? 0.5 * (hz0 + hz1) * dur : 0;
    return phase0 + rampDist + hz1 * Math.max(0, dt - dur);
  }
  return phase0 + hz0 * dt + (0.5 * (hz1 - hz0) * dt * dt) / dur;
}

/**
 * Pure analytical, clock-free prop-state controller.
 * Produces deterministic smooth state transitions and C1-continuous monotonic
 * rhythmic phase across arbitrary speed/tempo changes with zero timers or RNG.
 */
export class PropStateTracker {
  private specs = new Map<string, PropStateSpec>();
  private state = "idle";
  private previousState: string | undefined = undefined;
  private changedAt = -100;
  private fromIntensity = 0;
  private targetIntensity = 0;
  private fromTempo = 1;
  private targetTempo = 1;
  private fromHz = 0;
  private targetHz = 0;
  private phaseBase = 0;
  private duration: number | undefined = undefined;

  setSpecs(specs: readonly PropStateSpec[] | null | undefined) {
    this.specs.clear();
    if (!specs) return;
    for (const s of specs) {
      if (s && typeof s.id === "string" && STATE_ID_RE.test(s.id)) {
        this.specs.set(s.id, structuredClone(s));
      }
    }
  }

  getSpecs(): PropStateSpec[] {
    return structuredClone([...this.specs.values()]);
  }

  private evalRaw(time: number) {
    if (this.changedAt < 0 || time < this.changedAt) {
      return {
        state: "idle",
        previousState: undefined as string | undefined,
        blend: 1,
        intensity: 0,
        tempo: 1,
        hz: 0,
        phase: this.phaseBase,
        elapsed: 0,
        active: false,
      };
    }
    const elapsed = time - this.changedAt;
    const expireAt =
      this.state !== "idle" && this.duration !== undefined
        ? this.changedAt + this.duration
        : Infinity;

    if (time < expireAt) {
      const u = clamp(elapsed / TRANSITION_SEC, 0, 1);
      const b = smooth(u);
      const intensity = lerp(this.fromIntensity, this.targetIntensity, b);
      const tempo = lerp(this.fromTempo, this.targetTempo, b);
      const hz = lerp(this.fromHz, this.targetHz, u);
      const phase = integrateLinearRamp(
        this.phaseBase,
        this.fromHz,
        this.targetHz,
        elapsed,
        TRANSITION_SEC,
      );
      const settledIdle = this.state === "idle" && u >= 1 && intensity <= 0.004;
      return {
        state: this.state,
        previousState: u < 1 ? this.previousState : undefined,
        blend: b,
        intensity: settledIdle ? 0 : intensity,
        tempo,
        hz: settledIdle ? 0 : hz,
        phase,
        elapsed,
        active: !settledIdle && (this.state !== "idle" || intensity > 0.004),
      };
    }

    // Smooth auto-return to "idle" after finite duration expires
    const activeDur = this.duration!;
    const uExp = clamp(activeDur / TRANSITION_SEC, 0, 1);
    const bExp = smooth(uExp);
    const intAtExp = lerp(this.fromIntensity, this.targetIntensity, bExp);
    const tempoAtExp = lerp(this.fromTempo, this.targetTempo, bExp);
    const hzAtExp = lerp(this.fromHz, this.targetHz, uExp);
    const phaseAtExp = integrateLinearRamp(
      this.phaseBase,
      this.fromHz,
      this.targetHz,
      activeDur,
      TRANSITION_SEC,
    );

    const outDt = time - expireAt;
    const uOut = clamp(outDt / TRANSITION_SEC, 0, 1);
    const bOut = smooth(uOut);
    const intensity = lerp(intAtExp, 0, bOut);
    const tempo = lerp(tempoAtExp, 1, bOut);
    const hz = lerp(hzAtExp, 0, uOut);
    const phase = integrateLinearRamp(
      phaseAtExp,
      hzAtExp,
      0,
      outDt,
      TRANSITION_SEC,
    );
    const settled = uOut >= 1 || intensity <= 0.004;
    return {
      state: "idle",
      previousState: settled ? undefined : this.state,
      blend: settled ? 1 : bOut,
      intensity: settled ? 0 : intensity,
      tempo: settled ? 1 : tempo,
      hz: settled ? 0 : hz,
      phase,
      elapsed: outDt,
      active: !settled,
    };
  }

  handle(signal: PropStateSignal, time: number): boolean {
    const id = validatePropStateId(signal.state);
    if (
      signal.intensity !== undefined &&
      !Number.isFinite(signal.intensity)
    ) {
      throw new Error("Prop state intensity must be finite");
    }
    if (signal.tempo !== undefined && !Number.isFinite(signal.tempo)) {
      throw new Error("Prop state tempo must be finite");
    }
    if (
      signal.duration !== undefined &&
      (!Number.isFinite(signal.duration) || signal.duration <= 0)
    ) {
      throw new Error("Prop state duration must be finite and positive");
    }

    const cur = this.evalRaw(time);
    const spec = this.specs.get(id);
    const nextIntensity =
      id === "idle"
        ? 0
        : clamp(signal.intensity ?? spec?.defaultIntensity ?? 1, 0, 1);
    const nextTempo =
      id === "idle"
        ? 1
        : clamp(signal.tempo ?? spec?.defaultTempo ?? 1, 0.25, 3);
    const nextHz = specHz(spec, id) * nextTempo;
    const sameState = cur.state === id && cur.active === (id !== "idle");

    this.phaseBase = cur.phase;
    this.fromIntensity = cur.intensity;
    this.targetIntensity = nextIntensity;
    this.fromTempo = cur.tempo;
    this.targetTempo = nextTempo;
    this.fromHz = cur.hz;
    this.targetHz = nextHz;
    this.previousState = sameState ? cur.previousState : cur.state;
    this.state = id;
    this.changedAt = time;
    this.duration = id === "idle" ? undefined : signal.duration;
    return true;
  }

  clear(time: number) {
    this.handle({ state: "idle" }, time);
  }

  sample(time: number, reducedMotion = false): PropStateSnapshot {
    const raw = this.evalRaw(time);
    if (!raw.active) return IDLE_PROP_STATE;
    if (reducedMotion) {
      if (raw.state === "idle") return IDLE_PROP_STATE;
      return {
        state: raw.state,
        blend: 1,
        intensity: this.targetIntensity,
        tempo: this.targetTempo,
        phase: 0,
        elapsed: raw.elapsed,
        active: true,
      };
    }
    return {
      state: raw.state,
      ...(raw.previousState ? { previousState: raw.previousState } : {}),
      blend: raw.blend,
      intensity: raw.intensity,
      tempo: raw.tempo,
      phase: raw.phase,
      elapsed: raw.elapsed,
      active: raw.active,
    };
  }

  snapshot() {
    return {
      specs: this.getSpecs(),
      state: this.state,
      previousState: this.previousState ?? null,
      changedAt: this.changedAt,
      fromIntensity: this.fromIntensity,
      targetIntensity: this.targetIntensity,
      fromTempo: this.fromTempo,
      targetTempo: this.targetTempo,
      fromHz: this.fromHz,
      targetHz: this.targetHz,
      phaseBase: this.phaseBase,
      duration: this.duration ?? null,
    };
  }

  restore(data: ReturnType<PropStateTracker["snapshot"]>) {
    this.setSpecs(data.specs);
    this.state = data.state || "idle";
    this.previousState = data.previousState ?? undefined;
    this.changedAt = data.changedAt ?? -100;
    this.fromIntensity = data.fromIntensity ?? 0;
    this.targetIntensity = data.targetIntensity ?? 0;
    this.fromTempo = data.fromTempo ?? 1;
    this.targetTempo = data.targetTempo ?? 1;
    this.fromHz = data.fromHz ?? 0;
    this.targetHz = data.targetHz ?? 0;
    this.phaseBase = data.phaseBase ?? 0;
    this.duration = data.duration ?? undefined;
  }
}

function cueWeights(cue: PropFaceCue | undefined) {
  return {
    focused: cue === "focused" ? 1 : 0,
    excited: cue === "excited" ? 1 : 0,
    cozy: cue === "cozy" ? 1 : 0,
    strain: cue === "strain" ? 1 : 0,
  };
}

function dominantCue(w: ResolvedPropReaction["faceWeights"]): PropFaceCue {
  let best: PropFaceCue = "neutral";
  let bestVal = 0.08;
  for (const key of ["focused", "excited", "cozy", "strain"] as const) {
    if (w[key] > bestVal) {
      bestVal = w[key];
      best = key;
    }
  }
  return best;
}

/** Merge a state-specific HandPoseGuide override cleanly on top of a prop's base HandPoseGuide. */
export function mergeHandGuide(
  base: HandPoseGuide | undefined,
  override: Partial<HandPoseGuide> | undefined,
): HandPoseGuide | undefined {
  if (!override) return base;
  if (!base) return override as HandPoseGuide;
  return {
    ...base,
    ...override,
    mount: override.mount ?? base.mount,
    scale: override.scale ?? base.scale,
  };
}

/** Resolve smoothly blended rig embodiment channels & effective handGuide for the active prop state. */
export function resolvePropReaction(
  specs: readonly PropStateSpec[],
  snapshot: PropStateSnapshot,
  baseGuide?: HandPoseGuide,
): { reaction: ResolvedPropReaction; handGuide?: HandPoseGuide } {
  if (!snapshot.active) {
    return { reaction: NEUTRAL_PROP_REACTION, handGuide: baseGuide };
  }
  const byId = new Map(specs.map((s) => [s.id, s]));
  const currSpec = byId.get(snapshot.state);
  const prevSpec = snapshot.previousState
    ? byId.get(snapshot.previousState)
    : undefined;
  const curr = currSpec?.petReaction;
  const prev = prevSpec?.petReaction;
  const b = clamp(snapshot.blend, 0, 1);
  const scale = clamp(snapshot.intensity, 0, 1);

  const blendNum = (a: number | undefined, c: number | undefined, fallback = 0) =>
    lerp(a ?? fallback, c ?? fallback, b) * scale;

  const pw = cueWeights(prev?.faceCue);
  const cw = cueWeights(curr?.faceCue);
  const faceWeights = {
    focused: lerp(pw.focused, cw.focused, b) * scale,
    excited: lerp(pw.excited, cw.excited, b) * scale,
    cozy: lerp(pw.cozy, cw.cozy, b) * scale,
    strain: lerp(pw.strain, cw.strain, b) * scale,
  };

  const currPattern = curr?.handPattern ?? "idle";
  const prevPattern = prev?.handPattern ?? "idle";
  const handPattern: PropHandPattern =
    currPattern !== "idle"
      ? currPattern
      : b < 0.85
        ? prevPattern
        : "idle";

  const currLift =
    currSpec?.handGuide?.coupledLift ??
    (snapshot.state !== "idle" && baseGuide?.coupledLift ? true : false);
  const prevLift =
    prevSpec?.handGuide?.coupledLift ??
    (snapshot.previousState &&
    snapshot.previousState !== "idle" &&
    baseGuide?.coupledLift
      ? true
      : false);
  const liftWeight =
    lerp(prevLift ? 1 : 0, currLift ? 1 : 0, b) * scale;

  const activeOverride =
    currSpec?.handGuide ?? (b < 0.85 ? prevSpec?.handGuide : undefined);
  const handGuide = mergeHandGuide(baseGuide, activeOverride);

  const reaction: ResolvedPropReaction = {
    active: true,
    state: snapshot.state,
    intensity: scale,
    tempo: snapshot.tempo,
    phase: snapshot.phase,
    headPitch: clamp(blendNum(prev?.headPitch, curr?.headPitch), -1, 1),
    headSway: clamp(blendNum(prev?.headSway, curr?.headSway), 0, 1),
    bodyBounce: clamp(blendNum(prev?.bodyBounce, curr?.bodyBounce), 0, 1),
    rhythmHz:
      lerp(
        specHz(prevSpec, snapshot.previousState ?? "idle"),
        specHz(currSpec, snapshot.state),
        b,
      ) * snapshot.tempo,
    faceWeights,
    faceCue: dominantCue(faceWeights),
    handDrive: clamp(blendNum(prev?.handDrive, curr?.handDrive), 0, 1),
    handPattern,
    liftWeight: clamp(liftWeight, 0, 1),
  };

  return { reaction, handGuide };
}
