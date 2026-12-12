import { FACE_MOODS, type FaceMood } from "./face.js";

export const SCENE_SIGNAL_NAMES = [
  "prop.energy",
  "prop.phase",
  "prop.intensity",
  "prop.active",
  "input.typing",
  "input.pointer",
  "input.privacy",
  "audio.level",
  "audio.pulse",
  "eye.open",
  "eye.openLeft",
  "eye.openRight",
  "eye.smile",
  "eye.smileLeft",
  "eye.smileRight",
  "eye.heart",
  "eye.heartLeft",
  "eye.heartRight",
  "eye.tilt",
  "eye.tiltLeft",
  "eye.tiltRight",
  "eye.lookX",
  "eye.lookY",
  "eye.pupilScale",
  "eye.scaleX",
  "eye.scaleY",
  "eye.alpha",
] as const;

export type SceneSignalName = (typeof SCENE_SIGNAL_NAMES)[number];

/** Built-in runtime signal name or user-defined custom signal (`custom.<id>`). */
export type SceneSignalRef = SceneSignalName | `custom.${string}`;

export const CUSTOM_SIGNAL_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;
const CUSTOM_SIGNAL_REF_RE = /^custom\.[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/;

/** Read-only runtime signal snapshot exposed to declarative JSON scenes. */
export interface SceneRuntimeSignals {
  /** Active interactive prop state ID (e.g. "idle", "sip", "cast"). */
  propStateId?: string;
  /** Active discrete facial mood (e.g. "neutral", "happy", "angry", "sleepy"). */
  eyeMood?: FaceMood;
  /** Numeric built-in runtime channels keyed by SceneSignalName. */
  values?: Partial<Record<SceneSignalName, number>>;
  /** User/host-injected custom numeric signal channels (bound as `{ signal: "custom.<name>" }`). */
  custom?: Readonly<Record<string, number>>;
}

/** Serializable numeric channels. No source strings, eval, or access to the host. */
export type SceneValue =
  | number
  | { parameter: string }
  | { variable: string }
  | { time: true }
  | { signal: SceneSignalRef }
  | { propState: string }
  | { eyeMood: FaceMood }
  | {
      op:
        | "add"
        | "sub"
        | "mul"
        | "div"
        | "mod"
        | "sin"
        | "cos"
        | "pow"
        | "min"
        | "max"
        | "abs"
        | "clamp"
        | "lerp"
        | "smoothstep"
        | "step";
      args: readonly SceneValue[];
    };

/** Declarative color interpolation channel value (blends two hex or palette colors in linear RGB). */
export interface SceneColorMixValue {
  mixColor: {
    from: string;
    to: string;
    t: SceneValue;
  };
}

export type SceneChannelValue = SceneValue | SceneColorMixValue;

export interface SceneChannels {
  variables?: Record<string, SceneValue>;
  channels?: readonly {
    path: readonly (string | number)[];
    value: SceneChannelValue;
  }[];
}

export interface SceneColorPalette {
  ink: string;
  paper: string;
  accent?: string;
}

const VALID_OPS = new Set([
  "add",
  "sub",
  "mul",
  "div",
  "mod",
  "sin",
  "cos",
  "pow",
  "min",
  "max",
  "abs",
  "clamp",
  "lerp",
  "smoothstep",
  "step",
]);
const VALID_SIGNALS = new Set<string>(SCENE_SIGNAL_NAMES);
const VALID_EYE_MOODS = new Set<string>(FACE_MOODS);
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const VALID_COLOR_TOKENS = new Set(["ink", "paper", "accent", "body"]);
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/;

function isValidColorEndpoint(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (VALID_COLOR_TOKENS.has(value) || HEX_COLOR_RE.test(value))
  );
}

export function isSceneColorMixValue(
  value: unknown,
): value is SceneColorMixValue {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value as Record<string, unknown>).length === 1 &&
    "mixColor" in (value as Record<string, unknown>)
  );
}

/** Validate a pure-JSON SceneColorMixValue expression. */
export function validateSceneColorMixValue(
  value: unknown,
  depth = 0,
): SceneColorMixValue {
  if (!isSceneColorMixValue(value)) {
    throw new Error("Invalid scene color expression");
  }
  const mix = (value as { mixColor: unknown }).mixColor;
  if (!mix || typeof mix !== "object" || Array.isArray(mix)) {
    throw new Error("Invalid mixColor payload");
  }
  const rec = mix as Record<string, unknown>;
  const keys = Object.keys(rec);
  if (keys.some((k) => k !== "from" && k !== "to" && k !== "t")) {
    throw new Error("Unknown mixColor field");
  }
  if (!isValidColorEndpoint(rec.from) || !isValidColorEndpoint(rec.to)) {
    throw new Error("mixColor endpoints must be #rrggbb hex or palette tokens");
  }
  return {
    mixColor: {
      from: rec.from,
      to: rec.to,
      t: validateSceneValue(rec.t, depth + 1),
    },
  };
}

/** Linear-RGB blend between two #rrggbb hex colors (avoids muddy sRGB mid-tones). */
export function mixHexColors(hexA: string, hexB: string, t: number): string {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const expand = (h: string) => {
    const raw = h.slice(1);
    return raw.length === 3
      ? `${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`
      : raw;
  };
  const parseLin = (h: string): [number, number, number] => {
    const n = parseInt(expand(h), 16);
    const toLin = (u: number) =>
      u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4);
    return [
      toLin(((n >> 16) & 255) / 255),
      toLin(((n >> 8) & 255) / 255),
      toLin((n & 255) / 255),
    ];
  };
  const toSrgbByte = (lin: number) => {
    const c = clamp01(lin);
    const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.round(clamp01(s) * 255)
      .toString(16)
      .padStart(2, "0");
  };
  const u = clamp01(Number.isFinite(t) ? t : 0);
  const a = parseLin(hexA);
  const b = parseLin(hexB);
  return `#${toSrgbByte(a[0] + (b[0] - a[0]) * u)}${toSrgbByte(a[1] + (b[1] - a[1]) * u)}${toSrgbByte(a[2] + (b[2] - a[2]) * u)}`;
}

function resolveColorEndpoint(
  token: string,
  palette?: SceneColorPalette,
): string {
  if (HEX_COLOR_RE.test(token)) return token;
  if (!palette) {
    if (token === "paper") return "#f9f9f6";
    return "#181a17";
  }
  if (token === "ink" || token === "body") return palette.ink;
  if (token === "paper") return palette.paper;
  if (token === "accent") return palette.accent ?? palette.ink;
  return palette.ink;
}

/** Validate a pure-JSON SceneValue expression tree without evaluating it. */
export function validateSceneValue(value: unknown, depth = 0): SceneValue {
  if (depth > 32) throw new Error("Scene expression too deep");
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Nonfinite scene literal");
    return value;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid scene value");
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length === 1 && keys[0] === "time" && obj.time === true) {
    return { time: true };
  }
  if (
    keys.length === 1 &&
    keys[0] === "parameter" &&
    typeof obj.parameter === "string" &&
    obj.parameter.length > 0
  ) {
    return { parameter: obj.parameter };
  }
  if (
    keys.length === 1 &&
    keys[0] === "variable" &&
    typeof obj.variable === "string" &&
    obj.variable.length > 0 &&
    !UNSAFE_KEYS.has(obj.variable)
  ) {
    return { variable: obj.variable };
  }
  if (
    keys.length === 1 &&
    keys[0] === "signal" &&
    typeof obj.signal === "string" &&
    (VALID_SIGNALS.has(obj.signal) || CUSTOM_SIGNAL_REF_RE.test(obj.signal))
  ) {
    return { signal: obj.signal as SceneSignalRef };
  }
  if (
    keys.length === 1 &&
    keys[0] === "propState" &&
    typeof obj.propState === "string" &&
    /^[a-z0-9][a-z0-9_-]{0,31}$/.test(obj.propState)
  ) {
    return { propState: obj.propState };
  }
  if (
    keys.length === 1 &&
    keys[0] === "eyeMood" &&
    typeof obj.eyeMood === "string" &&
    VALID_EYE_MOODS.has(obj.eyeMood)
  ) {
    return { eyeMood: obj.eyeMood as FaceMood };
  }
  if (
    keys.length === 2 &&
    typeof obj.op === "string" &&
    VALID_OPS.has(obj.op) &&
    Array.isArray(obj.args) &&
    obj.args.length >= 1 &&
    obj.args.length <= 8
  ) {
    const args = obj.args.map((a) => validateSceneValue(a, depth + 1));
    const op = obj.op as Extract<SceneValue, { op: string }>["op"];
    if ((op === "sin" || op === "cos" || op === "abs") && args.length !== 1) {
      throw new Error("Invalid scene operator arity");
    }
    if (
      (op === "clamp" || op === "lerp" || op === "smoothstep") &&
      args.length !== 3
    ) {
      throw new Error("Invalid scene operator arity");
    }
    if (["sub", "div", "mod", "pow", "step"].includes(op) && args.length !== 2) {
      throw new Error("Invalid scene operator arity");
    }
    if (["add", "mul", "min", "max"].includes(op) && args.length < 2) {
      throw new Error("Invalid scene operator arity");
    }
    return { op, args };
  }
  throw new Error("Invalid scene expression node");
}

/** Validate optional `variables` and `channels` bindings on a declarative scene. */
export function validateSceneChannels(scene: SceneChannels): void {
  if (scene.variables !== undefined) {
    if (
      !scene.variables ||
      typeof scene.variables !== "object" ||
      Array.isArray(scene.variables)
    ) {
      throw new Error("Invalid scene variables");
    }
    const entries = Object.entries(scene.variables);
    if (entries.length > 32) throw new Error("At most 32 scene variables");
    for (const [k, v] of entries) {
      if (!/^[a-zA-Z_][\w-]{0,31}$/.test(k) || UNSAFE_KEYS.has(k)) {
        throw new Error(`Invalid scene variable name: ${k}`);
      }
      validateSceneValue(v);
    }
  }
  if (scene.channels !== undefined) {
    if (!Array.isArray(scene.channels) || scene.channels.length > 64) {
      throw new Error("Invalid scene channels");
    }
    for (const ch of scene.channels) {
      if (!ch || typeof ch !== "object" || Array.isArray(ch)) {
        throw new Error("Invalid scene channel");
      }
      if (
        !Array.isArray(ch.path) ||
        ch.path.length < 3 ||
        ch.path.length > 10 ||
        ch.path[0] !== "nodes" ||
        ch.path.some(
          (k: unknown) =>
            (typeof k !== "string" && typeof k !== "number") ||
            UNSAFE_KEYS.has(String(k)),
        )
      ) {
        throw new Error("Invalid scene channel path");
      }
      if (isSceneColorMixValue(ch.value)) {
        validateSceneColorMixValue(ch.value);
      } else {
        validateSceneValue(ch.value);
      }
    }
  }
}

export function resolveSceneChannels<T extends SceneChannels>(
  scene: T,
  time: number,
  parameters: Readonly<Record<string, number>>,
  signals?: SceneRuntimeSignals,
  palette?: SceneColorPalette,
): T {
  if (!scene.channels?.length) return scene;
  const memo = new Map<string, number>(),
    active = new Set<string>();
  const evaluate = (v: SceneValue, depth = 0): number => {
    if (depth > 64) throw new Error("Scene expression too deep");
    let result: number;
    if (typeof v === "number") result = v;
    else if ("time" in v) result = time;
    else if ("parameter" in v) result = parameters[v.parameter]!;
    else if ("signal" in v) {
      let raw: number | undefined;
      if (v.signal.startsWith("custom.")) {
        const customKey = v.signal.slice("custom.".length);
        raw = signals?.custom?.[customKey];
      } else {
        raw = signals?.values?.[v.signal as SceneSignalName];
      }
      result = typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
    } else if ("propState" in v) {
      const current = signals?.propStateId ?? "idle";
      const energy = signals?.values?.["prop.energy"] ?? 0;
      if (v.propState === "idle") {
        result = current === "idle" ? Math.max(0, 1 - energy) : 0;
      } else {
        result = current === v.propState ? Math.max(0, Math.min(1, energy)) : 0;
      }
    } else if ("eyeMood" in v) {
      result = (signals?.eyeMood ?? "neutral") === v.eyeMood ? 1 : 0;
    } else if ("variable" in v) {
      if (memo.has(v.variable)) return memo.get(v.variable)!;
      if (
        active.has(v.variable) ||
        !Object.hasOwn(scene.variables ?? {}, v.variable)
      )
        throw new Error("Invalid scene variable");
      active.add(v.variable);
      result = evaluate(scene.variables![v.variable]!, depth + 1);
      active.delete(v.variable);
      memo.set(v.variable, result);
    } else {
      const args = v.args.map((a) => evaluate(a, depth + 1)),
        [a, b, c] = args;
      const arity =
        v.op === "sin" || v.op === "cos" || v.op === "abs"
          ? 1
          : v.op === "clamp" || v.op === "lerp" || v.op === "smoothstep"
            ? 3
            : 2;
      if (
        args.length < arity ||
        (!["add", "mul", "min", "max"].includes(v.op) && args.length !== arity)
      )
        throw new Error("Invalid scene operator arity");
      switch (v.op) {
        case "add":
          result = args.reduce((acc, x) => acc + x, 0);
          break;
        case "mul":
          result = args.reduce((acc, x) => acc * x, 1);
          break;
        case "sub":
          result = a! - b!;
          break;
        case "div":
          result = a! / b!;
          break;
        case "mod":
          result = a! % b!;
          break;
        case "sin":
          result = Math.sin(a!);
          break;
        case "cos":
          result = Math.cos(a!);
          break;
        case "abs":
          result = Math.abs(a!);
          break;
        case "clamp":
          result = Math.max(b!, Math.min(c!, a!));
          break;
        case "lerp":
          result = a! + (b! - a!) * c!;
          break;
        case "smoothstep": {
          const span = b! - a!;
          if (Math.abs(span) < 1e-9) {
            result = c! < a! ? 0 : 1;
          } else {
            const u = Math.max(0, Math.min(1, (c! - a!) / span));
            result = u * u * (3 - 2 * u);
          }
          break;
        }
        case "step":
          result = b! < a! ? 0 : 1;
          break;
        case "pow":
          result = Math.pow(a!, b!);
          break;
        case "min":
          result = Math.min(...args);
          break;
        case "max":
          result = Math.max(...args);
          break;
        default:
          throw new Error("Unknown scene operator");
      }
    }
    if (!Number.isFinite(result)) throw new Error("Nonfinite scene value");
    return result;
  };
  const copy = structuredClone(scene);
  for (const channel of scene.channels) {
    const keys = channel.path;
    if (
      keys[0] !== "nodes" ||
      keys.length < 3 ||
      keys.some((k) => UNSAFE_KEYS.has(String(k)))
    )
      throw new Error("Invalid scene channel path");
    let target: any = copy;
    for (const key of keys.slice(0, -1)) {
      if (!target || !Object.hasOwn(target, key))
        throw new Error("Unknown scene channel path");
      target = target[key];
    }
    const key = keys[keys.length - 1]!;
    if (!target || !Object.hasOwn(target, key)) {
      throw new Error("Channels only target existing properties");
    }
    if (isSceneColorMixValue(channel.value)) {
      if (typeof target[key] !== "string") {
        throw new Error("mixColor channels only target string color properties");
      }
      const tVal = evaluate(channel.value.mixColor.t);
      const fromHex = resolveColorEndpoint(channel.value.mixColor.from, palette);
      const toHex = resolveColorEndpoint(channel.value.mixColor.to, palette);
      target[key] = mixHexColors(fromHex, toHex, tVal);
    } else {
      if (typeof target[key] !== "number") {
        throw new Error("Channels only target numeric properties");
      }
      target[key] = evaluate(channel.value);
    }
  }
  return copy;
}
