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
] as const;

export type SceneSignalName = (typeof SCENE_SIGNAL_NAMES)[number];

/** Read-only runtime signal snapshot exposed to declarative JSON scenes. */
export interface SceneRuntimeSignals {
  /** Active interactive prop state ID (e.g. "idle", "sip", "cast"). */
  propStateId?: string;
  /** Numeric runtime channels keyed by SceneSignalName. */
  values?: Partial<Record<SceneSignalName, number>>;
}

/** Serializable numeric channels. No source strings, eval, or access to the host. */
export type SceneValue =
  | number
  | { parameter: string }
  | { variable: string }
  | { time: true }
  | { signal: SceneSignalName }
  | { propState: string }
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
        | "clamp";
      args: readonly SceneValue[];
    };

export interface SceneChannels {
  variables?: Record<string, SceneValue>;
  channels?: readonly {
    path: readonly (string | number)[];
    value: SceneValue;
  }[];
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
]);
const VALID_SIGNALS = new Set<string>(SCENE_SIGNAL_NAMES);
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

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
  if (keys.length === 1 && keys[0] === "parameter" && typeof obj.parameter === "string" && obj.parameter.length > 0) {
    return { parameter: obj.parameter };
  }
  if (keys.length === 1 && keys[0] === "variable" && typeof obj.variable === "string" && obj.variable.length > 0 && !UNSAFE_KEYS.has(obj.variable)) {
    return { variable: obj.variable };
  }
  if (keys.length === 1 && keys[0] === "signal" && typeof obj.signal === "string" && VALID_SIGNALS.has(obj.signal)) {
    return { signal: obj.signal as SceneSignalName };
  }
  if (keys.length === 1 && keys[0] === "propState" && typeof obj.propState === "string" && /^[a-z0-9][a-z0-9_-]{0,31}$/.test(obj.propState)) {
    return { propState: obj.propState };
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
    if (op === "clamp" && args.length !== 3) {
      throw new Error("Invalid scene operator arity");
    }
    if (["sub", "div", "mod", "pow"].includes(op) && args.length !== 2) {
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
    if (!scene.variables || typeof scene.variables !== "object" || Array.isArray(scene.variables)) {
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
      validateSceneValue(ch.value);
    }
  }
}

export function resolveSceneChannels<T extends SceneChannels>(
  scene: T,
  time: number,
  parameters: Readonly<Record<string, number>>,
  signals?: SceneRuntimeSignals,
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
      const raw = signals?.values?.[v.signal];
      result = typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
    } else if ("propState" in v) {
      const current = signals?.propStateId ?? "idle";
      const energy = signals?.values?.["prop.energy"] ?? 0;
      if (v.propState === "idle") {
        result = current === "idle" ? Math.max(0, 1 - energy) : 0;
      } else {
        result = current === v.propState ? Math.max(0, Math.min(1, energy)) : 0;
      }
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
          : v.op === "clamp"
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
    if (
      !target ||
      !Object.hasOwn(target, key) ||
      typeof target[key] !== "number"
    )
      throw new Error("Channels only target numeric properties");
    target[key] = evaluate(channel.value);
  }
  return copy;
}
