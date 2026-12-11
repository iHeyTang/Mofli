import type { Frame } from "./index.js";
import type { MountFrame } from "./attachments.js";

/** Pure, bounded 2nd-order spring-damper dynamics output for one mount or member. */
export interface MountDynamics {
  /** Inertial horizontal sway in mount-normalized units (positive = right lag). */
  swayX: number;
  /** Inertial vertical bounce/lag in mount-normalized units (positive = downward stretch). */
  swayY: number;
  /** Inertial rotational lag in radians. */
  twist: number;
  /** Inertial vertical squash/stretch impulse in [-0.35, 0.35]. */
  squash: number;
}

export type MountDynamicsMap = Record<string, MountDynamics>;

export interface SpringConfig {
  /** Natural angular frequency (rad/s). Higher = snappier. Default 16. */
  omega?: number;
  /** Damping ratio zeta. <1 under-damped (bouncy), 1 critical. Default 0.42. */
  zeta?: number;
  /** Optional symmetric output clamp. */
  maxAbs?: number;
}

const MAX_SUBSTEP = 1 / 120;
const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

/** Unconditionally stable sub-stepped 2nd-order scalar spring-damper oscillator. */
export class Spring1D {
  value: number;
  velocity = 0;
  readonly omega: number;
  readonly zeta: number;
  readonly maxAbs: number;

  constructor(initial = 0, config: SpringConfig = {}) {
    this.value = Number.isFinite(initial) ? initial : 0;
    this.omega = clamp(config.omega ?? 16, 1, 60);
    this.zeta = clamp(config.zeta ?? 0.42, 0.08, 2.5);
    this.maxAbs = Math.max(0.05, config.maxAbs ?? 4);
  }

  /** Advance the spring toward `target` with optional external acceleration impulse. */
  step(target: number, dt: number, externalAccel = 0): number {
    if (!Number.isFinite(dt) || dt <= 0) return this.value;
    const safeTarget = Number.isFinite(target) ? target : 0;
    const safeExt = Number.isFinite(externalAccel)
      ? clamp(externalAccel, -200, 200)
      : 0;
    const total = Math.min(dt, 0.05);
    const steps = Math.max(1, Math.ceil(total / MAX_SUBSTEP));
    const h = total / steps;
    const w2 = this.omega * this.omega;
    const c = 2 * this.zeta * this.omega;

    for (let i = 0; i < steps; i++) {
      const acc = -w2 * (this.value - safeTarget) - c * this.velocity + safeExt;
      this.velocity += acc * h;
      this.value += this.velocity * h;
      if (this.value > this.maxAbs) {
        this.value = this.maxAbs;
        if (this.velocity > 0) this.velocity *= -0.25;
      } else if (this.value < -this.maxAbs) {
        this.value = -this.maxAbs;
        if (this.velocity < 0) this.velocity *= -0.25;
      }
    }
    if (!Number.isFinite(this.value) || !Number.isFinite(this.velocity)) {
      this.value = 0;
      this.velocity = 0;
    }
    return this.value;
  }

  impulse(deltaVelocity: number) {
    if (!Number.isFinite(deltaVelocity)) return;
    this.velocity = clamp(this.velocity + deltaVelocity, -30, 30);
  }

  reset(value = 0) {
    this.value = Number.isFinite(value) ? value : 0;
    this.velocity = 0;
  }
}

/** Paired 2D 2nd-order spring oscillator for smooth position/tilt/tail follow-through. */
export class Spring2D {
  readonly x: Spring1D;
  readonly y: Spring1D;

  constructor(initialX = 0, initialY = 0, config: SpringConfig = {}) {
    this.x = new Spring1D(initialX, config);
    this.y = new Spring1D(initialY, config);
  }

  step(
    targetX: number,
    targetY: number,
    dt: number,
    accelX = 0,
    accelY = 0,
  ): { x: number; y: number } {
    return {
      x: this.x.step(targetX, dt, accelX),
      y: this.y.step(targetY, dt, accelY),
    };
  }

  impulse(vx: number, vy: number) {
    this.x.impulse(vx);
    this.y.impulse(vy);
  }

  reset(x = 0, y = 0) {
    this.x.reset(x);
    this.y.reset(y);
  }
}

interface MountKinematics {
  x: number;
  y: number;
  vx: number;
  vy: number;
  roll: number;
  omegaRoll: number;
  swayX: Spring1D;
  swayY: Spring1D;
  twist: Spring1D;
  squash: Spring1D;
}

function measureMount(m: MountFrame): {
  x: number;
  y: number;
  scale: number;
  roll: number;
} {
  if (m.volume) {
    const v = m.volume;
    const roll = Math.atan2(-v.down[0]!, v.down[1]!);
    return {
      x: v.origin.x,
      y: v.origin.y,
      scale: Math.max(12, v.scale),
      roll,
    };
  }
  const [a, b, , , x, y] = m.matrix;
  return {
    x,
    y,
    scale: Math.max(12, Math.hypot(a, b)),
    roll: Math.atan2(b, a),
  };
}

function angleDelta(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Explicit runtime 2nd-order spring solver for mount-driven secondary motion.
 * Never mutates Frame or Rig state; deterministic sampling stays untouched when omitted.
 */
export class SecondaryMotionSolver {
  private states = new Map<string, MountKinematics>();
  private readonly config: Required<SpringConfig>;

  constructor(config: SpringConfig = {}) {
    this.config = {
      omega: clamp(config.omega ?? 16.5, 4, 48),
      zeta: clamp(config.zeta ?? 0.38, 0.14, 1.4),
      maxAbs: clamp(config.maxAbs ?? 0.85, 0.2, 2),
    };
  }

  private stepEntry(key: string, mount: MountFrame, dt: number): MountDynamics {
    const cur = measureMount(mount);
    const prev = this.states.get(key);
    if (!prev || dt <= 1e-5) {
      const next: MountKinematics = prev ?? {
        x: cur.x,
        y: cur.y,
        vx: 0,
        vy: 0,
        roll: cur.roll,
        omegaRoll: 0,
        swayX: new Spring1D(0, this.config),
        swayY: new Spring1D(0, this.config),
        twist: new Spring1D(0, {
          omega: this.config.omega * 0.92,
          zeta: this.config.zeta,
          maxAbs: 0.72,
        }),
        squash: new Spring1D(0, {
          omega: this.config.omega * 1.15,
          zeta: Math.min(0.65, this.config.zeta + 0.08),
          maxAbs: 0.32,
        }),
      };
      next.x = cur.x;
      next.y = cur.y;
      next.roll = cur.roll;
      this.states.set(key, next);
      return {
        swayX: next.swayX.value,
        swayY: next.swayY.value,
        twist: next.twist.value,
        squash: next.squash.value,
      };
    }

    const safeDt = Math.min(dt, 0.05);
    // Normalize displacement by mount scale so physics feels identical across rig sizes
    const vx = clamp((cur.x - prev.x) / (cur.scale * safeDt), -14, 14);
    const vy = clamp((cur.y - prev.y) / (cur.scale * safeDt), -14, 14);
    const ax = clamp((vx - prev.vx) / safeDt, -90, 90);
    const ay = clamp((vy - prev.vy) / safeDt, -90, 90);
    const dRoll = angleDelta(prev.roll, cur.roll);
    const omegaRoll = clamp(dRoll / safeDt, -16, 16);
    const alphaRoll = clamp((omegaRoll - prev.omegaRoll) / safeDt, -90, 90);

    // Inertial lag opposes host acceleration and velocity (d'Alembert pseudo-force)
    const swayX = prev.swayX.step(0, safeDt, -ax * 0.55 - vx * 5.2);
    const swayY = prev.swayY.step(0, safeDt, -ay * 0.45 - vy * 4.2);
    const twist = prev.twist.step(
      0,
      safeDt,
      -alphaRoll * 0.48 - omegaRoll * 4.6 - ax * 0.22,
    );
    const squash = prev.squash.step(0, safeDt, ay * 0.30 + vy * 2.2);

    prev.x = cur.x;
    prev.y = cur.y;
    prev.vx = vx;
    prev.vy = vy;
    prev.roll = cur.roll;
    prev.omegaRoll = omegaRoll;

    return { swayX, swayY, twist, squash };
  }

  /** Step all mounts present on `frame` and return an immutable snapshot for `composeAttachments`. */
  step(frame: Frame, dt: number, reducedMotion = false): MountDynamicsMap {
    if (reducedMotion || !frame.mounts) {
      if (reducedMotion) this.reset();
      return {};
    }
    const out: MountDynamicsMap = {};
    const seen = new Set<string>();
    for (const [id, mount] of Object.entries(frame.mounts)) {
      seen.add(id);
      out[id] = this.stepEntry(id, mount, dt);
      if (mount.members) {
        for (const [member, child] of Object.entries(mount.members)) {
          const mKey = `${id}/${member}`;
          seen.add(mKey);
          out[mKey] = this.stepEntry(mKey, child, dt);
        }
      }
    }
    for (const key of this.states.keys()) {
      if (!seen.has(key)) this.states.delete(key);
    }
    return out;
  }

  /** Apply an instant physical jolt (e.g., on tap, jump, or reaction) to active mount springs (or one mount). */
  impulse(vx: number, vy: number, twist = 0, mount?: string) {
    for (const [key, s] of this.states) {
      if (mount && key !== mount && !key.startsWith(`${mount}/`)) continue;
      s.swayX.impulse(vx);
      s.swayY.impulse(vy);
      s.twist.impulse(twist);
      s.squash.impulse(vy * 0.5);
    }
  }

  reset() {
    this.states.clear();
  }
}

export const ZERO_DYNAMICS: Readonly<MountDynamics> = Object.freeze({
  swayX: 0,
  swayY: 0,
  twist: 0,
  squash: 0,
});
