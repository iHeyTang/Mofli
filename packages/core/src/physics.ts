export interface PhysicsImpulse {
  /** Horizontal jolt velocity in normalized units (typically -3..3). */
  x?: number;
  /** Vertical jolt velocity in normalized units (positive = downward impact, negative = hop up). */
  y?: number;
  /** Rotational tilt jolt (typically -3..3). */
  spin?: number;
  /** Elastic jelly squash/stretch jolt (typically -3..3). */
  squash?: number;
}

export interface BodyMotionSignal {
  /** Normalized horizontal host velocity (e.g. from dragging widget across screen, clamped [-4, 4]). */
  vx: number;
  /** Normalized vertical host velocity (clamped [-4, 4]). */
  vy: number;
  /** Optional angular twist drive (clamped [-4, 4]). */
  angular?: number;
}

/** External directional soft-body contact pressure (e.g. colliding with another pet or screen edge). */
export interface BodyContactSignal {
  /** Outward direction X pointing from this pet's center TOWARD the contact surface [-1, 1]. */
  nx: number;
  /** Outward direction Y pointing from this pet's center TOWARD the contact surface [-1, 1]. */
  ny: number;
  /** Normalized soft-body compression depth in [0, 1] (0 = none, 1 = deep mochi squish). */
  depth: number;
}

/** Deterministic sampled whole-body physics offset, squash & multi-directional soft-body contacts consumed by rigs. */
export interface BodyPhysicsState {
  active: boolean;
  /** Horizontal body offset in normalized silhouette radius units [-0.26, 0.26]. */
  offsetX: number;
  /** Vertical body offset in normalized silhouette radius units [-0.26, 0.26]. */
  offsetY: number;
  /** Head/body roll tilt in degrees [-24, 24]. */
  rollDeg: number;
  /** Elastic squash-stretch factor [-0.24, 0.24] (+ = wide/flat, - = tall/stretched). */
  squash: number;
  /** Primary smoothed contact normal X pointing toward pressed side [-1, 1]. */
  contactX: number;
  /** Primary smoothed contact normal Y pointing toward pressed side [-1, 1]. */
  contactY: number;
  /** Primary smoothed soft-body contact compression depth [0, 1]. */
  contactDepth: number;
  /** Up to 4 simultaneous smoothed directional soft-body contacts (e.g. sandwiched between multiple pets or a wall). */
  contacts: readonly BodyContactSignal[];
}

export const NEUTRAL_BODY_PHYSICS: Readonly<BodyPhysicsState> = Object.freeze({
  active: false,
  offsetX: 0,
  offsetY: 0,
  rollDeg: 0,
  squash: 0,
  contactX: 0,
  contactY: 0,
  contactDepth: 0,
  contacts: Object.freeze([]),
});

interface RecordedImpulse {
  at: number;
  x: number;
  y: number;
  spin: number;
  squash: number;
}

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

const OMEGA = 15.5;
const ZETA = 0.34;
const OMEGA_D = OMEGA * Math.sqrt(1 - ZETA * ZETA);
const MAX_IMPULSE_AGE = 2.6;
const MAX_IMPULSES = 8;

function dampedResponse(dt: number, omega = OMEGA, zeta = ZETA): number {
  if (dt <= 0 || dt > MAX_IMPULSE_AGE) return 0;
  const wd = omega * Math.sqrt(Math.max(0.05, 1 - zeta * zeta));
  return (Math.exp(-zeta * omega * dt) * Math.sin(wd * dt)) / wd;
}

interface TrackedContact {
  from: BodyContactSignal;
  to: BodyContactSignal;
  at: number;
  dur: number;
}

const MAX_CONTACTS = 4;

/**
 * Pure analytical, clock-free 2nd-order body spring tracker.
 * Superposes damped harmonic impulses + decaying external host velocity + up to 4 simultaneous
 * soft-body directional contacts with zero timers or RNG.
 */
export class BodyPhysicsTracker {
  private impulses: RecordedImpulse[] = [];
  private motion = { vx: 0, vy: 0, angular: 0, at: -100 };
  private contacts: TrackedContact[] = [];

  private evalContact(track: TrackedContact, time: number): BodyContactSignal {
    if (track.at < 0 || time <= track.at) return track.from;
    const u = clamp((time - track.at) / Math.max(0.01, track.dur), 0, 1);
    const e = u * u * (3 - 2 * u);
    const depth = track.from.depth + (track.to.depth - track.from.depth) * e;
    if (depth <= 0.002) return { nx: 0, ny: 0, depth: 0 };
    const nx = track.from.nx + (track.to.nx - track.from.nx) * e;
    const ny = track.from.ny + (track.to.ny - track.from.ny) * e;
    const len = Math.hypot(nx, ny);
    return len > 1e-4 ? { nx: nx / len, ny: ny / len, depth } : { nx: 0, ny: 0, depth: 0 };
  }

  private contactsAt(time: number): BodyContactSignal[] {
    const out: BodyContactSignal[] = [];
    for (const track of this.contacts) {
      const c = this.evalContact(track, time);
      if (c.depth > 0.002) out.push(c);
    }
    out.sort((a, b) => b.depth - a.depth);
    return out;
  }

  /** Apply up to 4 simultaneous directional soft-body contacts (e.g. pinched between multiple pets or a wall). */
  setContacts(signals: readonly BodyContactSignal[], time: number) {
    if (!Number.isFinite(time) || time < 0) {
      throw new Error("Time must be finite and non-negative");
    }
    const current = this.contactsAt(time);
    const normalized: BodyContactSignal[] = [];
    for (const sig of signals) {
      if (!sig || !Number.isFinite(sig.depth) || sig.depth <= 0.002) continue;
      if (!Number.isFinite(sig.nx) || !Number.isFinite(sig.ny)) {
        throw new Error("Contact normal must be finite");
      }
      const len = Math.hypot(sig.nx, sig.ny);
      if (len < 1e-5) continue;
      normalized.push({
        nx: sig.nx / len,
        ny: sig.ny / len,
        depth: clamp(sig.depth, 0, 1),
      });
    }
    normalized.sort((a, b) => b.depth - a.depth);
    const targets = normalized.slice(0, MAX_CONTACTS);

    // If releasing all contacts after noticeable squish, emit elastic pop-back rebound!
    if (targets.length === 0 && current.length > 0) {
      const top = current[0]!;
      if (top.depth > 0.16) {
        let sumX = 0;
        let sumY = 0;
        let maxD = 0;
        for (const c of current) {
          sumX += c.nx * c.depth;
          sumY += c.ny * c.depth;
          if (c.depth > maxD) maxD = c.depth;
        }
        this.impulse(
          {
            x: clamp(-sumX * 0.65, -2, 2),
            y: clamp(-sumY * 0.65, -2, 2),
            spin: clamp(-sumX * 0.45, -2, 2),
            squash: -maxD * 0.44,
          },
          time,
        );
      }
    }

    const usedCur = new Set<number>();
    const nextTracks: TrackedContact[] = [];
    for (const target of targets) {
      let bestIdx = -1;
      let bestDot = 0.5;
      for (let i = 0; i < current.length; i++) {
        if (usedCur.has(i)) continue;
        const c = current[i]!;
        const dot = c.nx * target.nx + c.ny * target.ny;
        if (dot > bestDot) {
          bestDot = dot;
          bestIdx = i;
        }
      }
      const from =
        bestIdx >= 0
          ? (usedCur.add(bestIdx), current[bestIdx]!)
          : { nx: target.nx, ny: target.ny, depth: 0 };
      nextTracks.push({ from, to: target, at: time, dur: 0.075 });
    }
    // Smoothly fade out any released contacts
    for (let i = 0; i < current.length; i++) {
      if (usedCur.has(i) || nextTracks.length >= MAX_CONTACTS) continue;
      const c = current[i]!;
      nextTracks.push({
        from: c,
        to: { nx: c.nx, ny: c.ny, depth: 0 },
        at: time,
        dur: 0.14,
      });
    }
    this.contacts = nextTracks;
  }

  /** Apply or clear a single directional soft-body contact pressure (convenience wrapper over setContacts). */
  setContact(signal: BodyContactSignal | null, time: number) {
    this.setContacts(signal ? [signal] : [], time);
  }

  impulse(signal: PhysicsImpulse, time: number) {
    if (!Number.isFinite(time) || time < 0) {
      throw new Error("Time must be finite and non-negative");
    }
    const x = signal.x ?? 0;
    const y = signal.y ?? 0;
    const spin = signal.spin ?? 0;
    const squash = signal.squash ?? 0;
    if (![x, y, spin, squash].every(Number.isFinite)) {
      throw new Error("Physics impulse components must be finite numbers");
    }
    this.impulses = this.impulses.filter(
      (i) => time >= i.at && time - i.at < MAX_IMPULSE_AGE,
    );
    this.impulses.push({
      at: time,
      x: clamp(x, -4, 4),
      y: clamp(y, -4, 4),
      spin: clamp(spin, -4, 4),
      squash: clamp(squash, -4, 4),
    });
    if (this.impulses.length > MAX_IMPULSES) {
      this.impulses.splice(0, this.impulses.length - MAX_IMPULSES);
    }
  }

  feedMotion(signal: BodyMotionSignal, time: number) {
    if (!Number.isFinite(time) || time < 0) {
      throw new Error("Time must be finite and non-negative");
    }
    const vx = signal.vx;
    const vy = signal.vy;
    const angular = signal.angular ?? 0;
    if (![vx, vy, angular].every(Number.isFinite)) {
      throw new Error("Body motion velocity must be finite");
    }
    // Smooth EMA blend on rapid host updates to avoid jitter while preserving snap
    const dt = this.motion.at >= 0 ? Math.max(0, time - this.motion.at) : 1;
    const prevDecay = Math.exp(-dt * 12);
    this.motion = {
      vx: clamp(this.motion.vx * prevDecay + clamp(vx, -4, 4) * (1 - prevDecay * 0.55), -4, 4),
      vy: clamp(this.motion.vy * prevDecay + clamp(vy, -4, 4) * (1 - prevDecay * 0.55), -4, 4),
      angular: clamp(
        this.motion.angular * prevDecay + clamp(angular, -4, 4) * (1 - prevDecay * 0.55),
        -4,
        4,
      ),
      at: time,
    };
  }

  reset() {
    this.impulses = [];
    this.motion = { vx: 0, vy: 0, angular: 0, at: -100 };
    this.contacts = [];
  }

  sample(time: number, reducedMotion = false): BodyPhysicsState {
    if (reducedMotion) return NEUTRAL_BODY_PHYSICS;
    let ox = 0;
    let oy = 0;
    let roll = 0;
    let sq = 0;

    for (const imp of this.impulses) {
      const dt = time - imp.at;
      if (dt <= 0 || dt >= MAX_IMPULSE_AGE) continue;
      const rPos = dampedResponse(dt, OMEGA, ZETA);
      const rRoll = dampedResponse(dt, OMEGA * 0.88, ZETA * 1.05);
      const rSq = dampedResponse(dt, OMEGA * 1.18, ZETA * 1.1);
      ox += imp.x * rPos * 1.25;
      oy += imp.y * rPos * 1.25;
      roll += (imp.spin * 115 + imp.x * 58) * rRoll;
      sq += (imp.squash * 1.45 + imp.y * 0.72) * rSq;
    }

    if (this.motion.at >= 0 && time >= this.motion.at) {
      const dt = time - this.motion.at;
      const decay = Math.exp(-dt * 6.2);
      if (decay > 0.008) {
        const vx = this.motion.vx * decay;
        const vy = this.motion.vy * decay;
        const ang = this.motion.angular * decay;
        // Inertial lag leans slightly opposite the direction of host travel
        ox += -vx * 0.048;
        oy += -vy * 0.042;
        roll += -vx * 5.8 + ang * 6.5;
        sq += -vy * 0.045 + Math.abs(vx) * 0.018;
      }
    }

    const activeContacts = this.contactsAt(time);
    const primary = activeContacts[0] ?? { nx: 0, ny: 0, depth: 0 };
    const active =
      Math.abs(ox) > 0.0015 ||
      Math.abs(oy) > 0.0015 ||
      Math.abs(roll) > 0.08 ||
      Math.abs(sq) > 0.0015 ||
      activeContacts.length > 0;
    if (!active) return NEUTRAL_BODY_PHYSICS;

    // Keep exact closed-form damped frequency constant referenced for stability
    void OMEGA_D;
    return {
      active: true,
      offsetX: clamp(ox, -0.26, 0.26),
      offsetY: clamp(oy, -0.26, 0.26),
      rollDeg: clamp(roll, -24, 24),
      squash: clamp(sq, -0.24, 0.24),
      contactX: clamp(primary.nx, -1, 1),
      contactY: clamp(primary.ny, -1, 1),
      contactDepth: clamp(primary.depth, 0, 1),
      contacts: activeContacts,
    };
  }
}
