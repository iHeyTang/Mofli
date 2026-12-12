import type { AttachmentInstance } from "./attachments.js";
import type { CueSignal } from "./cues.js";
import type { Point, RigPose, SemanticIntent } from "./index.js";
import type { AttachmentRef } from "./pet-config.js";
import type { WardrobeTransitionOptions } from "./wardrobe.js";

export type SequenceStep =
  | { type: "wait"; duration: number }
  | { type: "react"; intent: SemanticIntent; duration?: number }
  | { type: "pose"; pose: RigPose }
  | { type: "look"; point: Point; attention?: number }
  | {
      type: "prop.state";
      state: string;
      intensity?: number;
      tempo?: number;
      duration?: number;
    }
  | {
      type: "impulse";
      x?: number;
      y?: number;
      spin?: number;
      squash?: number;
    }
  | {
      type: "hop";
      dx?: number;
      height?: number;
      duration?: number;
      spin?: number;
    }
  | { type: "cue"; cue: CueSignal }
  | {
      type: "wear";
      attachment: string | AttachmentRef | AttachmentInstance;
      transition?: WardrobeTransitionOptions;
    }
  | {
      type: "unwear";
      target: string;
      transition?: WardrobeTransitionOptions;
    }
  | { type: "say"; text: string; ttl?: number };

export interface PetSequence {
  id?: string;
  /** Optional priority in [0, 100]; higher-priority sequences cannot be preempted by lower-priority ones. */
  priority?: number;
  /** Loop cleanly from step 0 once finished (requires at least one positive wait step). */
  loop?: boolean;
  /** Whether direct user interaction (tap/drag) interrupts the sequence (default true). */
  interruptible?: boolean;
  steps: readonly SequenceStep[];
}

export interface SequenceEndEvent {
  id?: string;
  completed: boolean;
  interrupted: boolean;
}

const VALID_STEP_TYPES = new Set([
  "wait",
  "react",
  "pose",
  "look",
  "prop.state",
  "impulse",
  "hop",
  "cue",
  "wear",
  "unwear",
  "say",
]);

export function validateSequence(raw: PetSequence): PetSequence {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.steps)) {
    throw new Error("Sequence must provide a steps array");
  }
  if (raw.steps.length === 0 || raw.steps.length > 64) {
    throw new Error("Sequence must contain 1–64 steps");
  }
  const priority = raw.priority ?? 10;
  if (!Number.isInteger(priority) || priority < 0 || priority > 100) {
    throw new Error("Sequence priority must be an integer in 0–100");
  }
  let totalWait = 0;
  for (const step of raw.steps) {
    if (!step || typeof step !== "object" || !VALID_STEP_TYPES.has(step.type)) {
      throw new Error(`Invalid sequence step type: ${String((step as { type?: unknown })?.type)}`);
    }
    if (step.type === "wait") {
      if (
        typeof step.duration !== "number" ||
        !Number.isFinite(step.duration) ||
        step.duration < 0 ||
        step.duration > 30
      ) {
        throw new Error("Sequence wait duration must be finite in [0, 30]");
      }
      totalWait += step.duration;
    }
  }
  if (raw.loop && totalWait <= 0) {
    throw new Error("Looping sequence must contain at least one positive wait duration");
  }
  return {
    ...(raw.id ? { id: String(raw.id) } : {}),
    priority,
    loop: Boolean(raw.loop),
    interruptible: raw.interruptible !== false,
    steps: [...raw.steps],
  };
}

/**
 * Pure time-driven choreography player (zero setTimeout / timers).
 * Hosts advance it deterministically with the current simulation timestamp.
 */
export class SequencePlayer {
  private current: PetSequence | null = null;
  private index = 0;
  private waitUntil = 0;

  get active(): boolean {
    return this.current !== null;
  }

  get interruptible(): boolean {
    return this.current ? this.current.interruptible !== false : true;
  }

  get currentId(): string | undefined {
    return this.current?.id;
  }

  play(
    sequence: PetSequence,
    time: number,
  ): { started: boolean; ended?: SequenceEndEvent } {
    if (!Number.isFinite(time) || time < 0) {
      throw new Error("Time must be finite and non-negative");
    }
    const valid = validateSequence(sequence);
    if (this.current && (valid.priority ?? 10) < (this.current.priority ?? 10)) {
      return { started: false };
    }
    const prev = this.current;
    this.current = valid;
    this.index = 0;
    this.waitUntil = time;
    return {
      started: true,
      ...(prev
        ? { ended: { id: prev.id, completed: false, interrupted: true } }
        : {}),
    };
  }

  stop(): SequenceEndEvent | null {
    if (!this.current) return null;
    const ended: SequenceEndEvent = {
      id: this.current.id,
      completed: false,
      interrupted: true,
    };
    this.current = null;
    this.index = 0;
    this.waitUntil = 0;
    return ended;
  }

  /**
   * Execute all steps scheduled at or before `time`.
   * Returns a completion event if a non-looping sequence finished on this tick.
   */
  advance(
    time: number,
    dispatch: (step: Exclude<SequenceStep, { type: "wait" }>, at: number) => void,
  ): SequenceEndEvent | null {
    if (!this.current || !Number.isFinite(time) || time < this.waitUntil) {
      return null;
    }
    // Guard against pathological loops within one frame
    let guard = 0;
    while (this.current && guard++ < 128) {
      if (this.index >= this.current.steps.length) {
        if (this.current.loop) {
          this.index = 0;
          continue;
        }
        const ended: SequenceEndEvent = {
          id: this.current.id,
          completed: true,
          interrupted: false,
        };
        this.current = null;
        this.index = 0;
        return ended;
      }

      if (time < this.waitUntil) return null;
      const step = this.current.steps[this.index]!;
      this.index++;

      if (step.type === "wait") {
        this.waitUntil = Math.max(this.waitUntil, time) + step.duration;
        if (time < this.waitUntil) return null;
      } else {
        dispatch(step, time);
      }
    }
    return null;
  }
}
