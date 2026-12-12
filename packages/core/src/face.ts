export const FACE_MOODS = [
  "neutral",
  "happy",
  "angry",
  "sad",
  "surprised",
  "love",
  "sleepy",
  "confused",
  "shy",
  "focused",
  "wink",
  "bored",
  "suspicious",
] as const;

export type FaceMood = (typeof FACE_MOODS)[number];

/**
 * Standardized, rig-independent facial telemetry emitted per frame.
 * Available both to programmatic attachments (`ctx.face`) and pure-JSON scenes (`eye.*` / `eyeMood`).
 */
export interface FaceTelemetry {
  /** Left eye openness: 0 = fully closed/blinked, 1 = normal open, up to 1.5 = wide startled. */
  openLeft: number;
  /** Right eye openness: 0 = fully closed/blinked, 1 = normal open, up to 1.5 = wide startled. */
  openRight: number;
  /** Left eye happy/cozy smile intensity [0..1]. */
  smileLeft: number;
  /** Right eye happy/cozy smile intensity [0..1]. */
  smileRight: number;
  /** Left eye heart/love intensity [0..1]. */
  heartLeft: number;
  /** Right eye heart/love intensity [0..1]. */
  heartRight: number;
  /** Left eye normalized brow/lid tilt [-1..1] (+ = angry inward, - = sad outward). */
  tiltLeft: number;
  /** Right eye normalized brow/lid tilt [-1..1] (+ = angry inward, - = sad outward). */
  tiltRight: number;
  /** Normalized gaze offset along eye horizontal tangent [-1..1]. */
  lookX: number;
  /** Normalized gaze offset along eye vertical tangent [-1..1]. */
  lookY: number;
  /** Normalized pupil dilation scale [0.35..1.7] (1 = default). */
  pupilScale: number;
  /** Normalized eye width multiplier derived from rig eye config (1 = default). */
  scaleX: number;
  /** Normalized eye height multiplier derived from rig eye config (1 = default). */
  scaleY: number;
  /** Overall face/eye layer visibility [0..1] (0 during non-face symbol morphs). */
  alpha: number;
  /** Discrete semantic mood resolved from active expression, pose, and companion interaction. */
  mood: FaceMood;
}

export const NEUTRAL_FACE_TELEMETRY: Readonly<FaceTelemetry> = Object.freeze({
  openLeft: 1,
  openRight: 1,
  smileLeft: 0,
  smileRight: 0,
  heartLeft: 0,
  heartRight: 0,
  tiltLeft: 0,
  tiltRight: 0,
  lookX: 0,
  lookY: 0,
  pupilScale: 1,
  scaleX: 1,
  scaleY: 1,
  alpha: 1,
  mood: "neutral",
});

/** Declarative reference to rig-rendered native eyes so eye attachments can suppress them cleanly. */
export interface NativeEyeRef {
  /** Mask resource ID containing native eye cutouts (e.g. "face-mask"). */
  maskId?: string;
  /** Shape IDs inside `maskId` that punch native eye holes (e.g. ["eye-0", "eye-1"]). */
  maskShapeIds?: readonly string[];
  /** Shape IDs in Frame.shapes belonging to native eyes (e.g. pupils / surface eye overlays). */
  shapeIds?: readonly string[];
}
