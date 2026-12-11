import type {
  MountFrames,
  SemanticIntent,
  Shape,
  AudioSignal,
  ResolvedPropReaction,
} from "@mofli/core";
import type { StateId } from "./vendor/states.js";

const r2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const PETTING_ROSE = "#e85d75";
const VOICE_GREEN = "#24b463";

export const INTENT_TO_BLOUB_STATE: Partial<Record<SemanticIntent, StateId>> = {
  thinking: "focus-pulse",
  working: "work-pump",
  speaking: "idle",
  success: "victory-hop",
  alert: "alert",
  sleep: "doze-nod",
  happy: "cuddle-lean",
  curious: "question-peek",
  startled: "startled-recoil",
};

function heartPath(cx: number, cy: number, s: number): string {
  const x = cx,
    y = cy;
  return [
    `M ${r2(x)} ${r2(y + s * 0.72)}`,
    `C ${r2(x - s * 1.15)} ${r2(y + s * 0.05)} ${r2(x - s * 1.1)} ${r2(y - s * 0.85)} ${r2(x - s * 0.45)} ${r2(y - s * 0.85)}`,
    `C ${r2(x - s * 0.14)} ${r2(y - s * 0.85)} ${r2(x)} ${r2(y - s * 0.52)} ${r2(x)} ${r2(y - s * 0.36)}`,
    `C ${r2(x)} ${r2(y - s * 0.52)} ${r2(x + s * 0.14)} ${r2(y - s * 0.85)} ${r2(x + s * 0.45)} ${r2(y - s * 0.85)}`,
    `C ${r2(x + s * 1.1)} ${r2(y - s * 0.85)} ${r2(x + s * 1.15)} ${r2(y + s * 0.05)} ${r2(x)} ${r2(y + s * 0.72)} Z`,
  ].join(" ");
}

function zGlyphPath(cx: number, cy: number, s: number): string {
  const hw = s * 0.48;
  const hh = s * 0.54;
  return `M ${r2(cx - hw)} ${r2(cy - hh)} L ${r2(cx + hw)} ${r2(cy - hh)} L ${r2(cx - hw)} ${r2(cy + hh)} L ${r2(cx + hw)} ${r2(cy + hh)}`;
}

export function renderCompanionLifeCues(input: {
  time: number;
  petting: number;
  sleepiness: number;
  speaking: boolean;
  audio: AudioSignal;
  ink: string;
  paper: string;
  mounts?: MountFrames;
  bodyWidth: number;
  bodyHeight: number;
  suppressDozeZ?: boolean;
  propReaction?: ResolvedPropReaction;
}): Shape[] {
  const {
    time,
    petting,
    sleepiness,
    speaking,
    audio,
    ink,
    paper,
    mounts,
    bodyWidth,
    bodyHeight,
    suppressDozeZ = false,
    propReaction,
  } = input;
  const out: Shape[] = [];
  const crown = mounts?.["head.crown"]?.matrix;
  const sideR = mounts?.["head.sides"]?.members?.right?.matrix;
  const cx = crown ? crown[4] : 0;
  const cy = crown ? crown[5] : -88 * bodyHeight;
  const rx = sideR ? sideR[4] : 68 * bodyWidth;
  const ry = sideR ? sideR[5] : -62 * bodyHeight;

  // 1. Petting floating hearts
  if (petting > 0.12) {
    const count = petting > 0.62 ? 3 : petting > 0.32 ? 2 : 1;
    const offsets = [
      { dx: -24, phase: 0, scale: 8.2 },
      { dx: 26, phase: 0.37, scale: 6.8 },
      { dx: 2, phase: 0.71, scale: 7.5 },
    ];
    for (let i = 0; i < count; i++) {
      const cfg = offsets[i]!;
      const u = (time * 0.78 + cfg.phase) % 1;
      const alpha =
        Math.sin(Math.min(1, u / 0.18) * (Math.PI / 2)) *
        Math.pow(1 - u, 1.35) *
        clamp((petting - 0.1) / 0.35, 0, 1);
      if (alpha < 0.03) continue;
      const hx = cx + cfg.dx + Math.sin(u * Math.PI * 2.4 + i) * 7;
      const hy = cy - 12 - u * 44;
      const sz = cfg.scale * (0.75 + 0.35 * Math.sin(u * Math.PI));
      const d = heartPath(hx, hy, sz);
      out.push(
        {
          id: `life-heart-halo-${i}`,
          kind: "path",
          attrs: {
            d,
            fill: "none",
            stroke: paper,
            "stroke-width": 4.2,
            "stroke-linejoin": "round",
            opacity: r2(alpha * 0.92),
          },
        },
        {
          id: `life-heart-${i}`,
          kind: "path",
          attrs: {
            d,
            fill: PETTING_ROSE,
            opacity: r2(alpha),
          },
        },
      );
    }
  }

  // 2. Idle-doze floating Zzz (only when not already rendering Bloub's doze-nod cue)
  if (!suppressDozeZ && sleepiness > 0.45) {
    const strength = clamp((sleepiness - 0.45) / 0.4, 0, 1);
    for (let i = 0; i < 3; i++) {
      const u = (time * 0.34 + i / 3) % 1;
      const alpha =
        Math.sin(Math.min(1, u / 0.2) * (Math.PI / 2)) *
        Math.pow(1 - u, 1.25) *
        strength;
      if (alpha < 0.03) continue;
      const zx = rx + 12 + u * 26 + Math.sin(u * Math.PI * 2 + i) * 4;
      const zy = ry - 8 - u * 44;
      const sz = 7.5 + u * 5.5;
      const d = zGlyphPath(zx, zy, sz);
      out.push(
        {
          id: `life-doze-z-halo-${i}`,
          kind: "path",
          attrs: {
            d,
            fill: "none",
            stroke: paper,
            "stroke-width": 5.6,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            opacity: r2(alpha * 0.9),
          },
        },
        {
          id: `life-doze-z-${i}`,
          kind: "path",
          attrs: {
            d,
            fill: "none",
            stroke: ink,
            "stroke-width": 2.4,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            opacity: r2(alpha * 0.85),
          },
        },
      );
    }
  }

  // 3. Speaking / live audio waveform snug beneath the body in clear semantic green
  const voiceEnergy = Math.max(audio.level, speaking ? 0.52 : 0);
  if (voiceEnergy > 0.09) {
    const alpha = clamp((voiceEnergy - 0.06) / 0.2, 0, 1);
    const orbit = mounts?.["character.orbit"]?.matrix;
    const lower = mounts?.["head.lower.front"]?.matrix;
    const centerX = orbit ? orbit[4] : cx;
    const lowerY = lower ? lower[5] : 74 * bodyHeight;
    const by = clamp(lowerY + 26, 92, 126);
    const weights = [0.55, 0.85, 1.0, 0.85, 0.55];
    const freqs = [11.2, 14.6, 16.4, 13.8, 10.6];
    const step = 10.4;
    const barW = 5.2;
    const startX = centerX - ((weights.length - 1) * step) / 2 - barW / 2;
    for (let i = 0; i < weights.length; i++) {
      const wave = 0.36 + 0.64 * Math.abs(Math.sin(time * freqs[i]! + i * 1.15));
      const h = r2(
        7.2 + (17.5 * voiceEnergy + 9.5 * audio.pulse) * weights[i]! * wave,
      );
      const x = r2(startX + i * step);
      const y = r2(by - h / 2);
      out.push(
        {
          id: `life-voice-halo-${i}`,
          kind: "rect",
          attrs: {
            x: r2(x - 2.2),
            y: r2(y - 2.2),
            width: r2(barW + 4.4),
            height: r2(h + 4.4),
            rx: r2((barW + 4.4) / 2),
            fill: paper,
            opacity: r2(alpha * 0.96),
          },
        },
        {
          id: `life-voice-bar-${i}`,
          kind: "rect",
          attrs: {
            x,
            y,
            width: barW,
            height: h,
            rx: r2(barW / 2),
            fill: VOICE_GREEN,
            opacity: r2(alpha * 0.96),
          },
        },
      );
    }
  }

  // 4. High-energy prop state focus / excitement spark ticks above temple
  if (propReaction?.active && sleepiness < 0.4) {
    const burst = clamp(
      propReaction.faceWeights.strain * 1.0 +
        propReaction.faceWeights.excited * 0.82 -
        0.38,
      0,
      1,
    );
    if (burst > 0.04) {
      const theta = propReaction.phase * Math.PI * 2;
      const anchorX = rx + 6;
      const anchorY = ry - 12;
      const angles = [-1.05, -0.62, -0.18];
      for (let i = 0; i < angles.length; i++) {
        const ang = angles[i]!;
        const pulse = 0.52 + 0.48 * Math.sin(theta * 2 + i * 0.95);
        const r0 = 7 + pulse * 4.5;
        const r1 = r0 + (7 + burst * 6.5) * (0.7 + 0.3 * pulse);
        const x0 = r2(anchorX + Math.cos(ang) * r0);
        const y0 = r2(anchorY + Math.sin(ang) * r0);
        const x1 = r2(anchorX + Math.cos(ang) * r1);
        const y1 = r2(anchorY + Math.sin(ang) * r1);
        const d = `M ${x0} ${y0} L ${x1} ${y1}`;
        const alpha = r2(clamp(burst * (0.65 + 0.35 * pulse), 0, 0.95));
        out.push(
          {
            id: `life-prop-spark-halo-${i}`,
            kind: "path",
            surface: "none",
            attrs: {
              d,
              fill: "none",
              stroke: paper,
              "stroke-width": 4.8,
              "stroke-linecap": "round",
              opacity: r2(alpha * 0.94),
            },
          },
          {
            id: `life-prop-spark-${i}`,
            kind: "path",
            surface: "none",
            attrs: {
              d,
              fill: "none",
              stroke: ink,
              "stroke-width": 2.2,
              "stroke-linecap": "round",
              opacity: alpha,
            },
          },
        );
      }
    }
  }

  return out;
}
