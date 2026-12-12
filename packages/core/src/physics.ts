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

export type LocomotionPhase = "idle" | "crouch" | "airborne" | "land";

/**
 * Host-supplied active locomotion state (distinct from passive drag `feedMotion`).
 * The host owns world coordinates, gravity, and terrain; Mofli embodies the motion
 * with crouch anticipation, forward-leaning airborne stretch, bottom floor-squash landing,
 * trajectory-leading gaze, and paw articulation.
 */
export interface BodyLocomotionSignal {
  /** Normalized active horizontal velocity [-4, 4] (+ right, - left). */
  vx?: number;
  /** Normalized active vertical velocity [-4, 4] (- upward takeoff, + downward fall). */
  vy?: number;
  /** Whether the creature is currently touching a supporting surface (default true). */
  grounded?: boolean;
  /** Optional explicit locomotion phase ("idle" | "crouch" | "airborne" | "land"). */
  phase?: LocomotionPhase;
  /** Optional normalized anticipation/impact intensity [0, 1] (default 0.65). */
  intensity?: number;
  /** Optional horizontal look-ahead bias [-1, 1] (-1 left, +1 right). */
  facing?: number;
}

/** Self-contained directional hop impulse (works even inside a fixed container). */
export interface HopSignal {
  /** Horizontal hop direction & excursion [-1, 1] (-1 left, 0 straight up, +1 right). */
  dx?: number;
  /** Vertical jump intensity [0.15, 1.5] (default 0.85). */
  height?: number;
  /** Total hop arc duration in seconds [0.22, 1.4] (default 0.56). */
  duration?: number;
  /** Optional playful air-tilt / spin emphasis [-1, 1]. */
  spin?: number;
}

/** Deterministic sampled whole-body physics offset, squash, active locomotion & multi-directional soft-body contacts consumed by rigs. */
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
  /** Active locomotion embodiment phase ("idle" | "crouch" | "airborne" | "land"). */
  locomotionPhase: LocomotionPhase;
  /** Normalized forward gaze yaw hint from active locomotion [-1, 1]. */
  locomotionLookX: number;
  /** Normalized forward gaze pitch/vertical hint from active locomotion [-1, 1] (- up, + down). */
  locomotionLookY: number;
  /** Normalized airborne factor [0, 1] (0 = grounded, 1 = full airborne tuck/stretch). */
  airborne: number;
  /** Normalized active directional stride speed [-1, 1] for paws & ears. */
  locomotionStride: number;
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
  locomotionPhase: "idle",
  locomotionLookX: 0,
  locomotionLookY: 0,
  airborne: 0,
  locomotionStride: 0,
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

interface RecordedHop {
  at: number;
  dx: number;
  height: number;
  duration: number;
  spin: number;
}

interface ActiveLocomotion {
  vx: number;
  vy: number;
  grounded: boolean;
  phase: LocomotionPhase;
  intensity: number;
  facing: number;
  at: number;
}

interface RecordedLanding {
  at: number;
  intensity: number;
  carryRoll: number;
  carryLookX: number;
}

interface LocomotionChannels {
  ox: number;
  oy: number;
  roll: number;
  sq: number;
  floorContact: number;
  airborne: number;
  stride: number;
  lookX: number;
  lookY: number;
}

interface LocomotionBlend {
  from: LocomotionChannels;
  at: number;
  dur: number;
  gazeDur: number;
}

const VALID_LOCOMOTION_PHASES = new Set<LocomotionPhase>([
  "idle",
  "crouch",
  "airborne",
  "land",
]);

/**
 * Pure analytical, clock-free 2nd-order body spring tracker.
 * Superposes damped harmonic impulses + decaying external host velocity + active locomotion
 * embodiment (crouch / airborne / bottom-squash landing / directional hops) + up to 4 simultaneous
 * soft-body directional contacts with zero timers or RNG.
 */
export class BodyPhysicsTracker {
  private impulses: RecordedImpulse[] = [];
  private motion = { vx: 0, vy: 0, angular: 0, at: -100 };
  private locomotion: ActiveLocomotion | null = null;
  private locomotionBlend: LocomotionBlend | null = null;
  private landing: RecordedLanding | null = null;
  private activeHop: RecordedHop | null = null;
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

  private evalRawLocomotion(time: number): { ch: LocomotionChannels; phase: LocomotionPhase } {
    let ox = 0;
    let oy = 0;
    let roll = 0;
    let sq = 0;
    let floorContact = 0;
    let airborne = 0;
    let stride = 0;
    let lookX = 0;
    let lookY = 0;
    let phase: LocomotionPhase = "idle";

    if (this.locomotion && time >= this.locomotion.at) {
      const l = this.locomotion;
      const dt = time - l.at;
      const staleDecay = Math.exp(-Math.max(0, dt - 0.16) * (l.grounded ? 5.5 : 2.6));
      if (staleDecay > 0.01) {
        const vx = l.vx * staleDecay;
        const vy = l.vy * staleDecay;
        const speedX = Math.abs(vx);
        if (l.phase === "crouch") {
          const k = l.intensity * staleDecay;
          phase = "crouch";
          oy += 0.082 * k;
          sq += 0.142 * k;
          roll += -l.facing * 2.4 * k;
          floorContact = Math.max(floorContact, 0.44 * k);
          lookX = clamp(l.facing * 0.85 * staleDecay, -1, 1);
          lookY = -0.36 * k;
        } else if (!l.grounded || l.phase === "airborne") {
          phase = "airborne";
          airborne = staleDecay;
          stride = clamp(vx / 1.8, -1, 1);
          // Active hop leans eagerly INTO velocity and stretches vertically with vertical speed,
          // softly rounding at apex where |vy| -> 0
          roll += clamp(vx * 7.2, -16, 16);
          sq += -clamp(Math.abs(vy) * 0.088 + 0.036, 0, 0.185) * staleDecay;
          ox += clamp(vx * 0.02, -0.055, 0.055);
          oy += clamp(vy * 0.016, -0.045, 0.045);
          const dirLookX =
            Math.abs(vx) > 0.1
              ? clamp(vx * 0.65 + l.facing * 0.35, -1, 1)
              : l.facing * 0.82;
          lookX = dirLookX * staleDecay;
          lookY = clamp(vy * 0.56 * staleDecay, -0.85, 0.85);
        } else if (speedX > 0.04) {
          stride = clamp(vx / 1.8, -1, 1);
          const strideWeight = clamp(speedX / 1.4, 0, 1);
          const bounce = Math.abs(Math.sin(time * 14));
          roll += vx * 5.0;
          oy -= bounce * 0.034 * strideWeight;
          sq += Math.cos(time * 28) * 0.028 * strideWeight;
          lookX = clamp(vx * 0.72, -1, 1);
        }
      }
    }

    // 2-beat damped elastic mochi landing cushion (deep floor compression -> light rebound -> settle)
    if (this.landing && time >= this.landing.at) {
      const dt = time - this.landing.at;
      const dur = 0.46;
      if (dt < dur) {
        const u = dt / dur;
        const env = Math.exp(-u * 2.55) * (1 - u * 0.85);
        const wave = Math.sin(u * Math.PI * 2.15) * env;
        const cushion = u < 0.5 ? Math.pow(Math.sin((u / 0.5) * Math.PI), 1.25) : 0;
        const imp = this.landing.intensity;
        floorContact = Math.max(floorContact, clamp(imp * 0.62 * cushion, 0, 0.76));
        oy += (0.058 * wave + 0.022 * cushion) * imp;
        sq += (0.205 * wave + 0.048 * cushion) * imp;
        // Carry landing forward-momentum tilt & landing gaze smoothly into impact, then spring upright
        roll += this.landing.carryRoll * Math.exp(-u * 4.2) * Math.cos(u * Math.PI * 1.35) * (1 - u);
        if (Math.abs(lookX) < 0.01) {
          lookX += this.landing.carryLookX * Math.exp(-u * 3.5) * (1 - u);
          lookY += 0.24 * cushion * imp;
        }
        if (phase === "idle") phase = "land";
      }
    }

    return {
      ch: { ox, oy, roll, sq, floorContact, airborne, stride, lookX, lookY },
      phase,
    };
  }

  private sampleLocomotionChannels(time: number): { ch: LocomotionChannels; phase: LocomotionPhase } {
    const raw = this.evalRawLocomotion(time);
    const b = this.locomotionBlend;
    if (!b || time < b.at) return raw;
    const u = clamp((time - b.at) / Math.max(0.01, b.dur), 0, 1);
    const gu = clamp((time - b.at) / Math.max(0.01, b.gazeDur), 0, 1);
    if (u >= 1 && gu >= 1) return raw;
    const e = u * u * (3 - 2 * u);
    const inv = 1 - e;
    const ge = gu * gu * (3 - 2 * gu);
    const ginv = 1 - ge;
    const f = b.from;
    const t = raw.ch;
    return {
      phase: raw.phase,
      ch: {
        ox: f.ox * inv + t.ox * e,
        oy: f.oy * inv + t.oy * e,
        roll: f.roll * inv + t.roll * e,
        sq: f.sq * inv + t.sq * e,
        floorContact: f.floorContact * inv + t.floorContact * e,
        airborne: f.airborne * inv + t.airborne * e,
        stride: f.stride * inv + t.stride * e,
        lookX: f.lookX * ginv + t.lookX * ge,
        lookY: f.lookY * ginv + t.lookY * ge,
      },
    };
  }

  /** Feed host-driven active locomotion state (separate from passive drag `feedMotion`). */
  setLocomotion(signal: BodyLocomotionSignal | null, time: number) {
    if (!Number.isFinite(time) || time < 0) {
      throw new Error("Time must be finite and non-negative");
    }
    const prevSample = this.sampleLocomotionChannels(time);
    const prevPhase: LocomotionPhase = this.locomotion
      ? !this.locomotion.grounded || this.locomotion.phase === "airborne"
        ? "airborne"
        : this.locomotion.phase
      : "idle";

    if (!signal) {
      if (prevPhase !== "idle" || Math.abs(prevSample.ch.sq) > 0.005 || prevSample.ch.airborne > 0.01) {
        this.locomotionBlend = { from: prevSample.ch, at: time, dur: 0.2, gazeDur: 0.26 };
      }
      this.locomotion = null;
      return;
    }
    const vx = signal.vx ?? 0;
    const vy = signal.vy ?? 0;
    const intensity = signal.intensity ?? 0.65;
    const facing = signal.facing ?? (Math.abs(vx) > 0.08 ? Math.sign(vx) : this.locomotion?.facing ?? 0);
    if (![vx, vy, intensity, facing].every(Number.isFinite)) {
      throw new Error("Locomotion signal fields must be finite numbers");
    }
    const grounded = signal.grounded ?? (signal.phase !== "airborne");
    const phase: LocomotionPhase =
      signal.phase ??
      (!grounded ? "airborne" : "idle");
    if (!VALID_LOCOMOTION_PHASES.has(phase)) {
      throw new Error(`Invalid locomotion phase: ${String(phase)}`);
    }
    const prev = this.locomotion;
    const wasAirborne = Boolean(
      prev && (!prev.grounded || prev.phase === "airborne") && time - prev.at < 1.2,
    );
    const justLanded =
      phase === "land" || (wasAirborne && grounded && phase !== "airborne");
    if (justLanded) {
      const impact = clamp(
        phase === "land"
          ? intensity
          : Math.max(0.35, Math.abs(prev?.vy ?? vy) * 0.42),
        0.2,
        1,
      );
      this.landing = {
        at: time,
        intensity: impact,
        carryRoll: clamp(prevSample.ch.roll * 0.72, -12, 12),
        carryLookX: clamp(prevSample.ch.lookX || facing * 0.6, -1, 1),
      };
      this.impulse(
        {
          y: 0.22 * impact,
          squash: 0.28 * impact,
        },
        time,
      );
    }

    const nextEffectivePhase: LocomotionPhase = justLanded
      ? "land"
      : !grounded || phase === "airborne"
        ? "airborne"
        : phase;
    if (nextEffectivePhase !== prevPhase) {
      const dur =
        nextEffectivePhase === "crouch"
          ? 0.13
          : nextEffectivePhase === "airborne"
            ? 0.095
            : nextEffectivePhase === "land"
              ? 0.085
              : 0.18;
      const gazeDur =
        nextEffectivePhase === "crouch"
          ? 0.19
          : nextEffectivePhase === "airborne"
            ? 0.16
            : 0.24;
      this.locomotionBlend = { from: prevSample.ch, at: time, dur, gazeDur };
    }

    const dt = prev && time >= prev.at ? time - prev.at : 1;
    const prevDecay = justLanded && Math.abs(vx) < 0.05 ? 0 : Math.exp(-dt * 14);
    const clampedVx = clamp(vx, -4, 4);
    const clampedVy = clamp(vy, -4, 4);
    this.locomotion = {
      vx: prev ? clamp(prev.vx * prevDecay + clampedVx * (1 - prevDecay * 0.45), -4, 4) : clampedVx,
      vy: prev ? clamp(prev.vy * prevDecay + clampedVy * (1 - prevDecay * 0.45), -4, 4) : clampedVy,
      grounded,
      phase: phase === "land" ? "idle" : phase,
      intensity: clamp(intensity, 0, 1),
      facing: clamp(facing, -1, 1),
      at: time,
    };
  }

  /** Trigger a self-contained 3-beat directional hop (crouch -> parabolic arc -> bottom-squash landing). */
  hop(signal: HopSignal = {}, time: number) {
    if (!Number.isFinite(time) || time < 0) {
      throw new Error("Time must be finite and non-negative");
    }
    const dx = signal.dx ?? 0;
    const height = signal.height ?? 0.85;
    const duration = signal.duration ?? 0.62;
    const spin = signal.spin ?? 0;
    if (![dx, height, duration, spin].every(Number.isFinite)) {
      throw new Error("Hop parameters must be finite numbers");
    }
    this.activeHop = {
      at: time,
      dx: clamp(dx, -1, 1),
      height: clamp(height, 0.15, 1.5),
      duration: clamp(duration, 0.22, 1.4),
      spin: clamp(spin, -1, 1),
    };
  }

  reset() {
    this.impulses = [];
    this.motion = { vx: 0, vy: 0, angular: 0, at: -100 };
    this.locomotion = null;
    this.locomotionBlend = null;
    this.landing = null;
    this.activeHop = null;
    this.contacts = [];
  }

  snapshot() {
    return structuredClone({
      impulses: this.impulses,
      motion: this.motion,
      locomotion: this.locomotion,
      locomotionBlend: this.locomotionBlend,
      landing: this.landing,
      activeHop: this.activeHop,
      contacts: this.contacts,
    });
  }

  restore(data: ReturnType<BodyPhysicsTracker["snapshot"]>) {
    const clean = structuredClone(data);
    this.impulses = clean.impulses ?? [];
    this.motion = clean.motion ?? { vx: 0, vy: 0, angular: 0, at: -100 };
    this.locomotion = clean.locomotion ?? null;
    this.locomotionBlend = clean.locomotionBlend ?? null;
    this.landing = clean.landing ?? null;
    this.activeHop = clean.activeHop ?? null;
    this.contacts = clean.contacts ?? [];
  }

  sample(time: number, reducedMotion = false): BodyPhysicsState {
    if (reducedMotion) return NEUTRAL_BODY_PHYSICS;
    let ox = 0;
    let oy = 0;
    let roll = 0;
    let sq = 0;
    let locPhase: LocomotionPhase = "idle";
    let locLookX = 0;
    let locLookY = 0;
    let airborne = 0;
    let locStride = 0;
    let floorContactDepth = 0;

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
        // Inertial lag leans slightly opposite the direction of host travel (passive drag)
        ox += -vx * 0.048;
        oy += -vy * 0.042;
        roll += -vx * 5.8 + ang * 6.5;
        sq += -vy * 0.045 + Math.abs(vx) * 0.018;
      }
    }

    // Active host-driven locomotion embodiment (smooth C1-blended crouch, airborne stretch & 2-beat mochi landing)
    if (this.locomotion || this.landing || this.locomotionBlend) {
      const sampledLoc = this.sampleLocomotionChannels(time);
      const c = sampledLoc.ch;
      ox += c.ox;
      oy += c.oy;
      roll += c.roll;
      sq += c.sq;
      floorContactDepth = Math.max(floorContactDepth, c.floorContact);
      airborne = Math.max(airborne, c.airborne);
      locStride = c.stride;
      locLookX = c.lookX;
      locLookY = c.lookY;
      locPhase = sampledLoc.phase;
    }

    // Self-contained 3-beat directional hop (C1 crouch -> parabolic arc -> 2-beat elastic mochi land)
    if (this.activeHop && time >= this.activeHop.at) {
      const h = this.activeHop;
      const u = (time - h.at) / h.duration;
      if (u >= 0 && u < 1) {
        if (u < 0.22) {
          const t = u / 0.22;
          // Raised cosine bell: zero derivative at entry (t=0) and smooth unwind into launch (t=1)
          const p = 0.5 - 0.5 * Math.cos(Math.PI * 2 * t);
          locPhase = "crouch";
          oy += 0.072 * h.height * p;
          sq += 0.14 * h.height * p;
          roll += -h.dx * 2.5 * p;
          floorContactDepth = Math.max(floorContactDepth, 0.4 * h.height * p);
          locLookX = h.dx * 0.78 * Math.sin(Math.PI * 0.5 * t);
          locLookY = -0.32 * p;
        } else if (u < 0.72) {
          const t = (u - 0.22) / 0.5;
          const arc = 4 * t * (1 - t);
          const env = Math.sin(Math.PI * t);
          const pawEnv = Math.pow(env, 0.78);
          const vyNorm = (2 * t - 1) * 2.1 * h.height;
          locPhase = "airborne";
          airborne = Math.max(airborne, pawEnv);
          locStride = clamp(h.dx * env, -1, 1);
          oy -= 0.235 * h.height * arc;
          ox += h.dx * 0.205 * Math.sin(Math.PI * Math.pow(t, 0.84));
          // Vertical stretch strongest at launch & landing approach, softly rounded at apex
          const stretch = (0.042 + Math.abs(2 * t - 1) * 0.138) * Math.min(1.25, h.height);
          sq -= stretch * env;
          roll += (h.dx * 14.2 + h.spin * 18) * env;
          locLookX = clamp(h.dx * 0.85 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.15)), -1, 1);
          locLookY = clamp(vyNorm * 0.35, -0.68, 0.68);
        } else {
          const t = (u - 0.72) / 0.28;
          // 2-beat elastic landing: deep mochi floor compression -> subtle rebound overshoot -> settle
          const wave = Math.sin(t * Math.PI * 2.1) * Math.exp(-t * 2.3) * (1 - t * 0.85);
          const cushion = t < 0.55 ? Math.pow(Math.sin((t / 0.55) * Math.PI), 1.2) : 0;
          locPhase = "land";
          oy += (0.056 * wave + 0.02 * cushion) * h.height;
          sq += (0.195 * wave + 0.045 * cushion) * h.height;
          roll += h.dx * 5.2 * Math.exp(-t * 4.5) * Math.cos(t * Math.PI * 1.4) * (1 - t);
          floorContactDepth = Math.max(
            floorContactDepth,
            clamp(0.52 * h.height * cushion, 0, 0.74),
          );
          locLookX = h.dx * 0.38 * (1 - t);
          locLookY = 0.2 * cushion;
        }
      }
    }

    const activeContacts = this.contactsAt(time);
    if (floorContactDepth > 0.004) {
      const existingFloorIdx = activeContacts.findIndex((c) => c.ny > 0.85 && Math.abs(c.nx) < 0.35);
      if (existingFloorIdx >= 0) {
        activeContacts[existingFloorIdx] = {
          nx: activeContacts[existingFloorIdx]!.nx,
          ny: activeContacts[existingFloorIdx]!.ny,
          depth: Math.max(activeContacts[existingFloorIdx]!.depth, floorContactDepth),
        };
      } else if (activeContacts.length < MAX_CONTACTS) {
        activeContacts.push({ nx: 0, ny: 1, depth: floorContactDepth });
      }
      activeContacts.sort((a, b) => b.depth - a.depth);
    }

    const primary = activeContacts[0] ?? { nx: 0, ny: 0, depth: 0 };
    const active =
      Math.abs(ox) > 0.0015 ||
      Math.abs(oy) > 0.0015 ||
      Math.abs(roll) > 0.08 ||
      Math.abs(sq) > 0.0015 ||
      activeContacts.length > 0 ||
      locPhase !== "idle" ||
      airborne > 0.01 ||
      Math.abs(locStride) > 0.01;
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
      locomotionPhase: locPhase,
      locomotionLookX: clamp(locLookX, -1, 1),
      locomotionLookY: clamp(locLookY, -1, 1),
      airborne: clamp(airborne, 0, 1),
      locomotionStride: clamp(locStride, -1, 1),
    };
  }
}
