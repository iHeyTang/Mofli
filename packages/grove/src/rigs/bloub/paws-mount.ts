import {
  clamp,
  type Affine2D,
  type AudioSignal,
  type BodyPhysicsState,
  type HandPoseGuide,
  type HandZoneTarget,
  type InputActivityState,
  type MountFrame,
  type MountFrames,
  type Point,
  type ResolvedPropReaction,
  type SemanticIntent,
  type Shape,
} from "@mofli/core";

export const HAND_VARIANTS = ["none", "paws"] as const;
export type HandVariant = (typeof HAND_VARIANTS)[number];

export interface PawsLayerOutput {
  behind: Shape[];
  front: Shape[];
  mounts?: MountFrames;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const NUM_RE = /-?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][+-]?\d+)?/g;

function measureBodyBounds(bodyPath: string): {
  cx: number;
  cy: number;
  halfW: number;
  halfH: number;
} {
  const cmds = bodyPath.match(/[A-Za-z][^A-Za-z]*/g);
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  if (cmds) {
    for (const raw of cmds) {
      const type = raw[0]!;
      const nums = raw.slice(1).match(NUM_RE)?.map(Number) ?? [];
      if (type === "M" || type === "L") {
        for (let i = 0; i + 1 < nums.length; i += 2) {
          const x = nums[i]!,
            y = nums[i + 1]!;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      } else if (type === "C") {
        for (let i = 0; i + 5 < nums.length; i += 6) {
          const x = nums[i + 4]!,
            y = nums[i + 5]!;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }
  if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) {
    return { cx: 0, cy: 0, halfW: 92, halfH: 84 };
  }
  return {
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    halfW: (maxX - minX) / 2,
    halfH: (maxY - minY) / 2,
  };
}

/** Body-local 3D spherical/ellipsoidal target in normalized body radii. */
interface PawLocal3D {
  /** Outward distance from vertical midline (>0 = outward on that hand's side). */
  sideOut: number;
  /** Vertical offset (+down toward lower rim, -up toward cheeks/crown). */
  down: number;
  /** Forward offset (+in front of belly toward viewer, -behind flank). */
  forward: number;
  /** In-plane local tilt in radians (positive = tilts upward outward). */
  tilt: number;
  /** Subtle roundness ratio (1 = plump round 团团). */
  elongate: number;
}

function roundPawPath(rx: number, ry: number): string {
  const k = 0.55228475;
  const kx = rx * k;
  const ky = ry * k;
  return [
    `M ${r2(-rx)} 0`,
    `C ${r2(-rx)} ${r2(-ky)} ${r2(-kx)} ${r2(-ry)} 0 ${r2(-ry)}`,
    `C ${r2(kx)} ${r2(-ry)} ${r2(rx)} ${r2(-ky)} ${r2(rx)} 0`,
    `C ${r2(rx)} ${r2(ky)} ${r2(kx)} ${r2(ry)} 0 ${r2(ry)}`,
    `C ${r2(-kx)} ${r2(ry)} ${r2(-rx)} ${r2(ky)} ${r2(-rx)} 0 Z`,
  ].join(" ");
}

function solveStatePaws3D(
  stateId: string | undefined,
  t: number,
  reducedMotion: boolean,
): { left: PawLocal3D; right: PawLocal3D } {
  const mt = reducedMotion ? 0 : t;
  const breathL = reducedMotion ? 0 : Math.sin(mt * 2.4);
  const breathR = reducedMotion ? 0 : Math.sin(mt * 2.4 + 0.35);
  // Cozy rest: lower & closer inward, peeking softly past the lower-front belly contour
  const restL: PawLocal3D = {
    sideOut: 0.76,
    down: 0.78 + breathL * 0.03,
    forward: 0.56,
    tilt: -0.18 + breathL * 0.05,
    elongate: 1.0,
  };
  const restR: PawLocal3D = {
    sideOut: 0.76,
    down: 0.78 + breathR * 0.03,
    forward: 0.56,
    tilt: -0.18 + breathR * 0.05,
    elongate: 1.0,
  };

  switch (stateId) {
    case "key-tap":
    case "work-pump": {
      // Exact integer cycles over 1.6s (key-tap: 5 cycles) / 1.5s (work-pump: 4 cycles) for seamless looping
      const freq = stateId === "key-tap" ? (5 * Math.PI * 2) / 1.6 : (4 * Math.PI * 2) / 1.5;
      const phaseL = mt * freq;
      const phaseR = phaseL + Math.PI;
      // Sharp lifted-then-tap-down strike envelope (spends crisp impact beat at bottom)
      const liftL = Math.pow(Math.max(0, Math.sin(phaseL)), 0.75);
      const liftR = Math.pow(Math.max(0, Math.sin(phaseR)), 0.75);
      const hunt = Math.sin(phaseL * 0.4) * 0.06;
      return {
        left: {
          sideOut: 0.52 + hunt,
          down: 0.88 - liftL * 0.28,
          forward: 0.86 + (1 - liftL) * 0.1,
          tilt: 0.12 - liftL * 0.36,
          elongate: 1.04 + (1 - liftL) * 0.08,
        },
        right: {
          sideOut: 0.52 - hunt,
          down: 0.88 - liftR * 0.28,
          forward: 0.86 + (1 - liftR) * 0.1,
          tilt: 0.12 - liftR * 0.36,
          elongate: 1.04 + (1 - liftR) * 0.08,
        },
      };
    }
    case "victory-hop":
    case "boot-pulse": {
      const hop = Math.abs(Math.sin(mt * 7.2));
      const sway = Math.sin(mt * 7.2);
      return {
        left: {
          sideOut: 0.96 + hop * 0.08,
          down: 0.06 - hop * 0.24,
          forward: 0.52,
          tilt: 0.58 + sway * 0.14,
          elongate: 1.08,
        },
        right: {
          sideOut: 0.96 + hop * 0.08,
          down: 0.06 - hop * 0.24,
          forward: 0.52,
          tilt: 0.58 - sway * 0.14,
          elongate: 1.08,
        },
      };
    }
    case "happy-dance":
    case "joy-twirl":
    case "jelly-wobble": {
      const groove = Math.sin(mt * 6.2);
      return {
        left: {
          sideOut: 0.88 + Math.max(0, groove) * 0.12,
          down: 0.42 - groove * 0.34,
          forward: 0.58 + groove * 0.12,
          tilt: 0.24 + groove * 0.48,
          elongate: 1.06,
        },
        right: {
          sideOut: 0.88 + Math.max(0, -groove) * 0.12,
          down: 0.42 + groove * 0.34,
          forward: 0.58 - groove * 0.12,
          tilt: 0.24 - groove * 0.48,
          elongate: 1.06,
        },
      };
    }
    case "focus-pulse":
    case "question-peek": {
      const nod = Math.sin(mt * 2.4);
      return {
        left: restL,
        right: {
          sideOut: 0.58,
          down: 0.46 + nod * 0.04,
          forward: 0.78,
          tilt: -0.4 + nod * 0.08,
          elongate: 1.03,
        },
      };
    }
    case "idea-rise": {
      const pop = Math.sin(Math.min(1, mt * 1.4) * Math.PI);
      return {
        left: restL,
        right: {
          sideOut: 0.94,
          down: 0.08 - pop * 0.2,
          forward: 0.58,
          tilt: 0.65,
          elongate: 1.08,
        },
      };
    }
    case "cuddle-lean": {
      const sway = Math.sin(mt * 3.6);
      return {
        left: {
          sideOut: 0.56,
          down: 0.48 + sway * 0.05,
          forward: 0.76,
          tilt: -0.32,
          elongate: 1.02,
        },
        right: {
          sideOut: 0.56,
          down: 0.48 - sway * 0.05,
          forward: 0.76,
          tilt: -0.32,
          elongate: 1.02,
        },
      };
    }
    case "doze-nod": {
      const slow = Math.sin(mt * 1.4);
      return {
        left: {
          sideOut: 0.62,
          down: 0.78 + slow * 0.03,
          forward: 0.62,
          tilt: -0.28,
          elongate: 0.96,
        },
        right: {
          sideOut: 0.62,
          down: 0.78 + slow * 0.03,
          forward: 0.62,
          tilt: -0.28,
          elongate: 0.96,
        },
      };
    }
    case "startled-recoil":
    case "alert":
    case "wake-shake": {
      const shake = Math.sin(mt * 22) * 0.05;
      return {
        left: {
          sideOut: 0.98 + shake,
          down: 0.24,
          forward: 0.56,
          tilt: 0.55,
          elongate: 1.06,
        },
        right: {
          sideOut: 0.98 - shake,
          down: 0.24,
          forward: 0.56,
          tilt: 0.55,
          elongate: 1.06,
        },
      };
    }
    case "sorry-bow":
    case "shy-tuck": {
      return {
        left: { sideOut: 0.5, down: 0.74, forward: 0.74, tilt: -0.36, elongate: 0.96 },
        right: { sideOut: 0.5, down: 0.74, forward: 0.74, tilt: -0.36, elongate: 0.96 },
      };
    }
    case "long-stretch": {
      const stretch = 0.5 + 0.5 * Math.sin(mt * 2.2);
      return {
        left: {
          sideOut: 0.84 + stretch * 0.24,
          down: 0.44 - stretch * 0.26,
          forward: 0.46,
          tilt: 0.36 + stretch * 0.32,
          elongate: 1.1,
        },
        right: {
          sideOut: 0.84 + stretch * 0.24,
          down: 0.44 - stretch * 0.26,
          forward: 0.46,
          tilt: 0.36 + stretch * 0.32,
          elongate: 1.1,
        },
      };
    }
    case "talk-nod": {
      const beat = Math.sin(mt * 9.5);
      return {
        left: {
          sideOut: 0.76,
          down: 0.58 + beat * 0.1,
          forward: 0.66,
          tilt: 0.14 + beat * 0.22,
          elongate: 1.04,
        },
        right: {
          sideOut: 0.76,
          down: 0.58 - beat * 0.1,
          forward: 0.66,
          tilt: 0.14 - beat * 0.22,
          elongate: 1.04,
        },
      };
    }
    case "notify": {
      const wave = Math.sin(mt * 12);
      return {
        left: restL,
        right: {
          sideOut: 0.96 + wave * 0.05,
          down: 0.16 + wave * 0.06,
          forward: 0.58,
          tilt: 0.58 + wave * 0.28,
          elongate: 1.08,
        },
      };
    }
    default:
      return { left: restL, right: restR };
  }
}

export interface PawsMountInput {
  enabled: boolean;
  pawSize: number;
  material?: string;
  time: number;
  stateId?: string;
  bodyPath: string;
  bodyAlpha: number;
  ink: string;
  paper: string;
  mounts?: MountFrames;
  bodyWidth: number;
  bodyHeight: number;
  petting: number;
  sleepiness: number;
  audio: AudioSignal;
  speaking: boolean;
  intent?: SemanticIntent;
  drag: Point;
  reactionElapsed: number;
  reducedMotion: boolean;
  input?: Readonly<InputActivityState>;
  handGuide?: Readonly<HandPoseGuide>;
  propReaction?: Readonly<ResolvedPropReaction>;
  bodyPhysics?: Readonly<BodyPhysicsState>;
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const u = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return u * u * (3 - 2 * u);
};

const DEFAULT_KEY_ZONE: HandZoneTarget = {
  rest: { x: -0.24, y: -0.17 },
  span: { x: 0.62, y: 0.12 },
  pressOffset: { x: 0, y: 0.16 },
};

const DEFAULT_POINTER_ZONE: HandZoneTarget = {
  rest: { x: 0.78, y: -0.08 },
  span: { x: 0.085, y: 0.075 },
  pressOffset: { x: 0, y: 0.06 },
};

const DETACH_PROP_STATES = new Set([
  "victory-hop",
  "boot-pulse",
  "long-stretch",
  "startled-recoil",
  "alert",
  "wake-shake",
  "doze-nod",
  "tiny-somersault",
  "notify",
]);

/**
 * Build toggleable articulated round hands ("团团手") projected in true 3D perspective
 * using the host body's spherical basis (yaw/pitch/roll foreshortening + front/behind occlusion),
 * plus real-time keystroke, pointer, and privacy cover-eyes kinematics.
 */
export function renderPawsMount(input: PawsMountInput): PawsLayerOutput {
  if (!input.enabled || input.bodyAlpha <= 0.04) return { behind: [], front: [] };
  const crown = input.mounts?.["head.crown"];
  const orbit = input.mounts?.["character.orbit"];
  const vis = (crown?.visibility ?? 1) * input.bodyAlpha;
  if (vis <= 0.04) return { behind: [], front: [] };

  const bounds = measureBodyBounds(input.bodyPath);
  const rightVec = orbit?.volume?.right ?? [1, 0, 0];
  const downVec = orbit?.volume?.down ?? [0, 1, 0];
  const fwdVec = orbit?.volume?.forward ?? [0, 0, 1];
  const scale = clamp(input.pawSize, 0.72, 1.32);

  // True 3D ellipsoid semi-axes derived from the live body silhouette
  const rxBody = bounds.halfW;
  const ryBody = bounds.halfH;
  const rzBody = (rxBody + ryBody) * 0.48;

  const { left, right } = solveStatePaws3D(
    input.stateId,
    input.time,
    input.reducedMotion,
  );

  const applyLife = (g: PawLocal3D, side: -1 | 1): PawLocal3D => {
    let sideOut = g.sideOut;
    let down = g.down;
    let forward = g.forward;
    let tilt = g.tilt;
    let elongate = g.elongate;

    if (!input.reducedMotion) {
      if (input.petting > 0.05) {
        const p = clamp(input.petting, 0, 1);
        const purr = Math.sin(input.time * 14 + side) * 0.04 * p;
        sideOut = lerp(sideOut, 0.62, p * 0.78);
        down = lerp(down, 0.46 + purr, p * 0.78);
        forward = lerp(forward, 0.74, p * 0.75);
        tilt = lerp(tilt, 0.25, p * 0.75);
      }
      if (input.sleepiness > 0.05) {
        const sl = clamp(input.sleepiness, 0, 1);
        sideOut = lerp(sideOut, 0.62, sl * 0.85);
        down = lerp(down, 0.78, sl * 0.85);
        forward = lerp(forward, 0.62, sl * 0.85);
        tilt = lerp(tilt, -0.25, sl * 0.85);
      }
      const voice = Math.max(input.audio.level, input.speaking ? 0.44 : 0);
      if (voice > 0.08 && (!input.stateId || input.stateId === "idle")) {
        const beat = Math.sin(input.time * 10.5 + (side < 0 ? 0 : 2.1));
        sideOut += voice * 0.06;
        down -= voice * (0.12 + 0.12 * beat);
        forward += voice * 0.1;
        tilt += voice * (0.28 + 0.26 * beat);
      }
      // Friendly wave pop on tap click
      if (input.reactionElapsed >= 0 && input.reactionElapsed < 0.7 && side === 1) {
        const u = input.reactionElapsed / 0.7;
        const env = Math.sin(u * Math.PI);
        const wag = Math.sin(u * Math.PI * 3.5);
        sideOut += env * 0.24;
        down -= env * 0.44;
        tilt += env * (0.62 + wag * 0.3);
      }
      // Subtle drag inertia
      sideOut += -input.drag.x * side * 0.14;
      down += -input.drag.y * 0.12;

      // Active locomotion paw embodiment (100% continuous scalar-driven: smooth floor brace, airborne lift & stride)
      const bp = input.bodyPhysics;
      if (bp?.active) {
        const a = clamp(bp.airborne, 0, 1);
        const floorDepth = bp.contacts.reduce(
          (max, c) => (c.ny > 0.8 && Math.abs(c.nx) < 0.4 ? Math.max(max, c.depth) : max),
          0,
        );
        // Smooth ground brace weight driven purely by squash & floor contact (zero phase-switch snapping!)
        const brace = clamp(Math.max(0, bp.squash) * 4.2 + floorDepth * 0.65, 0, 1) * (1 - a);
        if (brace > 0.005) {
          sideOut += 0.14 * brace;
          down += 0.095 * brace;
          tilt -= 0.16 * brace;
        }
        if (a > 0.005) {
          sideOut += 0.16 * a - bp.locomotionStride * side * 0.11 * a;
          down -= 0.34 * a;
          tilt += 0.42 * a;
          elongate += 0.08 * a;
        }
        if (a < 0.25 && Math.abs(bp.locomotionStride) > 0.05) {
          const s = Math.abs(bp.locomotionStride) * (1 - a * 4);
          const step = Math.max(0, Math.sin(input.time * 14 + (side < 0 ? 0 : Math.PI)));
          down -= step * 0.16 * s;
          forward += step * 0.08 * s;
          tilt += step * 0.18 * s;
        }
      }
    }

    return { sideOut, down, forward, tilt, elongate };
  };

  const behind: Shape[] = [];
  const front: Shape[] = [];
  const handMounts: MountFrames = {};
  const guide = input.handGuide;
  const propMount = input.mounts?.[guide?.mount ?? "character.prop"];
  const eyesMount = input.mounts?.["head.eyes"];
  const activity = input.input;

  const basePropScale = propMount?.volume?.scale ?? Math.max(rxBody, ryBody);
  const propScale = basePropScale * clamp(guide?.scale ?? 1, 0.5, 1.6);
  const propOrigin = propMount?.volume?.origin ?? {
    x: bounds.cx,
    y: bounds.cy + ryBody + basePropScale * 0.22,
  };

  const evalZone = (
    zone: HandZoneTarget,
    nx = 0,
    ny = 0,
    press = 0,
  ): { x: number; y: number; tilt: number } => {
    const sx = zone.span?.x ?? 0;
    const sy = zone.span?.y ?? 0;
    const poX = zone.pressOffset?.x ?? 0;
    const poY = zone.pressOffset?.y ?? 0.14;
    return {
      x: propOrigin.x + (zone.rest.x + nx * sx + press * poX) * propScale,
      y: propOrigin.y + (zone.rest.y + ny * sy + press * poY) * propScale,
      tilt: zone.tilt ?? 0,
    };
  };

  const buildOne = (side: "left" | "right", goal: PawLocal3D) => {
    const sign = side === "left" ? -1 : 1;
    // Project local 3D coordinate (sign * sideOut, down, forward) through the orthonormal head basis
    const lx = sign * goal.sideOut * rxBody;
    const ly = goal.down * ryBody;
    const lz = goal.forward * rzBody;

    const wx = lx * rightVec[0]! + ly * downVec[0]! + lz * fwdVec[0]!;
    const wy = lx * rightVec[1]! + ly * downVec[1]! + lz * fwdVec[1]!;
    // Normalized depth along viewer axis (+1 = directly in front, 0 = silhouette rim, -1 = behind)
    let wz =
      sign * goal.sideOut * rightVec[2]! +
      goal.down * downVec[2]! +
      goal.forward * fwdVec[2]!;

    let px = bounds.cx + wx * (0.94 + wz * 0.06);
    let py = bounds.cy + wy * (0.94 + wz * 0.06);
    const headRoll = Math.atan2(-downVec[0]!, downVec[1]!);
    let worldTilt = headRoll - sign * goal.tilt;
    let elongate = goal.elongate;

    // 1. Prop-driven holding / resting / canned-action hand pose from declarative HandPoseGuide
    const restZone = side === "left" ? guide?.leftRest : guide?.rightRest;
    const detachedByAction = input.stateId ? DETACH_PROP_STATES.has(input.stateId) : false;
    const relaxGuard =
      1 - Math.max(clamp(input.petting, 0, 1), clamp(input.sleepiness, 0, 1)) * 0.85;
    if (guide && restZone && !detachedByAction) {
      const holdWeight = clamp(guide.restStrength ?? 0.85, 0, 1) * relaxGuard;
      if (holdWeight > 0.01) {
        let nx = 0;
        let ny = 0;
        let press = 0;
        let activeZone = restZone;
        if (!input.reducedMotion) {
          const mt = input.time;
          if (input.stateId === "key-tap" || input.stateId === "work-pump") {
            const freq =
              input.stateId === "key-tap"
                ? (5 * Math.PI * 2) / 1.6
                : (4 * Math.PI * 2) / 1.5;
            const phase = mt * freq + (side === "right" ? Math.PI : 0);
            press = Math.pow(Math.max(0, -Math.sin(phase)), 0.8);
            nx = Math.sin(phase * 0.35) * 0.32;
            ny = Math.cos(phase * 0.25) * 0.22;
            activeZone =
              (side === "left" ? guide.leftKey : guide.rightKey) ?? restZone;
          } else if (input.stateId === "happy-dance" || input.stateId === "joy-twirl") {
            const groove = Math.sin(mt * 6.2 + (side === "right" ? 0.5 : 0));
            press = side === "right" ? 0.5 + 0.5 * groove : 0.25 * Math.max(0, groove);
            nx = side === "left" ? groove * 0.35 : 0;
            activeZone =
              (side === "left" ? guide.leftKey : guide.rightKey) ?? restZone;
          } else {
            const breath = Math.sin(mt * 2.4 + (side === "right" ? 0.45 : 0));
            const voice = Math.max(input.audio.level, input.speaking ? 0.38 : 0);
            ny = breath * 0.08;
            if (voice > 0.1 && side === "right") {
              press = voice * (0.4 + 0.4 * Math.sin(mt * 10.5));
            }
          }
        }
        const target = evalZone(activeZone, nx, ny, press);
        px = lerp(px, target.x, holdWeight);
        py = lerp(py, target.y, holdWeight);
        wz = lerp(wz, 0.92, holdWeight);
        worldTilt = lerp(worldTilt, target.tilt, holdWeight);
        elongate = lerp(elongate, 1.02 + press * 0.08, holdWeight);
      }
    }

    // 1.5 Continuous generic prop-state hand rhythm (slow vs rapid typing, strum, glide, tap-right, hold)
    const propReaction = input.propReaction;
    const hasCoupledLift =
      Boolean(guide?.coupledLift) || (propReaction?.liftWeight ?? 0) > 0.005;
    if (
      propReaction?.active &&
      !input.reducedMotion &&
      !detachedByAction &&
      !hasCoupledLift
    ) {
      const drive = clamp(propReaction.handDrive, 0, 1) * relaxGuard;
      const theta = propReaction.phase * Math.PI * 2;
      const pat = propReaction.handPattern;
      if (drive > 0.005 && pat !== "idle") {
        let pZone: HandZoneTarget | undefined;
        let nx = 0;
        let ny = 0;
        let press = 0;
        let weight = drive;
        let extraTilt = 0;
        if (pat === "alternate") {
          const pPhase = theta + (side === "right" ? Math.PI : 0);
          press = Math.pow(Math.max(0, Math.sin(pPhase)), 0.68) * drive;
          nx = Math.sin(theta * 0.37 + sign * 1.1) * 0.56;
          ny = Math.cos(theta * 0.29 + sign * 0.6) * 0.34;
          extraTilt = -sign * (0.1 - press * 0.24);
          pZone =
            (side === "left"
              ? guide?.leftKey ?? guide?.leftRest
              : guide?.rightKey ?? guide?.rightRest) ?? DEFAULT_KEY_ZONE;
        } else if (pat === "strum") {
          if (side === "left") {
            nx = Math.sin(theta * 0.25) * 0.62;
            ny = Math.cos(theta * 0.5) * 0.14;
            press = (0.25 + 0.22 * Math.sin(theta * 0.5)) * drive;
            pZone = guide?.leftKey ?? guide?.leftRest;
          } else {
            const strum = Math.sin(theta);
            ny = strum * 0.42;
            press = Math.pow(Math.max(0, strum), 0.65) * drive;
            extraTilt = strum * 0.18;
            pZone = guide?.rightKey ?? guide?.rightRest;
          }
        } else if (pat === "tap-right") {
          if (side === "right") {
            const strike = Math.pow(Math.max(0, Math.sin(theta)), 0.62) * drive;
            ny = -strike * 0.12;
            press = strike;
            extraTilt = -0.14 + strike * 0.32;
            pZone = guide?.rightKey ?? guide?.rightRest ?? DEFAULT_KEY_ZONE;
          } else {
            ny = Math.sin(theta * 0.5) * 0.08 * drive;
            weight = drive * 0.5;
            pZone = guide?.leftRest ?? guide?.leftKey;
          }
        } else if (pat === "glide") {
          if (side === "right") {
            nx = Math.sin(theta * 0.5) * 0.68;
            ny = Math.sin(theta) * 0.42;
            press = Math.pow(Math.max(0, Math.sin(theta * 1.5)), 6) * 0.65 * drive;
            extraTilt = clamp(nx * 0.18, -0.25, 0.25);
            pZone = guide?.rightPointer ?? guide?.rightRest ?? DEFAULT_POINTER_ZONE;
          } else {
            ny = Math.sin(theta * 0.5) * 0.08 * drive;
            weight = drive * 0.45;
            pZone = guide?.leftRest ?? guide?.leftKey;
          }
        } else if (pat === "hold") {
          ny = Math.sin(theta + (side === "right" ? 0.4 : 0)) * 0.14 * drive;
          press = (0.14 + 0.14 * Math.sin(theta)) * drive;
          pZone =
            side === "left"
              ? guide?.leftRest ?? guide?.leftKey
              : guide?.rightRest ?? guide?.rightKey;
        }
        if (pZone) {
          const target = evalZone(pZone, nx, ny, press);
          px = lerp(px, target.x, weight);
          py = lerp(py, target.y, weight);
          wz = lerp(wz, 0.92 + press * 0.08, weight);
          worldTilt = lerp(worldTilt, target.tilt + extraTilt, weight);
          elongate = lerp(elongate, 1.02 + press * 0.12, weight);
        }
      }
    }

    // 2. Real-time external input kinematics & coupled lift (live input layers cleanly over state rhythm; privacy shield wins)
    if (activity?.active || (hasCoupledLift && propReaction?.active)) {
      const hand = activity?.active
        ? side === "left"
          ? activity.leftHand
          : activity.rightHand
        : undefined;
      if (!input.reducedMotion) {
        if (hasCoupledLift) {
          const liveLift =
            guide?.coupledLift && activity?.active
              ? clamp(activity.engageWeight, 0, 1)
              : 0;
          const stateLift =
            propReaction?.active && !detachedByAction
              ? clamp(propReaction.liftWeight, 0, 1) * relaxGuard
              : 0;
          const lift = Math.max(liveLift, stateLift);
          if (lift > 0.005) {
            const liftZone =
              (side === "left"
                ? guide?.leftKey ?? guide?.leftRest
                : guide?.rightKey ?? guide?.rightRest) ?? DEFAULT_KEY_ZONE;
            const livePress =
              activity?.active && hand
                ? side === "right"
                  ? Math.max(hand.press, activity.pointerLeft, activity.pointerRight)
                  : hand.press * 0.35
                : 0;
            const theta = (propReaction?.phase ?? 0) * Math.PI * 2;
            const statePress =
              propReaction?.active &&
              propReaction.handPattern === "tap-right" &&
              side === "right"
                ? Math.pow(Math.max(0, Math.sin(theta)), 0.6) *
                  propReaction.handDrive *
                  relaxGuard
                : 0;
            const stateBob =
              propReaction?.active && propReaction.handPattern === "hold"
                ? Math.sin(theta) * 0.04 * propReaction.handDrive * relaxGuard
                : 0;
            const press = Math.max(livePress, statePress);
            const target = evalZone(liftZone, 0, stateBob, press);
            px = lerp(px, target.x, lift);
            py = lerp(py, target.y, lift);
            wz = lerp(wz, 0.96 + press * 0.06, lift);
            worldTilt = lerp(
              worldTilt,
              target.tilt - sign * (0.04 - press * 0.14),
              lift,
            );
            elongate = lerp(elongate, 1.02 + press * 0.1, lift);
          }
        } else if (activity?.active && hand) {
          const ptrW = side === "right" ? clamp(activity.pointerWeight ?? 0, 0, 1) : 0;
          const keyActive = hand.press > 0.02 || hand.sinceTap < 1.32;
          if (keyActive) {
            const keyBlend = Math.max(
              hand.press,
              1 - smoothstep(0.9, 1.32, hand.sinceTap),
            );
            const keyZone =
              (side === "left"
                ? guide?.leftKey ?? guide?.leftRest
                : guide?.rightKey ?? guide?.rightRest) ?? DEFAULT_KEY_ZONE;
            // Map each hand's native half-range into [-1, 1] when a prop declares per-hand zones
            const localX = guide
              ? clamp(side === "left" ? hand.x * 2 + 1 : hand.x * 2 - 1, -1, 1)
              : hand.x;
            const target = evalZone(keyZone, localX, hand.y, hand.press);
            const bounce = activity.celebratePulse * 0.11 * propScale;
            px = lerp(px, target.x, keyBlend);
            py = lerp(py, target.y - bounce, keyBlend);
            wz = lerp(wz, 0.9 + hand.press * 0.1, keyBlend);
            worldTilt = lerp(
              worldTilt,
              target.tilt + hand.tilt * 0.36 - sign * (0.12 - hand.press * 0.22),
              keyBlend,
            );
            elongate = lerp(elongate, 1.02 + hand.press * 0.12, keyBlend);
          }
          if (side === "right" && ptrW > 0.005) {
            const ptrZone =
              guide?.rightPointer ?? guide?.rightRest ?? DEFAULT_POINTER_ZONE;
            const ptrPress = Math.max(activity.pointerLeft, activity.pointerRight) * 0.72;
            const ptrTilt = clamp(activity.pointer.x * 0.25, -0.4, 0.4);
            const target = evalZone(
              ptrZone,
              activity.pointer.x,
              activity.pointer.y,
              ptrPress,
            );
            px = lerp(px, target.x, ptrW);
            py = lerp(py, target.y, ptrW);
            wz = lerp(wz, 0.92, ptrW);
            worldTilt = lerp(worldTilt, target.tilt + ptrTilt * 0.3, ptrW);
            elongate = lerp(elongate, 1.04 + ptrPress * 0.08, ptrW);
          }
        }
      }

      // Privacy shield takes absolute priority: smoothly lift both paws to cover the eyes
      if (activity?.active && activity.privacy > 0.005) {
        const p = clamp(activity.privacy, 0, 1);
        const eyeMember = eyesMount?.members?.[side];
        const eyeX =
          eyeMember?.volume?.origin.x ?? bounds.cx + sign * rxBody * 0.34;
        const eyeY =
          (eyeMember?.volume?.origin.y ?? bounds.cy + ryBody * 0.04) + 2;
        const shyBreath = input.reducedMotion
          ? 0
          : Math.sin(input.time * 4.6 + sign * 0.4) * 1.1;
        px = lerp(px, eyeX - sign * 1.5, p);
        py = lerp(py, eyeY + shyBreath, p);
        wz = lerp(wz, 1.05, p);
        worldTilt = lerp(worldTilt, headRoll + sign * 0.32, p);
        elongate = lerp(elongate, 1.14, p);
      }
    }

    // Subtle weak perspective pull (nearer paw projects slightly wider & bigger)
    const persp = clamp(1 + wz * 0.14, 0.82, 1.16);
    px = clamp(px, -142, 142);
    py = clamp(py, -124, 142);

    // Tangential foreshortening on strong yaw turns + true perspective scaling
    const rx = 15.8 * scale * elongate * persp;
    const ry = 14.0 * scale * persp;

    const c = Math.cos(worldTilt);
    const s = Math.sin(worldTilt);
    const transform: Affine2D = [r2(c), r2(s), r2(-s), r2(c), r2(px), r2(py)];
    const d = roundPawPath(rx, ry);
    const opacity = r2(vis);

    const mountScale = r2(Math.max(rx, ry));
    const handMount: MountFrame = {
      kind: "frame",
      version: 1,
      visibility: opacity,
      volume: {
        origin: { x: r2(px), y: r2(py) },
        originDepth: r2(wz),
        scale: mountScale,
        right: [r2(c), r2(s), 0],
        down: [r2(-s), r2(c), 0],
        forward: [0, 0, 1],
      },
      matrix: [
        r2(c * mountScale),
        r2(s * mountScale),
        r2(-s * mountScale),
        r2(c * mountScale),
        r2(px),
        r2(py),
      ],
    };
    handMounts[`hand.${side}`] = handMount;

    const isMatte = !input.material || input.material === "matte";
    const shapes: Shape[] = [
      ...(isMatte
        ? [
            {
              id: `limb-${side}-paw-halo`,
              kind: "path" as const,
              attrs: {
                d,
                fill: "none",
                stroke: input.paper,
                "stroke-width": 2.8,
                "stroke-linejoin": "round",
                opacity,
              },
              transform,
            },
          ]
        : []),
      {
        id: `limb-${side}-paw`,
        kind: "path",
        attrs: {
          d,
          fill: input.ink,
          opacity,
        },
        transform,
      },
    ];

    // True depth occlusion: paw rotated past the side rim tucks cleanly behind the body!
    if (wz < 0.04) behind.push(...shapes);
    else front.push(...shapes);
  };

  buildOne("left", applyLife(left, -1));
  buildOne("right", applyLife(right, 1));
  return { behind, front, mounts: handMounts };
}
