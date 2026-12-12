import { FACE_MOODS } from "./face.js";
import {
  SCENE_SIGNAL_NAMES,
  type SceneChannels,
} from "./scene-values.js";
import {
  validateDeclarativeAttachment,
  type DeclarativeAttachmentData,
} from "./attachment-scene.js";
import {
  PetRegistry,
  type AttachmentRef,
  type CreatureBundle,
  type PetConfig,
} from "./pet-config.js";
import {
  sanitizeSkinSurfaceStyle,
  type SkinSurfaceStyle,
  type SurfaceGradient,
  type SurfaceParams,
} from "./surface-style.js";
import type { Rig, SurfaceMark } from "./index.js";

const HEX6_RE = /^#[0-9a-fA-F]{6}$/;
const HEX3_RE = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/;
const SEMANTIC_ATTACHMENT_COLORS = new Set([
  "none",
  "ink",
  "paper",
  "body",
  "accent",
  "surface-light",
  "surface-cream",
  "surface-deep",
  "surface-stripe",
  "surface-accent",
  "surface-secondary",
  "surface-tertiary",
  "surface-blush",
  "surface-gold",
  "surface-ombre",
]);
const VALID_FACE_MOODS = new Set<string>(FACE_MOODS);

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

function toSlug(raw: unknown, fallback: string, maxLen = 32): string {
  const s = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen);
  return s && /^[a-z0-9]/.test(s) ? s : fallback;
}

function normalizeHex(raw: unknown, fallback: string): { hex: string; changed: boolean } {
  if (typeof raw !== "string") return { hex: fallback, changed: true };
  const s = raw.trim();
  if (HEX6_RE.test(s)) return { hex: s.toLowerCase(), changed: false };
  const m = HEX3_RE.exec(s);
  if (m) {
    return {
      hex: `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`.toLowerCase(),
      changed: true,
    };
  }
  return { hex: fallback, changed: true };
}

function normalizeAttachmentColor(
  raw: unknown,
  fallback: string,
): { value: string; changed: boolean } {
  if (typeof raw !== "string") return { value: fallback, changed: true };
  const s = raw.trim();
  if (SEMANTIC_ATTACHMENT_COLORS.has(s)) return { value: s, changed: s !== raw };
  return {
    value: normalizeHex(s, fallback).hex,
    changed: normalizeHex(s, fallback).changed || s !== raw,
  };
}

/**
 * Standard Draft 2020-12 JSON Schemas for LLM Structured Outputs / Function Calling.
 * Covers surface markings, declarative base contours, pure-JSON accessories & interactive props,
 * complete PetConfigs, and self-contained CreatureBundles.
 */
export const MOFLI_JSON_SCHEMAS = {
  surfaceMark: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "MofliSurfaceMark",
    type: "object",
    additionalProperties: false,
    required: ["id", "slot", "color", "opacity", "points"],
    properties: {
      id: { type: "string", pattern: "^[a-z0-9-]{1,32}$" },
      slot: { type: "string", description: "Surface slot id declared by rig (e.g. 'body.surface')." },
      mode: { type: "string", enum: ["fill", "stroke"], default: "fill" },
      width: { type: "number", minimum: 0.01, maximum: 0.4 },
      color: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" },
      opacity: { type: "number", minimum: 0, maximum: 1 },
      points: {
        type: "array",
        minItems: 2,
        maxItems: 128,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["x", "y"],
          properties: {
            x: { type: "number", minimum: -1, maximum: 1 },
            y: { type: "number", minimum: -1, maximum: 1 },
          },
        },
      },
    },
  },
  contourSpec: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "MofliContourSpec",
    type: "object",
    additionalProperties: false,
    properties: {
      base: {
        type: "string",
        enum: ["circle", "squircle", "oval", "pear", "bean", "cloud", "onigiri", "toast", "ghost", "star"],
      },
      roundness: { type: "number", minimum: 1.6, maximum: 8 },
      taper: { type: "number", minimum: -0.32, maximum: 0.32 },
      flatBottom: { type: "number", minimum: 0, maximum: 0.35 },
      smooth: { type: "integer", minimum: 0, maximum: 3 },
      lobes: {
        type: "object",
        additionalProperties: false,
        required: ["count", "amplitude"],
        properties: {
          count: { type: "integer", minimum: 2, maximum: 12 },
          amplitude: { type: "number", minimum: 0, maximum: 0.24 },
          phaseDeg: { type: "number", minimum: -360, maximum: 360 },
          rangeDeg: {
            type: "array",
            minItems: 2,
            maxItems: 2,
            items: { type: "number", minimum: -360, maximum: 360 },
          },
        },
      },
      features: {
        type: "array",
        maxItems: 8,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["angle", "height", "width"],
          properties: {
            angle: { type: "number", minimum: -360, maximum: 360, description: "0=right, 90=bottom, 180=left, -90=top." },
            height: { type: "number", minimum: -0.35, maximum: 0.55 },
            width: { type: "number", minimum: 6, maximum: 70 },
            mirror: { type: "boolean", description: "Mirror symmetrically across the vertical axis." },
          },
        },
      },
      harmonics: {
        type: "array",
        maxItems: 5,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["order", "amp"],
          properties: {
            order: { type: "integer", minimum: 2, maximum: 6 },
            amp: { type: "number", minimum: -0.22, maximum: 0.22 },
            phaseDeg: { type: "number", minimum: -360, maximum: 360 },
          },
        },
      },
    },
  },
  declarativeAttachment: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "MofliDeclarativeAttachment",
    type: "object",
    additionalProperties: false,
    required: ["version", "id", "mount", "slot", "scene"],
    properties: {
      version: { const: 1 },
      id: { type: "string", pattern: "^[a-z0-9][a-z0-9-]{0,47}$" },
      name: { type: "string", minLength: 1, maxLength: 64 },
      mount: {
        type: "string",
        description: "Rig mount id (e.g. 'face.eyes', 'head.crown', 'head.sides', 'head.eyes', 'head.forehead', 'head.mouth', 'head.lower.front', 'body.pattern', 'character.prop').",
      },
      slot: {
        type: "string",
        description: "Layer slot id (e.g. 'head.behind', 'stage.desk', 'body.surface', 'face.eyes', 'head.overlay', 'stage.under-hands', 'stage.over-hands').",
      },
      space: { type: "string", enum: ["projected", "flat"], default: "projected" },
      defaultColor: {
        type: "string",
        description: "Optional fallback color token or #RRGGBB for semantic 'accent' fills/strokes when no per-instance color override is set.",
      },
      replacesEyes: {
        type: "boolean",
        description: "When true (default for mount 'face.eyes'), cleanly hides rig native eyes while worn.",
      },
      eyeRig: {
        type: "object",
        additionalProperties: false,
        properties: {
          autoBlink: { type: "string", enum: ["squash", "clip", "none"], default: "squash" },
          autoScale: { type: "boolean", default: true },
          autoTilt: { type: "boolean", default: true },
          pupilRange: {
            type: "array",
            minItems: 2,
            maxItems: 2,
            items: { type: "number", minimum: 0, maximum: 0.25 },
          },
        },
      },
      parameters: {
        type: "object",
        maxProperties: 8,
        additionalProperties: {
          type: "object",
          additionalProperties: false,
          required: ["min", "max", "default"],
          properties: {
            min: { type: "number" },
            max: { type: "number" },
            default: { type: "number" },
          },
        },
      },
      scaleParameter: { type: "string" },
      liftParameter: { type: "string" },
      hitArea: {
        oneOf: [
          {
            type: "object",
            additionalProperties: false,
            required: ["radius"],
            properties: {
              x: { type: "number", minimum: -3, maximum: 3 },
              y: { type: "number", minimum: -3, maximum: 3 },
              radius: { type: "number", minimum: 0.05, maximum: 3 },
            },
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["width", "height"],
            properties: {
              x: { type: "number", minimum: -3, maximum: 3 },
              y: { type: "number", minimum: -3, maximum: 3 },
              width: { type: "number", minimum: 0.05, maximum: 4 },
              height: { type: "number", minimum: 0.05, maximum: 4 },
            },
          },
        ],
      },
      handGuide: {
        type: "object",
        additionalProperties: false,
        properties: {
          mount: { type: "string" },
          scale: { type: "number", minimum: 0.25, maximum: 2.5 },
          restStrength: { type: "number", minimum: 0, maximum: 1 },
          coupledLift: { type: "boolean" },
          leftRest: { type: "object" },
          rightRest: { type: "object" },
          leftKey: { type: "object" },
          rightKey: { type: "object" },
          rightPointer: { type: "object" },
        },
      },
      states: {
        type: "array",
        maxItems: 8,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "label"],
          properties: {
            id: { type: "string", pattern: "^[a-z0-9][a-z0-9_-]{0,31}$" },
            label: { type: "string", minLength: 1, maxLength: 48 },
            description: { type: "string", maxLength: 160 },
            defaultIntensity: { type: "number", minimum: 0, maximum: 1 },
            defaultTempo: { type: "number", minimum: 0.25, maximum: 3 },
            handGuide: { type: "object" },
            petReaction: {
              type: "object",
              additionalProperties: false,
              properties: {
                headPitch: { type: "number", minimum: -1, maximum: 1 },
                headSway: { type: "number", minimum: 0, maximum: 1 },
                bodyBounce: { type: "number", minimum: 0, maximum: 1 },
                rhythmHz: { type: "number", minimum: 0, maximum: 8 },
                faceCue: { type: "string", enum: ["neutral", "focused", "excited", "cozy", "strain"] },
                handDrive: { type: "number", minimum: 0, maximum: 1 },
                handPattern: { type: "string", enum: ["idle", "alternate", "strum", "hold", "tap-right", "glide"] },
              },
            },
          },
        },
      },
      scene: {
        type: "object",
        additionalProperties: false,
        required: ["version", "nodes"],
        properties: {
          version: { const: 1 },
          nodes: { type: "array", minItems: 1, maxItems: 64, items: { type: "object" } },
          variables: { type: "object" },
          channels: {
            type: "array",
            maxItems: 64,
            items: {
              type: "object",
              required: ["path", "value"],
              properties: {
                path: { type: "array", minItems: 3, maxItems: 10 },
                value: {},
              },
            },
          },
        },
      },
    },
  },
  petConfig: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "MofliPetConfig",
    type: "object",
    additionalProperties: false,
    required: ["version", "skin", "rigConfig", "pose", "attachments"],
    properties: {
      version: { const: 1 },
      skin: {
        type: "object",
        required: ["version", "id", "name", "rig", "colors"],
        properties: {
          version: { const: 1 },
          id: { type: "string", pattern: "^[a-z0-9][a-z0-9-]{0,47}$" },
          name: { type: "string", minLength: 1, maxLength: 64 },
          rig: { type: "string" },
          colors: { type: "object", additionalProperties: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" } },
          variants: { type: "object", additionalProperties: { type: "string" } },
          rigConfig: { type: "object", additionalProperties: { type: "number" } },
          design: {
            type: "object",
            properties: {
              version: { const: 1 },
              motion: { type: "string", enum: ["mellow", "spry", "steady", "classic"] },
              shapeSpec: { type: "object" },
              contour: { type: "array", minItems: 64, maxItems: 64, items: { type: "number" } },
            },
          },
          markings: { type: "array", maxItems: 8, items: { type: "object" } },
        },
      },
      rigConfig: { type: "object", additionalProperties: { type: "number" } },
      pose: { type: "object", additionalProperties: { type: "number" } },
      attachments: {
        type: "array",
        maxItems: 16,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "type", "version"],
          properties: {
            id: { type: "string" },
            type: { type: "string" },
            version: { const: 1 },
            parameters: { type: "object", additionalProperties: { type: "number" } },
            color: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" },
          },
        },
      },
    },
  },
  surfaceStyle: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "MofliSkinSurfaceStyle",
    type: "object",
    additionalProperties: false,
    properties: {
      gradient: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "stops"],
        properties: {
          kind: { type: "string", enum: ["linear", "radial"] },
          angle: { type: "number", minimum: -360, maximum: 360, default: 90 },
          center: {
            type: "object",
            additionalProperties: false,
            required: ["x", "y"],
            properties: {
              x: { type: "number", minimum: -0.7, maximum: 0.7 },
              y: { type: "number", minimum: -0.7, maximum: 0.7 },
            },
          },
          radius: { type: "number", minimum: 0.35, maximum: 2, default: 1.05 },
          stops: {
            type: "array",
            minItems: 2,
            maxItems: 4,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["offset", "color"],
              properties: {
                offset: { type: "number", minimum: 0, maximum: 1 },
                color: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" },
              },
            },
          },
        },
      },
      params: {
        type: "object",
        additionalProperties: false,
        properties: {
          detail: { type: "number", minimum: 0, maximum: 2, default: 1 },
          fluff: { type: "number", minimum: 0, maximum: 2, default: 1 },
          sheen: { type: "number", minimum: 0, maximum: 2, default: 1 },
          shading: { type: "number", minimum: 0, maximum: 2, default: 1 },
          outlineWidth: { type: "number", minimum: 0, maximum: 6, default: 0 },
          outlineColor: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" },
        },
      },
    },
  },
  creatureBundle: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "MofliCreatureBundle",
    type: "object",
    additionalProperties: false,
    required: ["version", "config"],
    properties: {
      version: { const: 1 },
      config: { type: "object", description: "Complete MofliPetConfig." },
      attachments: {
        type: "array",
        maxItems: 12,
        description: "Optional inline pure-JSON custom accessories or interactive props referenced by config.attachments.",
        items: { type: "object" },
      },
    },
  },
  bundlePatch: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "MofliCreatureBundlePatch",
    type: "object",
    additionalProperties: false,
    required: ["version"],
    properties: {
      version: { const: 1 },
      note: { type: "string", maxLength: 160 },
      skin: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string", minLength: 1, maxLength: 64 },
          colors: { type: "object", additionalProperties: { type: "string" } },
          variants: {
            type: "object",
            additionalProperties: { type: ["string", "null"] },
          },
          surface: {
            type: ["object", "null"],
            properties: {
              gradient: { type: ["object", "null"] },
              params: { type: ["object", "null"] },
            },
          },
          design: { description: "Replace skin.design, or null to reset to default silhouette." },
          rigConfig: { type: "object", additionalProperties: { type: "number" } },
          markings: {
            type: "object",
            additionalProperties: false,
            properties: {
              upsert: { type: "array", maxItems: 8, items: { type: "object" } },
              remove: { type: "array", items: { type: "string" } },
              clear: { type: "boolean" },
            },
          },
        },
      },
      rigConfig: { type: "object", additionalProperties: { type: "number" } },
      pose: { type: "object", additionalProperties: { type: "number" } },
      customAttachments: {
        type: "object",
        additionalProperties: false,
        properties: {
          upsert: { type: "array", maxItems: 12, items: { type: "object" } },
          remove: { type: "array", items: { type: "string" } },
        },
      },
      attachments: {
        type: "object",
        additionalProperties: false,
        properties: {
          wear: {
            type: "array",
            maxItems: 16,
            items: {
              type: "object",
              required: ["type"],
              properties: {
                id: { type: "string" },
                type: { type: "string" },
                color: { type: ["string", "null"] },
                parameters: { type: "object", additionalProperties: { type: "number" } },
              },
            },
          },
          update: {
            type: "array",
            maxItems: 16,
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                type: { type: "string" },
                color: { type: ["string", "null"] },
                parameters: { type: "object", additionalProperties: { type: "number" } },
              },
            },
          },
          unwear: { type: "array", items: { type: "string" } },
          clear: { type: "boolean" },
        },
      },
    },
  },
  runtimeSignals: [...SCENE_SIGNAL_NAMES],
  faceMoods: [...FACE_MOODS],
} as const;

/**
 * Deterministically normalize and clamp LLM-authored surface markings so small
 * imperfections (shorthand hex, slight out-of-range coordinates, messy IDs) heal cleanly.
 */
export function sanitizeSurfaceMarkings(
  raw: unknown,
  validSlots: readonly string[] = ["body.surface"],
): { markings: SurfaceMark[]; warnings: string[] } {
  const warnings: string[] = [];
  if (!Array.isArray(raw)) {
    if (raw !== undefined) warnings.push("Ignored non-array markings");
    return { markings: [], warnings };
  }
  const allowedSlots = new Set(validSlots);
  const fallbackSlot = validSlots[0] ?? "body.surface";
  const usedIds = new Set<string>();
  const out: SurfaceMark[] = [];

  for (let i = 0; i < raw.length && out.length < 8; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      warnings.push(`Skipped malformed marking at index ${i}`);
      continue;
    }
    const m = item as Record<string, unknown>;
    let id = toSlug(m.id, `mark-${i + 1}`, 32);
    while (usedIds.has(id)) id = `${id.slice(0, 28)}-${out.length + 1}`;
    usedIds.add(id);

    const slot =
      typeof m.slot === "string" && allowedSlots.has(m.slot) ? m.slot : fallbackSlot;
    if (m.slot !== slot) warnings.push(`Normalized marking.${id}.slot to ${slot}`);

    const { hex: color, changed: colorChanged } = normalizeHex(m.color, "#f472b6");
    if (colorChanged) warnings.push(`Normalized marking.${id}.color to ${color}`);

    const rawOp = typeof m.opacity === "number" && Number.isFinite(m.opacity) ? m.opacity : 0.9;
    const opacity = clamp(rawOp, 0, 1);
    if (opacity !== rawOp) warnings.push(`Clamped marking.${id}.opacity`);

    const mode = m.mode === "stroke" ? "stroke" : m.mode === "fill" ? "fill" : undefined;
    const rawW = typeof m.width === "number" && Number.isFinite(m.width) ? m.width : undefined;
    const width = rawW !== undefined ? clamp(rawW, 0.01, 0.4) : undefined;
    if (rawW !== undefined && width !== rawW) warnings.push(`Clamped marking.${id}.width`);

    if (!Array.isArray(m.points)) {
      warnings.push(`Skipped marking.${id}: missing points`);
      continue;
    }
    const pts: { x: number; y: number }[] = [];
    for (const p of m.points) {
      if (pts.length >= 128) break;
      if (!p || typeof p !== "object") continue;
      const obj = p as Record<string, unknown>;
      if (typeof obj.x !== "number" || typeof obj.y !== "number" || !Number.isFinite(obj.x) || !Number.isFinite(obj.y)) {
        continue;
      }
      const x = Math.round(clamp(obj.x, -1, 1) * 1000) / 1000;
      const y = Math.round(clamp(obj.y, -1, 1) * 1000) / 1000;
      pts.push({ x, y });
    }
    if (pts.length < 2) {
      warnings.push(`Skipped marking.${id}: needs at least 2 valid points`);
      continue;
    }
    out.push({
      id,
      slot,
      color,
      opacity,
      ...(mode ? { mode } : {}),
      ...(width !== undefined ? { width } : {}),
      points: pts,
    });
  }
  if (raw.length > 8) warnings.push("Truncated markings to max 8 items");
  return { markings: out, warnings };
}

/**
 * Normalize common LLM formatting quirks on a pure-JSON DeclarativeAttachmentData
 * (shorthand colors, out-of-range opacity/stroke-width, messy IDs, stray keys)
 * and run strict validation.
 */
export function sanitizeDeclarativeAttachment(
  raw: unknown,
): { attachment: DeclarativeAttachmentData; warnings: string[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Invalid declarative attachment");
  }
  const src = structuredClone(raw) as Record<string, unknown>;
  const warnings: string[] = [];

  if (src.version !== 1) {
    src.version = 1;
    warnings.push("Normalized attachment.version to 1");
  }
  const nextId = toSlug(src.id, "custom-item", 48);
  if (nextId !== src.id) {
    warnings.push(`Normalized attachment.id to ${nextId}`);
    src.id = nextId;
  }

  // Prune unknown top-level keys that LLMs sometimes include (e.g. description/tags)
  const allowedTop = new Set([
    "version",
    "id",
    "name",
    "mount",
    "slot",
    "parameters",
    "scaleParameter",
    "liftParameter",
    "space",
    "defaultColor",
    "replacesEyes",
    "eyeRig",
    "handGuide",
    "states",
    "hitArea",
    "scene",
  ]);
  for (const k of Object.keys(src)) {
    if (!allowedTop.has(k)) {
      delete src[k];
      warnings.push(`Stripped unknown attachment field: ${k}`);
    }
  }
  if (src.defaultColor !== undefined) {
    const dc = normalizeAttachmentColor(src.defaultColor, "paper");
    if (dc.value === "none") {
      delete src.defaultColor;
      warnings.push("Removed invalid defaultColor: none");
    } else if (dc.changed) {
      src.defaultColor = dc.value;
      warnings.push(`Normalized attachment.defaultColor to ${dc.value}`);
    }
  }
  if (src.eyeRig && typeof src.eyeRig === "object" && !Array.isArray(src.eyeRig)) {
    const er = src.eyeRig as Record<string, unknown>;
    if (Array.isArray(er.pupilRange) && er.pupilRange.length === 2) {
      const [rx, ry] = er.pupilRange;
      if (typeof rx === "number" && typeof ry === "number" && Number.isFinite(rx) && Number.isFinite(ry)) {
        er.pupilRange = [clamp(rx, 0, 0.25), clamp(ry, 0, 0.25)];
      }
    }
  }

  // Normalize scene node colors and numeric attrs
  if (src.scene && typeof src.scene === "object" && !Array.isArray(src.scene)) {
    const sc = src.scene as SceneChannels & { version?: unknown; nodes?: unknown[] };
    if (sc.version !== 1) {
      sc.version = 1;
      warnings.push("Normalized scene.version to 1");
    }
    if (Array.isArray(sc.nodes)) {
      if (sc.nodes.length > 64) {
        sc.nodes = sc.nodes.slice(0, 64);
        warnings.push("Truncated scene.nodes to 64");
      }
      sc.nodes.forEach((node, idx) => {
        if (!node || typeof node !== "object" || Array.isArray(node)) return;
        const n = node as Record<string, unknown>;
        if (typeof n.id !== "string" || !/^[a-zA-Z0-9_-]{1,48}$/.test(n.id)) {
          n.id = `node-${idx}`;
          warnings.push(`Normalized scene node id at index ${idx}`);
        }
        if (Array.isArray(n.moods)) {
          const filtered = n.moods.filter(
            (m): m is string => typeof m === "string" && VALID_FACE_MOODS.has(m),
          );
          if (filtered.length !== n.moods.length) {
            warnings.push(`Filtered unknown moods on nodes.${String(n.id)}`);
          }
          if (filtered.length > 0) n.moods = filtered;
          else delete n.moods;
        }
        if (n.attrs && typeof n.attrs === "object" && !Array.isArray(n.attrs)) {
          const a = n.attrs as Record<string, unknown>;
          if (a.fill !== undefined) {
            const c = normalizeAttachmentColor(a.fill, "ink");
            if (c.changed) {
              a.fill = c.value;
              warnings.push(`Normalized nodes.${String(n.id)}.attrs.fill`);
            }
          }
          if (a.stroke !== undefined) {
            const c = normalizeAttachmentColor(a.stroke, "ink");
            if (c.changed) {
              a.stroke = c.value;
              warnings.push(`Normalized nodes.${String(n.id)}.attrs.stroke`);
            }
          }
          if (typeof a.opacity === "number" && Number.isFinite(a.opacity)) {
            const cl = clamp(a.opacity, 0, 1);
            if (cl !== a.opacity) {
              a.opacity = cl;
              warnings.push(`Clamped nodes.${String(n.id)}.attrs.opacity`);
            }
          }
          if (typeof a["stroke-width"] === "number" && Number.isFinite(a["stroke-width"])) {
            const rawSw = a["stroke-width"];
            if (rawSw > 0.6 && rawSw <= 24) {
              // LLMs often author stroke-width in SVG px (e.g. 2.0–4.0) instead of mount units (~0.03–0.08).
              const sw = Number(clamp(rawSw / 60, 0.015, 0.5).toFixed(4));
              a["stroke-width"] = sw;
              warnings.push(`Normalized pixel-scale nodes.${String(n.id)}.attrs.stroke-width to mount units (${sw})`);
            } else {
              const cl = clamp(rawSw, 0, 1.2);
              if (cl !== rawSw) {
                a["stroke-width"] = cl;
                warnings.push(`Clamped nodes.${String(n.id)}.attrs.stroke-width`);
              }
            }
          }
        }
        if (n.gradient && typeof n.gradient === "object" && !Array.isArray(n.gradient)) {
          const g = n.gradient as Record<string, unknown>;
          if (g.kind !== "linear" && g.kind !== "radial") {
            g.kind = "linear";
            warnings.push(`Normalized nodes.${String(n.id)}.gradient.kind to linear`);
          }
          if (Array.isArray(g.stops)) {
            g.stops = g.stops.slice(0, 6).map((st) => {
              if (!st || typeof st !== "object" || Array.isArray(st)) return st;
              const s = st as Record<string, unknown>;
              const col = normalizeAttachmentColor(s.color, "ink");
              const off =
                typeof s.offset === "number" && Number.isFinite(s.offset)
                  ? clamp(s.offset, 0, 1)
                  : 0;
              return {
                offset: off,
                color: col.value,
                ...(typeof s.opacity === "number" && Number.isFinite(s.opacity)
                  ? { opacity: clamp(s.opacity, 0, 1) }
                  : {}),
              };
            });
          }
        }
        if (
          n.geometry &&
          typeof n.geometry === "object" &&
          !Array.isArray(n.geometry) &&
          (n.geometry as { kind?: unknown }).kind === "chain"
        ) {
          const ch = n.geometry as Record<string, unknown>;
          if (typeof ch.segments === "number" && Number.isFinite(ch.segments)) {
            ch.segments = Math.round(clamp(ch.segments, 2, 8));
          }
          if (typeof ch.length === "number" && Number.isFinite(ch.length)) {
            ch.length = clamp(ch.length, 0.05, 3);
          }
          if (typeof ch.width === "number" && Number.isFinite(ch.width)) {
            ch.width = clamp(ch.width, 0.01, 0.6);
          } else if (Array.isArray(ch.width) && ch.width.length === 2) {
            ch.width = [
              clamp(Number(ch.width[0]) || 0.1, 0.01, 0.6),
              clamp(Number(ch.width[1]) || 0.04, 0.005, 0.6),
            ];
          }
          if (typeof ch.stiffness === "number" && Number.isFinite(ch.stiffness)) {
            ch.stiffness = clamp(ch.stiffness, 0.08, 1);
          }
        }
      });
    }
  }

  // Clamp prop state reaction bounds if present
  if (Array.isArray(src.states)) {
    for (const st of src.states) {
      if (!st || typeof st !== "object" || Array.isArray(st)) continue;
      const s = st as Record<string, unknown>;
      if (typeof s.id === "string") {
        const cleanId = toSlug(s.id, "active", 32);
        if (cleanId !== s.id) {
          s.id = cleanId;
          warnings.push(`Normalized prop state id to ${cleanId}`);
        }
      }
      if (typeof s.defaultIntensity === "number" && Number.isFinite(s.defaultIntensity)) {
        s.defaultIntensity = clamp(s.defaultIntensity, 0, 1);
      }
      if (typeof s.defaultTempo === "number" && Number.isFinite(s.defaultTempo)) {
        s.defaultTempo = clamp(s.defaultTempo, 0.25, 3);
      }
      if (s.petReaction && typeof s.petReaction === "object" && !Array.isArray(s.petReaction)) {
        const r = s.petReaction as Record<string, unknown>;
        if (typeof r.headPitch === "number") r.headPitch = clamp(r.headPitch, -1, 1);
        if (typeof r.headSway === "number") r.headSway = clamp(r.headSway, 0, 1);
        if (typeof r.bodyBounce === "number") r.bodyBounce = clamp(r.bodyBounce, 0, 1);
        if (typeof r.rhythmHz === "number") r.rhythmHz = clamp(r.rhythmHz, 0, 8);
        if (typeof r.handDrive === "number") r.handDrive = clamp(r.handDrive, 0, 1);
      }
    }
  }

  return { attachment: validateDeclarativeAttachment(src), warnings };
}

function clampNumericMap(
  raw: unknown,
  rules: Rig["parameters"] | undefined,
  label: string,
  warnings: string[],
): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v !== "number" || !Number.isFinite(v)) {
      warnings.push(`Dropped non-numeric ${label}.${k}`);
      continue;
    }
    if (!rules) {
      out[k] = v;
      continue;
    }
    const rule = rules[k];
    if (!rule) {
      warnings.push(`Dropped unknown ${label}.${k}`);
      continue;
    }
    let next = clamp(v, rule.min, rule.max);
    if (["shape", "state", "expression"].includes(k)) next = Math.round(next);
    if (next !== v) warnings.push(`Clamped ${label}.${k} to ${next}`);
    out[k] = next;
  }
  return out;
}

/**
 * Sanitize and strictly validate an LLM-generated CreatureBundle (or bare PetConfig).
 * Clamps numeric bounds, normalizes hex colors/IDs, repairs minor schema quirks, and
 * validates atomically against `registry` when provided.
 */
export function sanitizeCreatureBundle(
  raw: unknown,
  registry?: PetRegistry,
): { bundle: CreatureBundle; warnings: string[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Invalid creature bundle");
  }
  const warnings: string[] = [];
  const obj = raw as Record<string, unknown>;
  const isBareConfig = "skin" in obj && !("config" in obj);
  const rawConfig = (isBareConfig ? obj : obj.config) as Record<string, unknown> | undefined;
  if (!rawConfig || typeof rawConfig !== "object" || Array.isArray(rawConfig)) {
    throw new Error("Creature bundle missing config");
  }
  if (isBareConfig) warnings.push("Wrapped bare PetConfig into CreatureBundle");

  const rawAttachments = isBareConfig ? undefined : obj.attachments;
  const customAttachments: DeclarativeAttachmentData[] = [];
  if (rawAttachments !== undefined) {
    if (!Array.isArray(rawAttachments)) {
      warnings.push("Ignored non-array bundle.attachments");
    } else {
      for (const item of rawAttachments.slice(0, 12)) {
        const res = sanitizeDeclarativeAttachment(item);
        customAttachments.push(res.attachment);
        warnings.push(...res.warnings);
      }
    }
  }

  const rawSkin = rawConfig.skin as Record<string, unknown> | undefined;
  if (!rawSkin || typeof rawSkin !== "object" || Array.isArray(rawSkin)) {
    throw new Error("Creature config missing skin");
  }
  const rigId =
    typeof rawSkin.rig === "string" && rawSkin.rig.trim()
      ? rawSkin.rig.trim()
      : registry?.listRigs()[0]?.id;
  if (!rigId) throw new Error("Creature skin missing rig id");
  const rig = registry?.getRig(rigId);

  const skinId = toSlug(rawSkin.id, "ai-creature", 48);
  if (skinId !== rawSkin.id) warnings.push(`Normalized skin.id to ${skinId}`);
  const skinName =
    typeof rawSkin.name === "string" && rawSkin.name.trim()
      ? rawSkin.name.trim().slice(0, 64)
      : "Mofli Buddy";

  // Colors
  const colors: Record<string, string> = {};
  const srcColors =
    rawSkin.colors && typeof rawSkin.colors === "object" && !Array.isArray(rawSkin.colors)
      ? (rawSkin.colors as Record<string, unknown>)
      : {};
  if (rig) {
    for (const [ck, fallback] of Object.entries(rig.colors)) {
      if (Object.hasOwn(srcColors, ck)) {
        const norm = normalizeHex(srcColors[ck], fallback);
        if (norm.changed) warnings.push(`Normalized skin.colors.${ck} to ${norm.hex}`);
        colors[ck] = norm.hex;
      } else {
        colors[ck] = fallback;
      }
    }
  } else {
    for (const [ck, cv] of Object.entries(srcColors)) {
      const norm = normalizeHex(cv, "#181a17");
      if (norm.changed) warnings.push(`Normalized skin.colors.${ck} to ${norm.hex}`);
      colors[ck] = norm.hex;
    }
  }

  // Variants
  let variants: Record<string, string> | undefined;
  if (rawSkin.variants && typeof rawSkin.variants === "object" && !Array.isArray(rawSkin.variants)) {
    const nextV: Record<string, string> = {};
    for (const [vk, vv] of Object.entries(rawSkin.variants as Record<string, unknown>)) {
      if (typeof vv !== "string") continue;
      if (rig?.variants) {
        if (Object.hasOwn(rig.variants, vk) && rig.variants[vk]!.includes(vv)) {
          nextV[vk] = vv;
        } else {
          warnings.push(`Dropped unsupported variant ${vk}=${vv}`);
        }
      } else {
        nextV[vk] = vv;
      }
    }
    if (Object.keys(nextV).length) variants = nextV;
  }

  // Surface gradient & parametric material tuning
  let surfaceStyle: SkinSurfaceStyle | undefined;
  if (rawSkin.surface !== undefined && rawSkin.surface !== null) {
    const sRes = sanitizeSkinSurfaceStyle(rawSkin.surface, colors.body ?? "#181a17");
    warnings.push(...sRes.warnings);
    surfaceStyle = sRes.surface;
  }

  // Surface markings
  const validSlots = rig?.surfaces ? Object.keys(rig.surfaces) : ["body.surface"];
  let markings: SurfaceMark[] | undefined;
  if (rawSkin.markings !== undefined) {
    const mRes = sanitizeSurfaceMarkings(rawSkin.markings, validSlots);
    warnings.push(...mRes.warnings);
    if (mRes.markings.length) markings = mRes.markings;
  }

  // Optional shapeSpec numeric clamping inside skin.design
  let design = rawSkin.design !== undefined ? structuredClone(rawSkin.design) : undefined;
  if (design && typeof design === "object" && !Array.isArray(design)) {
    const dObj = design as Record<string, unknown>;
    if (dObj.version !== 1) {
      dObj.version = 1;
      warnings.push("Normalized skin.design.version to 1");
    }
    if (dObj.shapeSpec && typeof dObj.shapeSpec === "object" && !Array.isArray(dObj.shapeSpec)) {
      const sp = dObj.shapeSpec as Record<string, unknown>;
      if (typeof sp.roundness === "number") sp.roundness = clamp(sp.roundness, 1.6, 8);
      if (typeof sp.taper === "number") sp.taper = clamp(sp.taper, -0.32, 0.32);
      if (typeof sp.flatBottom === "number") sp.flatBottom = clamp(sp.flatBottom, 0, 0.35);
      if (typeof sp.smooth === "number") sp.smooth = Math.round(clamp(sp.smooth, 0, 3));
      if (sp.lobes && typeof sp.lobes === "object" && !Array.isArray(sp.lobes)) {
        const l = sp.lobes as Record<string, unknown>;
        if (typeof l.count === "number") l.count = Math.round(clamp(l.count, 2, 12));
        if (typeof l.amplitude === "number") l.amplitude = clamp(l.amplitude, 0, 0.24);
      }
      if (Array.isArray(sp.features)) {
        sp.features = sp.features.slice(0, 8).map((feat) => {
          if (!feat || typeof feat !== "object" || Array.isArray(feat)) return feat;
          const f = feat as Record<string, unknown>;
          return {
            angle: typeof f.angle === "number" ? clamp(f.angle, -360, 360) : -90,
            height: typeof f.height === "number" ? clamp(f.height, -0.35, 0.55) : 0.2,
            width: typeof f.width === "number" ? clamp(f.width, 6, 70) : 16,
            ...(f.mirror === true ? { mirror: true } : {}),
          };
        });
      }
    }
  }

  const skinRigConfig = clampNumericMap(rawSkin.rigConfig, rig?.parameters, "skin.rigConfig", warnings);
  const rigConfig = clampNumericMap(rawConfig.rigConfig, rig?.parameters, "rigConfig", warnings);
  const pose = clampNumericMap(rawConfig.pose, rig?.poseParameters, "pose", warnings);

  // Attachment refs
  const attRefs: AttachmentRef[] = [];
  if (Array.isArray(rawConfig.attachments)) {
    const usedRefIds = new Set<string>();
    for (let i = 0; i < rawConfig.attachments.length && attRefs.length < 16; i++) {
      const ref = rawConfig.attachments[i];
      if (!ref || typeof ref !== "object" || Array.isArray(ref)) continue;
      const r = ref as Record<string, unknown>;
      const type = toSlug(r.type ?? r.id, "", 48);
      if (!type) continue;
      let id = toSlug(r.id ?? type, `${type}-${i + 1}`, 48);
      while (usedRefIds.has(id)) id = `${id.slice(0, 42)}-${attRefs.length + 1}`;
      usedRefIds.add(id);

      let color: string | undefined;
      if (r.color !== undefined) {
        const norm = normalizeHex(r.color, "#181a17");
        if (norm.changed) warnings.push(`Normalized attachment.${id}.color`);
        color = norm.hex;
      }
      const params =
        r.parameters && typeof r.parameters === "object" && !Array.isArray(r.parameters)
          ? Object.fromEntries(
              Object.entries(r.parameters as Record<string, unknown>).filter(
                ([, val]) => typeof val === "number" && Number.isFinite(val),
              ),
            ) as Record<string, number>
          : undefined;
      attRefs.push({
        id,
        type,
        version: 1,
        ...(params && Object.keys(params).length ? { parameters: params } : {}),
        ...(color ? { color } : {}),
      });
    }
  }

  const candidateConfig: PetConfig = {
    version: 1,
    skin: {
      version: 1,
      id: skinId,
      name: skinName,
      rig: rigId,
      colors,
      ...(variants ? { variants } : {}),
      ...(surfaceStyle ? { surface: surfaceStyle } : {}),
      ...(Object.keys(skinRigConfig).length ? { rigConfig: skinRigConfig } : {}),
      ...(design !== undefined ? { design } : {}),
      ...(markings ? { markings } : {}),
    },
    rigConfig,
    pose,
    attachments: attRefs,
  };

  const candidateBundle: CreatureBundle = {
    version: 1,
    config: candidateConfig,
    ...(customAttachments.length ? { attachments: customAttachments } : {}),
  };

  if (registry) {
    const resolved = registry.resolveBundle(candidateBundle, { register: false });
    return { bundle: resolved.bundle, warnings };
  }

  return { bundle: candidateBundle, warnings };
}

/**
 * Generate a concise, machine-accurate capability prompt manifest for LLMs authoring
 * custom Mofli creatures, surface markings, accessories, and interactive props in pure JSON.
 */
export function buildAiAuthoringPrompt(registry?: PetRegistry): string {
  const lines: string[] = [
    "# Mofli Pure-JSON Creature Authoring Specification (v1)",
    "",
    "Output a single valid JSON object matching `MofliCreatureBundle`: `{ version: 1, config: PetConfig, attachments?: DeclarativeAttachmentData[] }`.",
    "Never emit JavaScript functions or eval strings; all shapes, markings, accessories, and interactive props are pure validated JSON.",
    "",
  ];

  const rigs = registry?.listRigs() ?? [];
  if (rigs.length > 0) {
    lines.push("## Installed Rigs");
    for (const rig of rigs) {
      lines.push(`- rig: "${rig.id}"`);
      lines.push(`  colors: ${Object.entries(rig.colors).map(([k, v]) => `${k} (default ${v})`).join(", ")}`);
      if (rig.variants) {
        lines.push(
          `  variants: ${Object.entries(rig.variants).map(([k, vals]) => `${k}=[${vals.join("|")}]`).join(", ")}`,
        );
      }
      lines.push(
        `  mounts: ${Object.keys(rig.mounts ?? {}).join(", ")}`,
      );
      if (rig.surfaces) {
        lines.push(`  surfaces: ${Object.keys(rig.surfaces).join(", ")}`);
      }
      lines.push(
        `  rigConfig parameters: ${Object.entries(rig.parameters).map(([k, r]) => `${k}[${r.min}..${r.max}]`).join(", ")}`,
      );
    }
    lines.push("");
  }

  lines.push(
    "## 1. Custom Base Silhouette (`config.skin.design`)",
    "Create brand-new base creatures via `skin.design = { version: 1, motion: 'mellow'|'spry'|'steady'|'classic', shapeSpec: { ... } }`.",
    "- `base`: 'circle' | 'squircle' | 'oval' | 'pear' | 'bean' | 'cloud' | 'onigiri' | 'toast' | 'ghost' | 'star'",
    "- `roundness` [1.6..8], `taper` [-0.32..0.32], `flatBottom` [0..0.35], `smooth` [0..3]",
    "- `lobes`: `{ count: 2..12, amplitude: 0..0.24, phaseDeg?, rangeDeg?: [start, end] }`",
    "- `features` (up to 8): `[{ angle, height: -0.35..0.55, width: 6..70, mirror?: true }]` (0=right, 90=bottom, 180=left, -90=top; `mirror:true` pairs ears/horns symmetrically).",
    "",
    "## 2. Body Multi-Color Gradients & Parametric Surface Materials (`config.skin.surface`)",
    "Upgrade any body beyond flat solid ink via `skin.surface = { gradient?, params? }`:",
    "- `gradient`: `{ kind: 'linear'|'radial', angle?: -360..360, center?: { x, y }, radius?: 0.35..2, stops: [{ offset: 0..1, color: '#RRGGBB' }] }` (2–4 stops; works on BOTH matte SVG/Canvas2D AND 3D GPU materials like fluffy/velvet/clay).",
    "- `params`: `{ detail?: 0..2, fluff?: 0..2, sheen?: 0..2, shading?: 0..2, outlineWidth?: 0..6, outlineColor?: '#RRGGBB' }`.",
    "",
    "## 3. Custom Surface Texture / Markings (`config.skin.markings`)",
    "Up to 8 3D-projected coat markings (`slot: 'body.surface'`, `mode: 'fill'|'stroke'`, `points` in [-1..1]x[-1..1], automatically clipped by silhouette and eyes and shaded by body material).",
    "",
    "## 4. Custom Pure-JSON Accessories, Custom Eyes & Interactive Props (`attachments[]`)",
    "Each item has `{ version: 1, id, name?, mount, slot, space?, defaultColor?, replacesEyes?, eyeRig?, handGuide?, states?, hitArea?, scene: { version: 1, nodes, variables?, channels? } }`.",
    "- Slots (back to front): 'head.behind' < 'stage.desk' < 'body.surface' < 'face.eyes' < 'head.overlay' < 'stage.under-hands' < 'stage.over-hands'.",
    "- Geometry kinds: 'ellipse', 'ellipsoid', 'sphereHull', 'tube', 'cylinder', 'sculpt', 'chain' (2–8 segment tapered flexible bone ribbon `{ kind: 'chain', root, length, segments, width: number|[start,end], angle?, curl?, gravity?, stiffness?, waveAmp?, waveFreq?, wavePhase?, follow?, cap? }`), 'rect', 'polygon', 'roundedPolygon', 'polyline', 'bridge', 'path' (M/L/C/Q/Z; omit Z for open strokes), 'cubic' (closed).",
    "- Units: ALL geometry coordinates AND `stroke-width` are in normalized mount units (~1.0 = body radius). Use `stroke-width` in `0.025..0.08` for crisp outlines (thick stems `0.08..0.16`; never raw SVG pixels like 2..4).",
    "- Vector node styling: supports optional local `gradient: { kind: 'linear'|'radial', angle?, center?, radius?, stops: [{ offset, color, opacity? }] }`, plus `attrs['fill-rule']` (`'nonzero'|'evenodd'`), `attrs['stroke-dasharray']` (mount-unit dash list), and `attrs['stroke-dashoffset']`.",
    "- Color tokens: 'ink', 'paper' (auto-contrast foreground on dark/light body), 'body' (host body color), 'accent' (optional per-instance color override falling back to `defaultColor` or 'paper'), 'none', 'surface-light', 'surface-cream', 'surface-deep', 'surface-blush', 'surface-gold', or arbitrary '#RRGGBB'.",
    "- Scoped clipping: any node may set `clipTo: '<earlierClosedNodeId>'` (and optional `clipOnly: true` on the clip source) to clip interiors cleanly inside sockets, lids, or visor screens.",
    "- Motion presets: `{ kind: 'sway' | 'bounce' | 'spring', ... }`.",
    `- Animation channels: bind numeric OR color node fields via \`channels: [{ path: ['nodes', idx, ...], value }]\` using \`{ time: true }\`, \`{ parameter }\`, \`{ propState: '<id>' }\`, \`{ eyeMood: '${FACE_MOODS.join("'|'")}' }\`, built-in signals \`{ signal: '${SCENE_SIGNAL_NAMES.join("' | '")}' }\`, host-defined custom signals \`{ signal: 'custom.<name>' }\`, operators \`add|sub|mul|div|mod|sin|cos|pow|min|max|abs|clamp|lerp|smoothstep|step\`, and linear-RGB color blending \`{ mixColor: { from, to, t } }\`.`,
    "",
    "## 5. Custom Pure-JSON Eyes (`mount: 'face.eyes'`, `slot: 'face.eyes'`)",
    "Author ANY eye style (anime/cartoon, buttons, stars, heterochromia, cyclops, multi-eye, full-face cyber LED visor, kaomoji line eyes) with zero anatomy assumptions:",
    "- Set `mount: 'face.eyes'`, `slot: 'face.eyes'`, `replacesEyes: true` (automatically suppresses native eyes and stacks cleanly behind glasses on `head.eyes`).",
    "- Topology: use `member: 'both'` to mirror one eye across L/R (`mirrorX: true` default for symmetric lashes; `mirrorX: false` to keep top-left highlights uniform on both eyes), `member: 'left'|'right'` for asymmetric/heterochromia eyes, or omit `member` (with optional `curveZ: -0.32`) for cyclops / multi-eye / full-face LED visors.",
    "- Optional `eyeRig`: `{ autoBlink?: 'squash'|'clip'|'none', autoScale?: boolean, autoTilt?: boolean, pupilRange?: [x, y] }` (`'clip'` closes sclera/curtain cleanly without squashing interior `clipTo` pupils; `'none'` leaves blinking 100% author-driven).",
    "- Optional node `role` (`'always'|'open'|'pupil'|'closed'|'smile'|'heart'`) & `moods: FaceMood[]` enable zero-channel gaze tracking, blinking, smile arcs, and full multi-mood expression switching.",
  );

  const installedParts = registry?.listAttachments() ?? [];
  if (installedParts.length > 0) {
    lines.push(
      "",
      `## Installed Built-In Attachments (${installedParts.length})`,
      installedParts.map((a) => `${a.id}(${a.mount})`).join(", "),
    );
  }

  return lines.join("\n");
}

export interface CreatureSummary {
  /** Compact natural-language description ready to inject into an LLM prompt. */
  text: string;
  /** Structured digest of the creature's current appearance and attachments. */
  structured: {
    id: string;
    name: string;
    rig: string;
    colors: Record<string, string>;
    variants: Record<string, string>;
    surface?: SkinSurfaceStyle;
    design?: unknown;
    rigConfig: Record<string, number>;
    pose: Record<string, number>;
    markings: Array<{ id: string; color: string; mode: string; points: number }>;
    attachments: Array<{ id: string; type: string; mount?: string; color?: string }>;
    customAttachmentIds: string[];
  };
}

export interface CreatureBundlePatch {
  version: 1;
  note?: string;
  skin?: {
    name?: string;
    colors?: Record<string, string>;
    variants?: Record<string, string | null>;
    surface?: {
      gradient?: SurfaceGradient | null;
      params?: Partial<SurfaceParams> | null;
    } | null;
    design?: unknown | null;
    rigConfig?: Record<string, number>;
    markings?: {
      upsert?: SurfaceMark[];
      remove?: string[];
      clear?: boolean;
    };
  };
  rigConfig?: Record<string, number>;
  pose?: Record<string, number>;
  customAttachments?: {
    upsert?: DeclarativeAttachmentData[];
    remove?: string[];
  };
  attachments?: {
    wear?: Array<{
      id?: string;
      type: string;
      color?: string | null;
      parameters?: Record<string, number>;
    }>;
    update?: Array<{
      id?: string;
      type?: string;
      color?: string | null;
      parameters?: Record<string, number>;
    }>;
    unwear?: string[];
    clear?: boolean;
  };
}

export interface ApplyBundlePatchResult {
  bundle: CreatureBundle;
  warnings: string[];
  changed: string[];
}

function toBundle(input: CreatureBundle | PetConfig): CreatureBundle {
  if ("config" in input && input.config) {
    return structuredClone(input);
  }
  return {
    version: 1,
    config: structuredClone(input as PetConfig),
  };
}

/**
 * Produce a compact, token-efficient summary of any Mofli CreatureBundle or PetConfig
 * suitable for multi-turn LLM editing context or inspection UIs.
 */
export function describeCreature(
  input: CreatureBundle | PetConfig,
  registry?: PetRegistry,
): CreatureSummary {
  const bundle = toBundle(input);
  const { config } = bundle;
  const { skin } = config;
  const inlineMap = new Map((bundle.attachments ?? []).map((a) => [a.id, a]));
  const attachments = config.attachments.map((ref) => {
    const mount =
      inlineMap.get(ref.type)?.mount ?? registry?.getAttachment(ref.type)?.mount;
    return {
      id: ref.id,
      type: ref.type,
      ...(mount ? { mount } : {}),
      ...(ref.color ? { color: ref.color } : {}),
    };
  });
  const markings = (skin.markings ?? []).map((m) => ({
    id: m.id,
    color: m.color,
    mode: m.mode ?? "fill",
    points: m.points.length,
  }));
  const mergedRigConfig = { ...(skin.rigConfig ?? {}), ...(config.rigConfig ?? {}) };
  const customAttachmentIds = (bundle.attachments ?? []).map((a) => a.id);

  const lines: string[] = [
    `Creature "${skin.name}" (id=${skin.id}, rig=${skin.rig})`,
    `Colors: ${Object.entries(skin.colors).map(([k, v]) => `${k}=${v}`).join(", ")}`,
    `Variants: ${Object.entries(skin.variants ?? {}).map(([k, v]) => `${k}=${v}`).join(", ") || "default"}`,
  ];
  if (skin.surface?.gradient) {
    const g = skin.surface.gradient;
    lines.push(
      `Body gradient: ${g.kind}${g.kind === "linear" ? `(${g.angle ?? 90}deg)` : `(r=${g.radius ?? 1.05})`} [${g.stops.map((s) => `${s.color}@${s.offset}`).join(" -> ")}]`,
    );
  }
  if (skin.surface?.params && Object.keys(skin.surface.params).length) {
    lines.push(
      `Surface params: ${Object.entries(skin.surface.params).map(([k, v]) => `${k}=${v}`).join(", ")}`,
    );
  }
  if (skin.design && typeof skin.design === "object") {
    const d = skin.design as { shapeSpec?: { base?: string; features?: unknown[]; lobes?: { count?: number } }; motion?: string };
    const bits: string[] = [];
    if (d.shapeSpec?.base) bits.push(`base=${d.shapeSpec.base}`);
    if (d.shapeSpec?.lobes?.count) bits.push(`lobes=${d.shapeSpec.lobes.count}`);
    if (d.shapeSpec?.features?.length) bits.push(`features=${d.shapeSpec.features.length}`);
    if (d.motion) bits.push(`motion=${d.motion}`);
    if (bits.length) lines.push(`Silhouette design: ${bits.join(", ")}`);
  }
  if (Object.keys(mergedRigConfig).length) {
    lines.push(
      `Proportions/config: ${Object.entries(mergedRigConfig).map(([k, v]) => `${k}=${v}`).join(", ")}`,
    );
  }
  if (attachments.length) {
    lines.push(
      `Worn attachments (${attachments.length}): ${attachments.map((a) => `${a.type}${a.mount ? `[${a.mount}]` : ""}${a.color ? `(${a.color})` : ""}`).join(", ")}`,
    );
  } else {
    lines.push("Worn attachments: none");
  }
  if (markings.length) {
    lines.push(
      `Surface markings (${markings.length}): ${markings.map((m) => `${m.id}(${m.mode},${m.color})`).join(", ")}`,
    );
  }
  if (customAttachmentIds.length) {
    lines.push(`Inline custom attachments: ${customAttachmentIds.join(", ")}`);
  }

  return {
    text: lines.join("\n"),
    structured: {
      id: skin.id,
      name: skin.name,
      rig: skin.rig,
      colors: { ...skin.colors },
      variants: { ...(skin.variants ?? {}) },
      ...(skin.surface ? { surface: structuredClone(skin.surface) } : {}),
      ...(skin.design !== undefined ? { design: structuredClone(skin.design) } : {}),
      rigConfig: mergedRigConfig,
      pose: { ...(config.pose ?? {}) },
      markings,
      attachments,
      customAttachmentIds,
    },
  };
}

/**
 * Pure, atomic multi-turn incremental editor for Mofli CreatureBundles.
 * Preserves all untouched contours, markings, surface styling, and attachments,
 * then sanitizes and validates the resulting CreatureBundle against `registry`.
 */
export function applyBundlePatch(
  baseInput: CreatureBundle | PetConfig,
  rawPatch: unknown,
  registry?: PetRegistry,
): ApplyBundlePatchResult {
  if (!rawPatch || typeof rawPatch !== "object" || Array.isArray(rawPatch)) {
    throw new Error("Invalid creature bundle patch");
  }
  const patch = rawPatch as Record<string, unknown>;
  if (patch.version !== undefined && patch.version !== 1) {
    throw new Error("Unsupported creature bundle patch version");
  }

  const next = toBundle(baseInput);
  const changed: string[] = [];
  const warnings: string[] = [];
  const skin = next.config.skin;

  // 1. Skin edits
  if (patch.skin && typeof patch.skin === "object" && !Array.isArray(patch.skin)) {
    const ps = patch.skin as Record<string, unknown>;
    if (typeof ps.name === "string" && ps.name.trim()) {
      skin.name = ps.name.trim().slice(0, 64);
      changed.push("skin.name");
    }
    if (ps.colors && typeof ps.colors === "object" && !Array.isArray(ps.colors)) {
      skin.colors = { ...skin.colors };
      for (const [k, v] of Object.entries(ps.colors as Record<string, unknown>)) {
        if (typeof v === "string") {
          skin.colors[k] = v;
          changed.push(`skin.colors.${k}`);
        }
      }
    }
    if (ps.variants && typeof ps.variants === "object" && !Array.isArray(ps.variants)) {
      const nextV: Record<string, string> = { ...(skin.variants ?? {}) };
      for (const [k, v] of Object.entries(ps.variants as Record<string, unknown>)) {
        if (v === null) {
          delete nextV[k];
          changed.push(`skin.variants.${k}:clear`);
        } else if (typeof v === "string") {
          nextV[k] = v;
          changed.push(`skin.variants.${k}`);
        }
      }
      if (Object.keys(nextV).length) skin.variants = nextV;
      else delete skin.variants;
    }
    if (ps.surface === null) {
      delete skin.surface;
      changed.push("skin.surface:clear");
    } else if (ps.surface && typeof ps.surface === "object" && !Array.isArray(ps.surface)) {
      const pSurf = ps.surface as Record<string, unknown>;
      const merged: Record<string, unknown> = {
        ...(structuredClone(skin.surface ?? {}) as Record<string, unknown>),
      };
      if ("gradient" in pSurf) {
        if (pSurf.gradient === null) {
          delete merged.gradient;
          changed.push("skin.surface.gradient:clear");
        } else {
          merged.gradient = pSurf.gradient;
          changed.push("skin.surface.gradient");
        }
      }
      if ("params" in pSurf) {
        if (pSurf.params === null) {
          delete merged.params;
          changed.push("skin.surface.params:clear");
        } else if (pSurf.params && typeof pSurf.params === "object" && !Array.isArray(pSurf.params)) {
          const prevP = (merged.params && typeof merged.params === "object"
            ? { ...(merged.params as Record<string, unknown>) }
            : {}) as Record<string, unknown>;
          for (const [pk, pv] of Object.entries(pSurf.params as Record<string, unknown>)) {
            if (pv === null) delete prevP[pk];
            else prevP[pk] = pv;
          }
          merged.params = prevP;
          changed.push("skin.surface.params");
        }
      }
      if (Object.keys(merged).length) {
        skin.surface = merged as SkinSurfaceStyle;
      } else {
        delete skin.surface;
      }
    }
    if ("design" in ps) {
      if (ps.design === null) {
        delete skin.design;
        changed.push("skin.design:clear");
      } else if (ps.design !== undefined) {
        skin.design = structuredClone(ps.design);
        changed.push("skin.design");
      }
    }
    if (ps.rigConfig && typeof ps.rigConfig === "object" && !Array.isArray(ps.rigConfig)) {
      skin.rigConfig = { ...(skin.rigConfig ?? {}) };
      for (const [k, v] of Object.entries(ps.rigConfig as Record<string, unknown>)) {
        if (typeof v === "number" && Number.isFinite(v)) {
          skin.rigConfig[k] = v;
          changed.push(`skin.rigConfig.${k}`);
        }
      }
    }
    if (ps.markings && typeof ps.markings === "object" && !Array.isArray(ps.markings)) {
      const pm = ps.markings as { upsert?: unknown[]; remove?: unknown[]; clear?: boolean };
      let list: unknown[] = pm.clear ? [] : [...(skin.markings ?? [])];
      if (pm.clear) changed.push("skin.markings:clear");
      if (Array.isArray(pm.remove) && pm.remove.length) {
        const drop = new Set(pm.remove.map(String));
        list = list.filter((m) => !drop.has(String((m as { id?: string })?.id ?? "")));
        changed.push(`skin.markings:remove(${pm.remove.length})`);
      }
      if (Array.isArray(pm.upsert)) {
        for (const item of pm.upsert) {
          if (!item || typeof item !== "object" || Array.isArray(item)) continue;
          const id = String((item as { id?: string }).id ?? "");
          const idx = id ? list.findIndex((m) => (m as { id?: string })?.id === id) : -1;
          if (idx >= 0) list[idx] = item;
          else list.push(item);
          changed.push(`skin.markings:upsert:${id || "item"}`);
        }
      }
      if (list.length) skin.markings = list as SurfaceMark[];
      else delete skin.markings;
    }
  }

  // 2. Top-level rigConfig & pose deltas
  if (patch.rigConfig && typeof patch.rigConfig === "object" && !Array.isArray(patch.rigConfig)) {
    next.config.rigConfig = { ...next.config.rigConfig };
    for (const [k, v] of Object.entries(patch.rigConfig as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v)) {
        next.config.rigConfig[k] = v;
        changed.push(`rigConfig.${k}`);
      }
    }
  }
  if (patch.pose && typeof patch.pose === "object" && !Array.isArray(patch.pose)) {
    next.config.pose = { ...next.config.pose };
    for (const [k, v] of Object.entries(patch.pose as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v)) {
        next.config.pose[k] = v;
        changed.push(`pose.${k}`);
      }
    }
  }

  // 3. Inline pure-JSON custom attachments
  if (
    patch.customAttachments &&
    typeof patch.customAttachments === "object" &&
    !Array.isArray(patch.customAttachments)
  ) {
    const pca = patch.customAttachments as { upsert?: unknown[]; remove?: unknown[] };
    let customList: DeclarativeAttachmentData[] = [...(next.attachments ?? [])];
    if (Array.isArray(pca.remove) && pca.remove.length) {
      const drop = new Set(pca.remove.map(String));
      customList = customList.filter((a) => !drop.has(a.id));
      next.config.attachments = next.config.attachments.filter((r) => !drop.has(r.type));
      changed.push(`customAttachments:remove(${pca.remove.length})`);
    }
    if (Array.isArray(pca.upsert)) {
      for (const rawAtt of pca.upsert) {
        const sRes = sanitizeDeclarativeAttachment(rawAtt);
        warnings.push(...sRes.warnings);
        const att = sRes.attachment;
        const idx = customList.findIndex((a) => a.id === att.id);
        if (idx >= 0) customList[idx] = att;
        else customList.push(att);
        changed.push(`customAttachments:upsert:${att.id}`);
      }
    }
    if (customList.length) next.attachments = customList;
    else delete next.attachments;
  }

  // 4. Worn attachment references (wear / update / unwear / clear)
  if (
    patch.attachments &&
    typeof patch.attachments === "object" &&
    !Array.isArray(patch.attachments)
  ) {
    const pa = patch.attachments as {
      wear?: unknown[];
      update?: unknown[];
      unwear?: unknown[];
      clear?: boolean;
    };
    const inlineMap = new Map((next.attachments ?? []).map((a) => [a.id, a]));
    const mountOf = (type: string) =>
      inlineMap.get(type)?.mount ?? registry?.getAttachment(type)?.mount;

    let refs: AttachmentRef[] = pa.clear ? [] : [...next.config.attachments];
    if (pa.clear) changed.push("attachments:clear");

    if (Array.isArray(pa.unwear) && pa.unwear.length) {
      const targets = new Set(pa.unwear.map(String));
      const before = refs.length;
      refs = refs.filter(
        (r) => !targets.has(r.id) && !targets.has(r.type) && !targets.has(mountOf(r.type) ?? ""),
      );
      if (refs.length !== before) changed.push(`attachments:unwear(${before - refs.length})`);
    }

    if (Array.isArray(pa.update)) {
      for (const item of pa.update) {
        if (!item || typeof item !== "object" || Array.isArray(item)) continue;
        const u = item as Record<string, unknown>;
        const target = refs.find(
          (r) =>
            (typeof u.id === "string" && r.id === u.id) ||
            (typeof u.type === "string" && r.type === u.type),
        );
        if (!target) {
          warnings.push(`Patch update target not currently worn: ${String(u.id ?? u.type ?? "")}`);
          continue;
        }
        if ("color" in u) {
          if (u.color === null) delete target.color;
          else if (typeof u.color === "string") target.color = u.color;
        }
        if (u.parameters && typeof u.parameters === "object" && !Array.isArray(u.parameters)) {
          target.parameters = {
            ...(target.parameters ?? {}),
            ...(u.parameters as Record<string, number>),
          };
        }
        changed.push(`attachments:update:${target.type}`);
      }
    }

    if (Array.isArray(pa.wear)) {
      for (const item of pa.wear) {
        if (!item || typeof item !== "object" || Array.isArray(item)) continue;
        const w = item as Record<string, unknown>;
        const type = toSlug(w.type ?? w.id, "", 48);
        if (!type) continue;
        const mount = mountOf(type);
        // Replace existing attachment on the same exclusive mount (except stackable body.pattern / head.forehead)
        const stackable = mount === "body.pattern";
        if (mount && !stackable) {
          refs = refs.filter((r) => mountOf(r.type) !== mount);
        } else {
          refs = refs.filter((r) => r.type !== type);
        }
        const ref: AttachmentRef = {
          id: toSlug(w.id ?? type, type, 48),
          type,
          version: 1,
          ...(typeof w.color === "string" ? { color: w.color } : {}),
          ...(w.parameters && typeof w.parameters === "object" && !Array.isArray(w.parameters)
            ? { parameters: w.parameters as Record<string, number> }
            : {}),
        };
        refs.push(ref);
        changed.push(`attachments:wear:${type}`);
      }
    }

    next.config.attachments = refs;
  }

  const sanitized = sanitizeCreatureBundle(next, registry);
  return {
    bundle: sanitized.bundle,
    warnings: [...warnings, ...sanitized.warnings],
    changed,
  };
}

/**
 * Build a concise multi-turn AI editing prompt containing the creature's current digest
 * and the exact `MofliCreatureBundlePatch` delta contract so an LLM only outputs changed fields.
 */
export function buildAiPatchPrompt(
  base: CreatureBundle | PetConfig,
  registry?: PetRegistry,
): string {
  const summary = describeCreature(base, registry);
  const installed = registry?.listAttachments() ?? [];
  const lines: string[] = [
    "# Mofli Incremental Creature Patch Protocol (v1)",
    "",
    "Output ONLY a minimal valid JSON object matching `MofliCreatureBundlePatch` (`{ version: 1, ... }`).",
    "Omit untouched fields — all omitted contours, markings, surface settings, and attachments are preserved automatically.",
    "Use `null` explicitly only when clearing a field (e.g. `skin.surface.gradient: null` or `skin.design: null`).",
    "",
    "## Current Creature State",
    summary.text,
    "",
    "## Patch Shape",
    "- `skin.name`, `skin.colors.{body,paper}`, `skin.variants.{material,eyes,hands,temperament}`",
    "- `skin.surface.gradient`: `{ kind:'linear'|'radial', angle?, center?, radius?, stops:[{offset,color}] }` or `null`",
    "- `skin.surface.params`: `{ detail?, fluff?, sheen?, shading?, outlineWidth?, outlineColor? }` (0..2 / 0..6) or `null`",
    "- `skin.design`: replace silhouette `shapeSpec` or `null` to reset",
    "- `skin.markings`: `{ upsert?: SurfaceMark[], remove?: string[], clear?: boolean }`",
    "- `rigConfig` / `pose`: numeric parameter deltas (e.g. `bodyWidth`, `bodyHeight`, `expression`)",
    "- `customAttachments`: `{ upsert?: DeclarativeAttachmentData[], remove?: string[] }` (supports `mount:'face.eyes'` custom eyes, accessories & props)",
    "- `attachments`: `{ wear?: [{type,color?,parameters?}], update?: [{type,color?,parameters?}], unwear?: [id|type|mount], clear?: boolean }`",
  ];
  if (installed.length > 0) {
    lines.push(
      "",
      `## Available Built-In Attachments (${installed.length})`,
      installed.map((a) => `${a.id}(${a.mount})`).join(", "),
    );
  }
  return lines.join("\n");
}
