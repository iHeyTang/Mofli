import type { BodyContactSignal } from "./physics.js";

/** Per-pet autonomous idle gaze state (mutated smoothly across frames by stepIdleGlance / stepPetGroup). */
export interface PetCrowdGazeState {
  /** Current smoothed normalized look X in [-1, 1]. */
  x: number;
  /** Current smoothed normalized look Y in [-1, 1]. */
  y: number;
  /** Target normalized look X in [-1, 1]. */
  targetX: number;
  /** Target normalized look Y in [-1, 1]. */
  targetY: number;
  /** Current smoothed gaze attention in [0, 1]. */
  attention: number;
  /** Seconds remaining before picking a new idle glance target. */
  hold: number;
  /** Deterministic PRNG state seeded from pet id. */
  seed: number;
  /** Remaining mutual eye-contact lock duration in seconds. */
  lockTimer: number;
  /** Peer ID locked in mutual eye contact while lockTimer > 0. */
  lockPeerId: string | null;
  /** Accumulated dwell seconds of aligned mutual gaze per peer ID. */
  peerDwell: Record<string, number>;
  /** Cooldown seconds remaining before sparking again with each peer ID. */
  peerCooldown: Record<string, number>;
}

/** Mutable stage body representing one pet in an N-pet soft-body crowd. */
export interface PetCrowdBody {
  id: string;
  /** Top-left X in stage coordinates (px). */
  x: number;
  /** Top-left Y in stage coordinates (px). */
  y: number;
  /** Horizontal velocity in px/s. */
  vx: number;
  /** Vertical velocity in px/s. */
  vy: number;
  /** Square visual viewport side length in px. */
  size: number;
  /** Whether the user is actively dragging this pet. */
  dragged?: boolean;
  /** Optional wall contact pressure when user drags this pet past a stage edge. */
  wallContact?: BodyContactSignal | null;
  /** Optional persistent autonomous idle gaze state (auto-initialized on first stepPetGroup call). */
  gaze?: PetCrowdGazeState;
}

export interface PetCrowdBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface PetCrowdCollisionEvent {
  aId: string;
  bId: string;
  /** Unit normal pointing from A toward B. */
  nx: number;
  ny: number;
  /** Normalized impact jolt in [0.45, 2.2]. */
  jolt: number;
}

export interface PetCrowdWallBounceEvent {
  id: string;
  /** Inward bounce impulse X. */
  hitX: number;
  /** Inward bounce impulse Y. */
  hitY: number;
}

export interface PetCrowdEyeContactEvent {
  aId: string;
  bId: string;
  /** Midpoint X between the two pets in stage coordinates. */
  x: number;
  /** Midpoint Y between the two pets in stage coordinates. */
  y: number;
}

export interface PetCrowdGazeTarget {
  /** Target point X in stage-local coordinates (add stageRect.left for viewport clientX). */
  x: number;
  /** Target point Y in stage-local coordinates (add stageRect.top for viewport clientY). */
  y: number;
  /** Smoothed normalized look X in [-1, 1]. */
  lookX: number;
  /** Smoothed normalized look Y in [-1, 1]. */
  lookY: number;
  /** Recommended gaze attention in [0, 1]. */
  attention: number;
  /** Recommended gaze sensitivity radius in px. */
  radius: number;
  /** Optional partner pet ID when locked in eye contact or focusing on a buddy. */
  targetId: string | null;
}

export interface PetCrowdStepResult {
  moved: boolean;
  /** Simultaneous directional soft-body contacts per pet ID (supports multi-sided sandwich squish!). */
  contactsById: Record<string, BodyContactSignal[]>;
  /** Free-moving pet wall bounces during this step. */
  wallBounces: PetCrowdWallBounceEvent[];
  /** Elastic pet-to-pet impact collisions during this step. */
  collisions: PetCrowdCollisionEvent[];
  /** Newly established mutual eye-contact events when two pets' free glances happen to meet! */
  eyeContacts: PetCrowdEyeContactEvent[];
  /** Live gaze output in stage coordinates and normalized [-1, 1] space for every pet (1..N). */
  gazeById: Record<string, PetCrowdGazeTarget>;
}

export interface IdleGlancePeer {
  id: string;
  /** Unit vector X pointing from this pet toward the peer. */
  nx: number;
  /** Unit vector Y pointing from this pet toward the peer. */
  ny: number;
  /** Distance divided by pet size (smaller = closer). */
  distRatio: number;
}

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h === 0 ? 0x9e3779b9 : h;
}

function nextRand(state: PetCrowdGazeState): number {
  let x = state.seed >>> 0;
  if (x === 0) x = 0x9e3779b9;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.seed = x >>> 0;
  return state.seed / 4294967296;
}

/**
 * Create a deterministic autonomous idle-glance state for one pet.
 * Each pet ID produces an independent rhythm so multiple pets never glance in lockstep.
 */
export function createIdleGlanceState(seedId: string): PetCrowdGazeState {
  const state: PetCrowdGazeState = {
    x: 0,
    y: 0,
    targetX: 0,
    targetY: 0,
    attention: 0.72,
    hold: 0.4,
    seed: hashSeed(seedId),
    lockTimer: 0,
    lockPeerId: null,
    peerDwell: {},
    peerCooldown: {},
  };
  const angle = nextRand(state) * Math.PI * 2;
  const mag = 0.35 + nextRand(state) * 0.4;
  state.targetX = clamp(Math.cos(angle) * mag, -0.92, 0.92);
  state.targetY = clamp(Math.sin(angle) * mag * 0.65, -0.82, 0.82);
  state.x = state.targetX * 0.5;
  state.y = state.targetY * 0.5;
  state.hold = 0.55 + nextRand(state) * 1.35;
  return state;
}

/**
 * Advance one pet's natural idle glancing ("looking around here and there") by `dt` seconds.
 * Smoothly picks varied room directions, occasional casual peeks toward peers, and relaxed pauses.
 */
export function stepIdleGlance(
  state: PetCrowdGazeState,
  dt: number,
  peers: readonly IdleGlancePeer[] = [],
): { x: number; y: number; attention: number } {
  const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);

  if (state.lockTimer > 0) {
    state.lockTimer = Math.max(0, state.lockTimer - safeDt);
    const locked = state.lockPeerId
      ? peers.find((p) => p.id === state.lockPeerId)
      : undefined;
    if (locked && state.lockTimer > 0) {
      state.targetX = clamp(locked.nx * 0.92, -0.96, 0.96);
      state.targetY = clamp(locked.ny * 0.84, -0.88, 0.88);
    } else {
      state.lockTimer = 0;
      state.lockPeerId = null;
      state.hold = 0;
    }
  } else {
    state.lockPeerId = null;
    state.hold -= safeDt;
    if (state.hold <= 0) {
      const prevX = state.targetX;
      const prevY = state.targetY;
      const roll = nextRand(state);
      const reachablePeers = peers.filter((p) => p.distRatio <= 4.6);

      if (reachablePeers.length > 0 && roll < 0.36) {
        // Casual peek toward one of the other pets in the room
        const weights = reachablePeers.map((p) => 1 / (0.65 + p.distRatio));
        const totalW = weights.reduce((s, w) => s + w, 0);
        let pick = nextRand(state) * totalW;
        let chosen = reachablePeers[0]!;
        for (let i = 0; i < reachablePeers.length; i++) {
          pick -= weights[i]!;
          if (pick <= 0) {
            chosen = reachablePeers[i]!;
            break;
          }
        }
        const mag = 0.78 + nextRand(state) * 0.18;
        const jx = (nextRand(state) - 0.5) * 0.14;
        const jy = (nextRand(state) - 0.5) * 0.14;
        state.targetX = clamp(chosen.nx * mag + jx, -0.95, 0.95);
        state.targetY = clamp(chosen.ny * mag * 0.9 + jy, -0.88, 0.88);
        state.hold = 1.45 + nextRand(state) * 1.95;
      } else if (roll < 0.86) {
        // Curious free glance around the room (left, right, up-left, down-right, etc.)
        let tx = prevX;
        let ty = prevY;
        for (let tries = 0; tries < 4; tries++) {
          const angle = nextRand(state) * Math.PI * 2;
          const mag = 0.54 + nextRand(state) * 0.4;
          tx = clamp(Math.cos(angle) * mag, -0.94, 0.94);
          ty = clamp(Math.sin(angle) * mag * 0.72, -0.82, 0.82);
          if (Math.hypot(tx - prevX, ty - prevY) >= 0.42) break;
        }
        state.targetX = tx;
        state.targetY = ty;
        state.hold = 1.35 + nextRand(state) * 2.15;
      } else {
        // Brief relaxed front-center rest
        state.targetX = (nextRand(state) - 0.5) * 0.2;
        state.targetY = (nextRand(state) - 0.5) * 0.16;
        state.hold = 1.05 + nextRand(state) * 1.15;
      }
    }
  }

  const k = 1 - Math.exp(-6.4 * safeDt);
  state.x += (state.targetX - state.x) * k;
  state.y += (state.targetY - state.y) * k;
  const mag = Math.hypot(state.x, state.y);
  const targetAtt = state.lockTimer > 0 ? 1 : mag > 0.16 ? 0.92 : 0.48;
  state.attention += (targetAtt - state.attention) * (1 - Math.exp(-5.0 * safeDt));

  return { x: state.x, y: state.y, attention: state.attention };
}

/**
 * Compute balanced non-overlapping starting positions for N pets inside a stage rectangle.
 * Automatically arranges 1 pet centered, 2–3 in a clean row, and 4–8+ in two staggered rows.
 */
export function layoutPetGroup(
  count: number,
  stage: { width: number; height: number; padX?: number; padTop?: number; padBottom?: number },
  size: number,
): { x: number; y: number }[] {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return [];
  const padX = stage.padX ?? 14;
  const padTop = stage.padTop ?? 48;
  const padBottom = stage.padBottom ?? 20;
  const availW = Math.max(size, stage.width - padX * 2);
  const availH = Math.max(size, stage.height - padTop - padBottom);
  const maxX = Math.max(padX, stage.width - size - padX);
  const maxY = Math.max(padTop, stage.height - size - padBottom);

  const rows = n <= 3 && availW >= size * (n * 0.82) ? 1 : 2;
  const topCount = rows === 1 ? n : Math.ceil(n / 2);
  const botCount = n - topCount;
  const out: { x: number; y: number }[] = [];

  const placeRow = (rowCount: number, rowY: number) => {
    if (rowCount <= 0) return;
    if (rowCount === 1) {
      out.push({
        x: clamp(padX + (availW - size) * 0.5, padX, maxX),
        y: clamp(rowY, padTop, maxY),
      });
      return;
    }
    const maxGap = size * 0.52;
    const minGap = -size * 0.14;
    const idealTotal = rowCount * size + (rowCount - 1) * maxGap;
    const span = Math.min(availW, idealTotal);
    const step = (span - size) / (rowCount - 1);
    const effectiveStep = Math.max(size + minGap, step);
    const totalW = size + effectiveStep * (rowCount - 1);
    const startX = padX + (availW - totalW) * 0.5;
    for (let i = 0; i < rowCount; i++) {
      out.push({
        x: clamp(startX + i * effectiveStep, padX, maxX),
        y: clamp(rowY, padTop, maxY),
      });
    }
  };

  if (rows === 1) {
    placeRow(topCount, padTop + (availH - size) * 0.5);
  } else {
    const vGap = Math.min(size * 0.22, Math.max(-size * 0.18, (availH - size * 2) * 0.45));
    const totalH = size * 2 + vGap;
    const startY = padTop + (availH - totalH) * 0.5;
    placeRow(topCount, startY);
    placeRow(botCount, startY + size + vGap);
  }
  return out;
}

/**
 * Pure, DOM-independent N-pet soft-body physics, autonomous idle glancing, and mutual eye-contact solver.
 * Handles momentum integration, elastic wall bounces, pairwise soft-body squishing,
 * multi-pet sandwich deformation (multiple simultaneous contacts per pet),
 * chain pushing / billiard collisions, natural free idle glancing for every pet,
 * and pairwise mutual eye-contact detection (emitting `eyeContacts` when two pets' gazes happen to meet).
 */
export function stepPetGroup(
  bodies: readonly PetCrowdBody[],
  bounds: PetCrowdBounds,
  dt: number,
  options: {
    /** Optional pet ID temporarily commanding attention (e.g., while being dragged or tapped). */
    focusId?: string | null;
    /** Gaze mode: autonomous free glancing (default) or temporary centroid huddle (e.g., group greet). */
    gazeMode?: "autonomous" | "centroid";
    /** Enable pairwise mutual eye-contact detection (default true). */
    eyeContactEnabled?: boolean;
    /** Elastic restitution coefficient in [0, 1] (default 0.72). */
    restitution?: number;
    /** Exponential velocity drag rate in 1/s (default 5.2). */
    damping?: number;
  } = {},
): PetCrowdStepResult {
  const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
  const restitution = clamp(options.restitution ?? 0.72, 0, 1);
  const damping = Math.max(0.5, options.damping ?? 5.2);
  const gazeMode = options.gazeMode ?? "autonomous";
  const eyeContactEnabled = options.eyeContactEnabled !== false;

  let moved = false;
  const contactsById: Record<string, BodyContactSignal[]> = {};
  const wallBounces: PetCrowdWallBounceEvent[] = [];
  const collisions: PetCrowdCollisionEvent[] = [];
  const eyeContacts: PetCrowdEyeContactEvent[] = [];
  const gazeById: Record<string, PetCrowdGazeTarget> = {};

  for (const b of bodies) {
    if (!b.gaze) b.gaze = createIdleGlanceState(b.id);
    contactsById[b.id] = b.wallContact && b.wallContact.depth > 0.005 ? [b.wallContact] : [];
  }

  // 1. Free momentum integration & elastic wall bounce
  for (const b of bodies) {
    if (b.dragged) continue;
    const maxX = Math.max(bounds.minX, bounds.maxX - b.size);
    const maxY = Math.max(bounds.minY, bounds.maxY - b.size);
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 6) {
      b.x += b.vx * safeDt;
      b.y += b.vy * safeDt;
      const decay = Math.exp(-damping * safeDt);
      b.vx *= decay;
      b.vy *= decay;

      let hitX = 0;
      let hitY = 0;
      if (b.x < bounds.minX) {
        b.x = bounds.minX;
        hitX = Math.min(2.2, Math.abs(b.vx) / 260);
        b.vx = Math.abs(b.vx) * 0.56;
      } else if (b.x > maxX) {
        b.x = maxX;
        hitX = -Math.min(2.2, Math.abs(b.vx) / 260);
        b.vx = -Math.abs(b.vx) * 0.56;
      }
      if (b.y < bounds.minY) {
        b.y = bounds.minY;
        hitY = Math.min(2.2, Math.abs(b.vy) / 260);
        b.vy = Math.abs(b.vy) * 0.56;
      } else if (b.y > maxY) {
        b.y = maxY;
        hitY = -Math.min(2.2, Math.abs(b.vy) / 260);
        b.vy = -Math.abs(b.vy) * 0.56;
      }
      if (hitX !== 0 || hitY !== 0) {
        wallBounces.push({ id: b.id, hitX, hitY });
      }
      moved = true;
    } else if (speed > 0) {
      b.vx = 0;
      b.vy = 0;
    }
  }

  // 2. Pairwise O(N^2) soft-body contact accumulation, pushing, billiard bounce & separation
  const n = bodies.length;
  for (let i = 0; i < n; i++) {
    const a = bodies[i]!;
    for (let j = i + 1; j < n; j++) {
      const b = bodies[j]!;
      const cAx = a.x + a.size * 0.5;
      const cAy = a.y + a.size * 0.5;
      const cBx = b.x + b.size * 0.5;
      const cBy = b.y + b.size * 0.5;
      const dx = cBx - cAx;
      const dy = cBy - cAy;
      const dist = Math.hypot(dx, dy);
      const nx = dist > 1 ? dx / dist : 1;
      const ny = dist > 1 ? dy / dist : 0;

      const avgSize = (a.size + b.size) * 0.5;
      const bodyR = Math.hypot(nx * avgSize * 0.295, ny * avgSize * 0.265);
      const touchDist = bodyR * 2.04;
      const overlap = touchDist - dist;
      if (overlap <= 0) continue;

      const depth = clamp(overlap / (bodyR * 0.68), 0, 1);
      contactsById[a.id]!.push({ nx, ny, depth });
      contactsById[b.id]!.push({ nx: -nx, ny: -ny, depth });

      const maxAx = Math.max(bounds.minX, bounds.maxX - a.size);
      const maxAy = Math.max(bounds.minY, bounds.maxY - a.size);
      const maxBx = Math.max(bounds.minX, bounds.maxX - b.size);
      const maxBy = Math.max(bounds.minY, bounds.maxY - b.size);

      if (a.dragged && !b.dragged) {
        const push = Math.max(0, overlap - bodyR * 0.28);
        if (push > 0) {
          b.vx += nx * push * 9 * safeDt;
          b.vy += ny * push * 9 * safeDt;
        }
        if (overlap > bodyR * 0.56) {
          const nudge = (overlap - bodyR * 0.56) * 0.72;
          b.x = clamp(b.x + nx * nudge, bounds.minX, maxBx);
          b.y = clamp(b.y + ny * nudge, bounds.minY, maxBy);
          moved = true;
        }
      } else if (b.dragged && !a.dragged) {
        const push = Math.max(0, overlap - bodyR * 0.28);
        if (push > 0) {
          a.vx -= nx * push * 9 * safeDt;
          a.vy -= ny * push * 9 * safeDt;
        }
        if (overlap > bodyR * 0.56) {
          const nudge = (overlap - bodyR * 0.56) * 0.72;
          a.x = clamp(a.x - nx * nudge, bounds.minX, maxAx);
          a.y = clamp(a.y - ny * nudge, bounds.minY, maxAy);
          moved = true;
        }
      } else if (!a.dragged && !b.dragged) {
        // Elastic 2D billiard momentum transfer
        const relVn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (relVn < -38) {
          const impulseMag = -(1 + restitution) * relVn * 0.5;
          a.vx -= nx * impulseMag;
          a.vy -= ny * impulseMag;
          b.vx += nx * impulseMag;
          b.vy += ny * impulseMag;
          const jolt = clamp(Math.abs(relVn) / 250, 0.45, 2.1);
          collisions.push({ aId: a.id, bId: b.id, nx, ny, jolt });
        }
        const sep = overlap * Math.min(1, 12 * safeDt) * 0.5;
        a.x = clamp(a.x - nx * sep, bounds.minX, maxAx);
        a.y = clamp(a.y - ny * sep, bounds.minY, maxAy);
        b.x = clamp(b.x + nx * sep, bounds.minX, maxBx);
        b.y = clamp(b.y + ny * sep, bounds.minY, maxBy);
        moved = true;
      }
    }
  }

  // 3. Multi-pet wall contact feedback when a pushed non-dragged pet is pinned against an edge!
  for (const b of bodies) {
    if (b.dragged) continue;
    const list = contactsById[b.id]!;
    if (list.length === 0) continue;
    const maxX = Math.max(bounds.minX, bounds.maxX - b.size);
    const maxY = Math.max(bounds.minY, bounds.maxY - b.size);
    const topD = list[0]!.depth;
    if (b.x <= bounds.minX + 1.5 && list.some((c) => c.nx > 0.35)) {
      list.push({ nx: -1, ny: 0, depth: clamp(topD * 0.85, 0, 1) });
    } else if (b.x >= maxX - 1.5 && list.some((c) => c.nx < -0.35)) {
      list.push({ nx: 1, ny: 0, depth: clamp(topD * 0.85, 0, 1) });
    }
    if (b.y <= bounds.minY + 1.5 && list.some((c) => c.ny > 0.35)) {
      list.push({ nx: 0, ny: -1, depth: clamp(topD * 0.85, 0, 1) });
    } else if (b.y >= maxY - 1.5 && list.some((c) => c.ny < -0.35)) {
      list.push({ nx: 0, ny: 1, depth: clamp(topD * 0.85, 0, 1) });
    }
  }

  // 4. Autonomous idle glancing for every pet (1..N) + optional temporary centroid huddle or focus glance
  if (n >= 1) {
    const focusBody = options.focusId
      ? bodies.find((b) => b.id === options.focusId)
      : undefined;
    let sumX = 0;
    let sumY = 0;
    for (const b of bodies) {
      sumX += b.x + b.size * 0.5;
      sumY += b.y + b.size * 0.5;
    }
    const centroidX = sumX / n;
    const centroidY = sumY / n;

    for (const a of bodies) {
      const g = a.gaze!;
      const cAx = a.x + a.size * 0.5;
      const cAy = a.y + a.size * 0.5;
      const rad = Math.max(84, a.size * 0.52);

      // Build peer direction list for this pet
      const peers: IdleGlancePeer[] = [];
      let nearestPeer: IdleGlancePeer | undefined;
      for (const other of bodies) {
        if (other.id === a.id) continue;
        const dx = other.x + other.size * 0.5 - cAx;
        const dy = other.y + other.size * 0.5 - cAy;
        const dist = Math.hypot(dx, dy);
        if (dist < 1) continue;
        const peer: IdleGlancePeer = {
          id: other.id,
          nx: dx / dist,
          ny: dy / dist,
          distRatio: dist / Math.max(40, a.size),
        };
        peers.push(peer);
        if (!nearestPeer || peer.distRatio < nearestPeer.distRatio) {
          nearestPeer = peer;
        }
      }

      if (gazeMode === "centroid" && n >= 2) {
        // Temporary group huddle gaze (e.g., all-pet greet leaning inward symmetrically)
        const dx = centroidX - cAx;
        const dy = centroidY - cAy;
        const dist = Math.hypot(dx, dy);
        const dirX = dist > 8 ? dx / dist : nearestPeer?.nx ?? 0;
        const dirY = dist > 8 ? dy / dist : nearestPeer?.ny ?? 0;
        g.targetX = clamp(dirX * 0.94, -1, 1);
        g.targetY = clamp(dirY * 0.85, -1, 1);
        const k = 1 - Math.exp(-9.5 * safeDt);
        g.x += (g.targetX - g.x) * k;
        g.y += (g.targetY - g.y) * k;
        g.attention += (1 - g.attention) * k;
        g.lockTimer = 0;
        g.lockPeerId = null;
        gazeById[a.id] = {
          x: dist > 8 ? centroidX : cAx + dirX * rad,
          y: dist > 8 ? centroidY : cAy + dirY * rad,
          lookX: g.x,
          lookY: g.y,
          attention: g.attention,
          radius: rad,
          targetId: nearestPeer?.id ?? null,
        };
      } else if (focusBody && focusBody.id !== a.id) {
        // Briefly glance curiously at a pet actively being interacted with / dragged
        const fx = focusBody.x + focusBody.size * 0.5 - cAx;
        const fy = focusBody.y + focusBody.size * 0.5 - cAy;
        const fdist = Math.hypot(fx, fy);
        if (fdist > 4) {
          g.targetX = clamp((fx / fdist) * 0.9, -0.96, 0.96);
          g.targetY = clamp((fy / fdist) * 0.84, -0.88, 0.88);
        }
        const k = 1 - Math.exp(-7.5 * safeDt);
        g.x += (g.targetX - g.x) * k;
        g.y += (g.targetY - g.y) * k;
        g.attention += (0.96 - g.attention) * k;
        gazeById[a.id] = {
          x: cAx + g.x * rad,
          y: cAy + g.y * rad,
          lookX: g.x,
          lookY: g.y,
          attention: g.attention,
          radius: rad,
          targetId: focusBody.id,
        };
      } else {
        // Natural autonomous idle glancing ("looking around freely")
        stepIdleGlance(g, safeDt, peers);
        gazeById[a.id] = {
          x: cAx + g.x * rad,
          y: cAy + g.y * rad,
          lookX: g.x,
          lookY: g.y,
          attention: g.attention,
          radius: rad,
          targetId: g.lockPeerId,
        };
      }
    }

    // 5. Pairwise mutual eye-contact detection: when two pets happen to look straight at each other!
    if (n >= 2 && gazeMode !== "centroid" && eyeContactEnabled) {
      // Decay cooldowns on all bodies
      for (const b of bodies) {
        const cds = b.gaze!.peerCooldown;
        for (const k of Object.keys(cds)) {
          const next = (cds[k] ?? 0) - safeDt;
          if (next <= 0) delete cds[k];
          else cds[k] = next;
        }
      }

      for (let i = 0; i < n; i++) {
        const a = bodies[i]!;
        const gA = a.gaze!;
        const cAx = a.x + a.size * 0.5;
        const cAy = a.y + a.size * 0.5;
        const magA = Math.hypot(gA.x, gA.y);

        for (let j = i + 1; j < n; j++) {
          const b = bodies[j]!;
          const gB = b.gaze!;
          const cBx = b.x + b.size * 0.5;
          const cBy = b.y + b.size * 0.5;
          const dx = cBx - cAx;
          const dy = cBy - cAy;
          const dist = Math.hypot(dx, dy);
          const magB = Math.hypot(gB.x, gB.y);

          // Store pair timers deterministically on the lexicographically smaller ID
          const owner = a.id < b.id ? gA : gB;
          const peerKey = a.id < b.id ? b.id : a.id;
          const cooldown = owner.peerCooldown[peerKey] ?? 0;

          const inRange = dist >= 10 && dist <= Math.max(a.size, b.size) * 5.0;
          const alignA =
            inRange && magA >= 0.28 ? (gA.x * (dx / dist) + gA.y * (dy / dist)) / magA : -1;
          const alignB =
            inRange && magB >= 0.28 ? (gB.x * (-dx / dist) + gB.y * (-dy / dist)) / magB : -1;
          const mutual = alignA >= 0.84 && alignB >= 0.84;

          const prevDwell = owner.peerDwell[peerKey] ?? 0;
          if (mutual && cooldown <= 0) {
            const nextDwell = prevDwell + safeDt;
            if (nextDwell >= 0.16) {
              eyeContacts.push({
                aId: a.id,
                bId: b.id,
                x: (cAx + cBx) * 0.5,
                y: (cAy + cBy) * 0.5,
              });
              owner.peerDwell[peerKey] = 0;
              owner.peerCooldown[peerKey] = 4.6;
              // Hold the sweet eye-contact beat briefly (~0.95s) before glancing away organically
              gA.lockPeerId = b.id;
              gA.lockTimer = 0.95;
              gA.hold = 0.05;
              gB.lockPeerId = a.id;
              gB.lockTimer = 0.95;
              gB.hold = 0.05;
            } else {
              owner.peerDwell[peerKey] = nextDwell;
            }
          } else if (prevDwell > 0) {
            const decayed = prevDwell - safeDt * 2;
            if (decayed <= 0) delete owner.peerDwell[peerKey];
            else owner.peerDwell[peerKey] = decayed;
          }
        }
      }
    }
  }

  return { moved, contactsById, wallBounces, collisions, eyeContacts, gazeById };
}
