import { compose2D, identity2D, type Affine2D } from "./bindings.js";
import {
  composeAttachments,
  type AttachmentInstance,
  type MountFrame,
} from "./attachments.js";
import type { Frame, Shape } from "./index.js";
import type { MountDynamicsMap } from "./springs.js";

export type WardrobeTransitionStyle = "pop" | "drop" | "fade" | "none";

export interface WardrobeTransitionOptions {
  /** Swap animation style (default "pop"). */
  style?: WardrobeTransitionStyle;
  /** Transition duration in seconds, bounded [0, 1.5] (default 0.28). */
  duration?: number;
}

interface ActiveEntry {
  instance: AttachmentInstance;
  enteredAt: number;
  duration: number;
  style: WardrobeTransitionStyle;
}

interface ExitingEntry {
  key: string;
  instance: AttachmentInstance;
  exitedAt: number;
  duration: number;
  style: WardrobeTransitionStyle;
}

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

const smooth = (u: number) => {
  const c = clamp(u, 0, 1);
  return c * c * (3 - 2 * c);
};

/** Springy ease-out overshoot curve peaking around 1.12 and settling smoothly at 1.0. */
function backOut(u: number): number {
  const c = clamp(u, 0, 1);
  const s = 1.9;
  const t = c - 1;
  return 1 + (s + 1) * t * t * t + s * t * t;
}

function easeOutCubic(u: number): number {
  const c = clamp(u, 0, 1);
  return 1 - (1 - c) ** 3;
}

function mountOrigin(m: MountFrame | undefined): { x: number; y: number } {
  if (!m) return { x: 0, y: 0 };
  if (m.volume) return m.volume.origin;
  return { x: m.matrix[4], y: m.matrix[5] };
}

function evalTransition(
  phase: "enter" | "exit",
  style: WardrobeTransitionStyle,
  u: number,
): { scale: number; dx: number; dy: number; alpha: number } {
  if (style === "none") {
    return { scale: 1, dx: 0, dy: 0, alpha: phase === "enter" ? 1 : 0 };
  }
  const c = clamp(u, 0, 1);
  if (phase === "enter") {
    if (style === "fade") {
      return { scale: 1, dx: 0, dy: 0, alpha: 0.08 + 0.92 * smooth(c) };
    }
    if (style === "drop") {
      const e = easeOutCubic(c);
      const settle = Math.sin(c * Math.PI) * 0.06;
      return {
        scale: 0.92 + 0.08 * e + settle,
        dx: 0,
        dy: -(1 - e) * 24,
        alpha: 0.15 + 0.85 * smooth(c / 0.36),
      };
    }
    // "pop": crisp springy pop-in from 0.38 -> ~1.12 -> 1.0
    const s = Math.max(0.2, 0.38 + 0.62 * backOut(c));
    return {
      scale: s,
      dx: 0,
      dy: (1 - easeOutCubic(c)) * 6,
      alpha: 0.15 + 0.85 * smooth(c / 0.3),
    };
  }

  // phase === "exit"
  if (style === "fade") {
    return { scale: 1, dx: 0, dy: 0, alpha: 1 - smooth(c) };
  }
  if (style === "drop") {
    const e = c * c;
    return {
      scale: 1 - 0.14 * e,
      dx: 0,
      dy: -e * 14,
      alpha: 1 - smooth(c),
    };
  }
  // "pop" exit
  const e = c * c;
  return {
    scale: Math.max(0.25, 1 - 0.45 * e),
    dx: 0,
    dy: e * 4,
    alpha: 1 - smooth(c),
  };
}

function applySwapTransform(
  shape: Shape,
  origin: { x: number; y: number },
  tr: { scale: number; dx: number; dy: number; alpha: number },
): Shape {
  const prevOpacity = Number(shape.attrs.opacity ?? 1);
  const nextOpacity = Math.round(prevOpacity * tr.alpha * 1000) / 1000;
  // Preserve mask/clipPath alignment (e.g. body.surface decals or clipped eyes) by animating opacity only
  if (shape.mask || shape.clipPath) {
    return {
      ...shape,
      attrs: { ...shape.attrs, opacity: nextOpacity },
    };
  }
  const pivot: Affine2D = [
    tr.scale,
    0,
    0,
    tr.scale,
    origin.x + tr.dx - origin.x * tr.scale,
    origin.y + tr.dy - origin.y * tr.scale,
  ];
  const nextTransform = compose2D(pivot, shape.transform ?? identity2D);
  return {
    ...shape,
    transform: nextTransform,
    attrs: { ...shape.attrs, opacity: nextOpacity },
  };
}

function sameAttachmentContent(a: AttachmentInstance, b: AttachmentInstance): boolean {
  if (a.id !== b.id || a.attachment.id !== b.attachment.id || a.color !== b.color) {
    return false;
  }
  return JSON.stringify(a.parameters ?? null) === JSON.stringify(b.parameters ?? null);
}

function resolveOptions(options?: WardrobeTransitionOptions): {
  style: WardrobeTransitionStyle;
  duration: number;
} {
  const style = options?.style ?? "pop";
  if (!["pop", "drop", "fade", "none"].includes(style)) {
    throw new Error(`Invalid wardrobe transition style: ${String(style)}`);
  }
  const rawDur = options?.duration ?? (style === "none" ? 0 : 0.28);
  if (typeof rawDur !== "number" || !Number.isFinite(rawDur) || rawDur < 0 || rawDur > 1.5) {
    throw new Error("Wardrobe transition duration must be finite in [0, 1.5]");
  }
  return { style, duration: style === "none" ? 0 : rawDur };
}

/**
 * Pure, clock-free runtime wardrobe controller managing live attachment swaps
 * with smooth analytical enter/exit transitions (pop, drop, fade, or none).
 */
export class WardrobeController {
  private entries: ActiveEntry[] = [];
  private exiting: ExitingEntry[] = [];
  private exitSerial = 0;

  constructor(initial: readonly AttachmentInstance[] = []) {
    this.entries = initial.map((instance) => ({
      instance,
      enteredAt: -100,
      duration: 0,
      style: "none",
    }));
  }

  getInstances(): AttachmentInstance[] {
    return this.entries.map((e) => e.instance);
  }

  private pruneExiting(time: number) {
    this.exiting = this.exiting.filter(
      (e) => e.duration > 0 && time - e.exitedAt < e.duration,
    );
  }

  /** Replace the full active attachment set, smoothly animating added and removed items. */
  set(
    next: readonly AttachmentInstance[],
    time: number,
    options?: WardrobeTransitionOptions,
  ): { added: AttachmentInstance[]; removed: AttachmentInstance[] } {
    if (!Number.isFinite(time) || time < 0) {
      throw new Error("Time must be finite and non-negative");
    }
    const { style, duration } = resolveOptions(options);
    this.pruneExiting(time);

    // Validate unique mounts & ids up front before mutating
    const mounts = new Set<string>();
    const ids = new Set<string>();
    for (const inst of next) {
      if (ids.has(inst.id)) throw new Error(`Duplicate attachment id: ${inst.id}`);
      if (mounts.has(inst.attachment.mount)) {
        throw new Error(`Mount occupied: ${inst.attachment.mount}`);
      }
      ids.add(inst.id);
      mounts.add(inst.attachment.mount);
    }

    const removed: AttachmentInstance[] = [];
    const added: AttachmentInstance[] = [];
    const exitDur = Math.max(0, duration * 0.72);

    for (const prev of this.entries) {
      const kept = next.find((n) => sameAttachmentContent(n, prev.instance));
      if (!kept) {
        removed.push(prev.instance);
        if (exitDur > 0 && style !== "none") {
          this.exiting.push({
            key: `exit${++this.exitSerial}`,
            instance: prev.instance,
            exitedAt: time,
            duration: exitDur,
            style,
          });
        }
      }
    }

    const nextEntries: ActiveEntry[] = next.map((inst) => {
      const unchanged = this.entries.find((e) =>
        sameAttachmentContent(e.instance, inst),
      );
      if (unchanged) return unchanged;
      added.push(inst);
      return {
        instance: inst,
        enteredAt: time,
        duration,
        style,
      };
    });

    this.entries = nextEntries;
    return { added, removed };
  }

  /** Equip one attachment, smoothly replacing any existing attachment occupying the same mount. */
  wear(
    instance: AttachmentInstance,
    time: number,
    options?: WardrobeTransitionOptions,
  ): { added: AttachmentInstance[]; removed: AttachmentInstance[] } {
    const filtered = this.entries
      .map((e) => e.instance)
      .filter(
        (existing) =>
          existing.id !== instance.id &&
          existing.attachment.mount !== instance.attachment.mount,
      );
    return this.set([...filtered, instance], time, options);
  }

  /** Remove attachments matching an instance id, attachment type id, or mount name. */
  unwear(
    idOrMount: string,
    time: number,
    options?: WardrobeTransitionOptions,
  ): { added: AttachmentInstance[]; removed: AttachmentInstance[] } {
    const filtered = this.entries
      .map((e) => e.instance)
      .filter(
        (existing) =>
          existing.id !== idOrMount &&
          existing.attachment.id !== idOrMount &&
          existing.attachment.mount !== idOrMount,
      );
    return this.set(filtered, time, options);
  }

  /** Remove all active attachments with smooth exit animation. */
  clear(time: number, options?: WardrobeTransitionOptions) {
    return this.set([], time, options);
  }

  isTransitioning(time: number): boolean {
    if (this.exiting.some((e) => e.duration > 0 && time - e.exitedAt < e.duration)) {
      return true;
    }
    return this.entries.some(
      (e) => e.duration > 0 && time >= e.enteredAt && time - e.enteredAt < e.duration,
    );
  }

  /** Compose active attachments + animated enter/exit swap transitions onto a sampled Frame. */
  compose(
    frame: Frame,
    time: number,
    dynamics?: MountDynamicsMap,
    reducedMotion = false,
  ): Frame {
    const activeInstances = this.entries.map((e) => e.instance);
    if (reducedMotion) {
      return composeAttachments(frame, activeInstances, 0, dynamics);
    }

    const liveExiting = this.exiting.filter(
      (e) => e.duration > 0 && time >= e.exitedAt && time - e.exitedAt < e.duration,
    );

    let out = composeAttachments(frame, activeInstances, time, dynamics);

    // Apply smooth enter transforms to newly worn active attachments
    const activeTransitions = new Map<
      string,
      { origin: { x: number; y: number }; tr: { scale: number; dx: number; dy: number; alpha: number } }
    >();
    for (const entry of this.entries) {
      if (entry.duration <= 0 || entry.style === "none") continue;
      const dt = time - entry.enteredAt;
      if (dt < 0 || dt >= entry.duration) continue;
      const u = clamp(dt / entry.duration, 0, 1);
      activeTransitions.set(`attachment-${entry.instance.id}-`, {
        origin: mountOrigin(frame.mounts?.[entry.instance.attachment.mount]),
        tr: evalTransition("enter", entry.style, u),
      });
    }

    if (activeTransitions.size > 0) {
      out = {
        ...out,
        shapes: out.shapes.map((shape) => {
          for (const [prefix, anim] of activeTransitions) {
            if (shape.id.startsWith(prefix)) {
              return applySwapTransform(shape, anim.origin, anim.tr);
            }
          }
          return shape;
        }),
      };
    }

    // Compose exiting attachments individually so mount replacements never conflict
    if (liveExiting.length > 0) {
      const baseIds = new Set(frame.shapes.map((s) => s.id));
      const slotRank = new Map(Object.keys(frame.slots ?? {}).map((k, i) => [k, i]));
      const extraInsertions: { slot: string; shape: Shape }[] = [];
      const extraExitResources: NonNullable<Frame["resources"]> = [];

      for (const ex of liveExiting) {
        const dt = time - ex.exitedAt;
        const u = clamp(dt / ex.duration, 0, 1);
        const tr = evalTransition("exit", ex.style, u);
        if (tr.alpha <= 0.015) continue;
        // Skip incompatible mounts gracefully (e.g. if rig changed)
        if (!frame.mounts?.[ex.instance.attachment.mount]) continue;
        const tempInstance: AttachmentInstance = {
          ...ex.instance,
          id: `${ex.key}_${ex.instance.id}`.replace(/[^a-zA-Z0-9_-]/g, "_"),
        };
        try {
          const single = composeAttachments(frame, [tempInstance], time, dynamics);
          const origin = mountOrigin(frame.mounts?.[ex.instance.attachment.mount]);
          const prefix = `attachment-${tempInstance.id}-`;
          for (const res of single.resources ?? []) {
            if (res.id.startsWith(prefix)) {
              extraExitResources.push(res);
            }
          }
          for (const s of single.shapes) {
            if (!baseIds.has(s.id) && s.id.startsWith(prefix)) {
              extraInsertions.push({
                slot: (s as Shape & { slot?: string }).slot ?? ex.instance.attachment.slot,
                shape: applySwapTransform(s, origin, tr),
              });
            }
          }
        } catch {
          // Ignore exiting item if frame/rig no longer exposes its mount
        }
      }

      if (extraInsertions.length > 0) {
        // Insert exiting shapes at their target slot positions before/alongside current shapes
        const bySlotIndex = new Map<number, Shape[]>();
        for (const item of extraInsertions) {
          const idx = frame.slots?.[item.slot] ?? out.shapes.length;
          const clampedIdx = clamp(idx, 0, out.shapes.length);
          const arr = bySlotIndex.get(clampedIdx) ?? [];
          arr.push(item.shape);
          bySlotIndex.set(clampedIdx, arr);
        }
        const merged: Shape[] = [];
        for (let i = 0; i <= out.shapes.length; i++) {
          const extra = bySlotIndex.get(i);
          if (extra) merged.push(...extra);
          if (i < out.shapes.length) merged.push(out.shapes[i]!);
        }
        // Preserve slotRank readability for debugging while keeping frame metadata intact
        void slotRank;
        out = {
          ...out,
          ...(extraExitResources.length
            ? { resources: [...(out.resources ?? []), ...extraExitResources] }
            : {}),
          shapes: merged,
        };
      }
    }

    return out;
  }
}
