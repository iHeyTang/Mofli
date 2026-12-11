import type { PetConfig, RigConfig, RigPose, Skin, SurfaceMark } from "@mofli/core";
import { bloubSkin } from "./skins/bloub/index.js";
import { doughSkin } from "./skins/mofli-dough/index.js";
import { beanSkin } from "./skins/mofli-bean/index.js";
import { stoneSkin } from "./skins/mofli-stone/index.js";
import {
  validateBloubDesign,
  type BloubContourSpec,
} from "./rigs/bloub/index.js";
import { parts } from "./accessories/index.js";

export interface CharacterPresetDesign {
  version: 1;
  motion: "mellow" | "spry" | "steady" | "classic";
  shapeSpec: BloubContourSpec;
}

export interface CharacterPreset {
  id: string;
  name: string;
  skinId: string;
  /** Curated skin color overrides for this preset (e.g. `{ body: "#a87654" }`). */
  colors?: Record<string, string>;
  /** Curated skin variant overrides for this preset (e.g. `{ material: "fluffy" }`). */
  variants?: Record<string, string>;
  /** Optional declarative base contour design compiled into a smooth 64-sample silhouette. */
  design?: CharacterPresetDesign;
  /** Optional 3D-projected surface markings clipped cleanly inside the body silhouette. */
  markings?: readonly SurfaceMark[];
  rigConfig?: RigConfig;
  pose?: RigPose;
  attachments: readonly {
    id: string;
    type: string;
    parameters?: Record<string, number>;
    color?: string;
  }[];
}

/** @deprecated Use {@link CharacterPreset}. */
export type MonochromePreset = CharacterPreset;

const baseSkins: readonly Skin[] = [
  doughSkin,
  beanSkin,
  stoneSkin,
  bloubSkin,
];

const skinById = new Map(baseSkins.map((s) => [s.id, s]));

const CURATED_BODY_COLORS = [
  "#20231f",
  "#6e7b8a",
  "#a87654",
  "#d85c5c",
  "#e0824a",
  "#dfa547",
  "#4ab370",
  "#3caea6",
  "#4492d6",
  "#556ec7",
  "#8c6cc9",
  "#db6795",
] as const;

const CURATED_MATERIALS = [
  "fluffy",
  "felt",
  "velvet",
  "clay",
  "vinyl",
  "ceramic",
  "paper",
  "matte",
] as const;

export const characterPresets: readonly CharacterPreset[] = [
  {
    id: "cloud-boba",
    name: "Cloud Boba",
    skinId: "bloub-reference",
    colors: { body: "#7cb8f7", paper: "#f8fafc" },
    variants: { material: "fluffy", eyes: "solid", hands: "paws" },
    rigConfig: {
      shape: -1,
      customFace: 1,
      eyeWidth: 0.16,
      eyeHeight: 0.22,
      eyeSpacing: 24,
      faceYaw: 0,
      facePitch: -2,
      faceRoll: 0,
    },
    design: {
      version: 1,
      motion: "mellow",
      shapeSpec: { base: "cloud" },
    },
    attachments: [
      { id: "star-halo", type: "star-halo" },
      { id: "prop-boba", type: "prop-boba" },
    ],
  },
  {
    id: "onigiri",
    name: "Onigiri",
    skinId: "bloub-reference",
    colors: { body: "#ebe7dc", paper: "#1f2320" },
    variants: { material: "felt", eyes: "solid" },
    rigConfig: {
      shape: -1,
      customFace: 1,
      eyeWidth: 0.15,
      eyeHeight: 0.21,
      eyeSpacing: 22,
      faceYaw: 0,
      facePitch: -2,
      faceRoll: 0,
    },
    design: {
      version: 1,
      motion: "steady",
      shapeSpec: { base: "onigiri" },
    },
    markings: [
      {
        id: "nori",
        slot: "body.surface",
        mode: "fill",
        color: "#1b2622",
        opacity: 0.96,
        points: [
          { x: -0.34, y: 0.34 },
          { x: 0.34, y: 0.34 },
          { x: 0.42, y: 0.96 },
          { x: -0.42, y: 0.96 },
        ],
      },
    ],
    attachments: [],
  },
  {
    id: "cozy-toast",
    name: "Cozy Toast",
    skinId: "bloub-reference",
    colors: { body: "#d99b66", paper: "#fffbeb" },
    variants: { material: "felt", eyes: "solid", hands: "paws" },
    rigConfig: {
      shape: -1,
      customFace: 1,
      eyeWidth: 0.16,
      eyeHeight: 0.22,
      eyeSpacing: 24,
      faceYaw: 0,
      facePitch: -2,
      faceRoll: 0,
    },
    design: {
      version: 1,
      motion: "mellow",
      shapeSpec: { base: "toast" },
    },
    markings: [
      {
        id: "butter",
        slot: "body.surface",
        mode: "fill",
        color: "#fde68a",
        opacity: 0.94,
        points: [
          { x: -0.22, y: -0.56 },
          { x: 0.22, y: -0.56 },
          { x: 0.22, y: -0.24 },
          { x: -0.22, y: -0.24 },
        ],
      },
    ],
    attachments: [{ id: "prop-magic-wand", type: "prop-magic-wand" }],
  },
  {
    id: "little-ghost",
    name: "Little Ghost",
    skinId: "bloub-reference",
    colors: { body: "#6c72f5", paper: "#f5f3ff" },
    variants: { material: "velvet", eyes: "socket" },
    rigConfig: {
      shape: -1,
      customFace: 1,
      eyeWidth: 0.22,
      eyeHeight: 0.4,
      eyeSpacing: 22,
      faceYaw: 0,
      facePitch: -2,
      faceRoll: 0,
    },
    design: {
      version: 1,
      motion: "spry",
      shapeSpec: { base: "ghost" },
    },
    attachments: [],
  },
  {
    id: "cat-mochi",
    name: "Cat Mochi",
    skinId: "bloub-reference",
    colors: { body: "#20231f", paper: "#fafafa" },
    variants: { material: "fluffy", eyes: "solid" },
    rigConfig: {
      shape: -1,
      customFace: 1,
      eyeWidth: 0.16,
      eyeHeight: 0.22,
      eyeSpacing: 25,
      faceYaw: 0,
      facePitch: -2,
      faceRoll: 0,
    },
    design: {
      version: 1,
      motion: "spry",
      shapeSpec: {
        base: "oval",
        flatBottom: 0.14,
        smooth: 0,
        features: [{ angle: -54, height: 0.44, width: 10, mirror: true }],
      },
    },
    attachments: [],
  },
  {
    id: "plush-star",
    name: "Plush Star",
    skinId: "bloub-reference",
    colors: { body: "#f0a326", paper: "#fffbeb" },
    variants: { material: "fluffy", eyes: "solid" },
    rigConfig: {
      shape: -1,
      customFace: 1,
      eyeWidth: 0.16,
      eyeHeight: 0.22,
      eyeSpacing: 22,
      faceYaw: 0,
      facePitch: -2,
      faceRoll: 0,
    },
    design: {
      version: 1,
      motion: "spry",
      shapeSpec: { base: "star" },
    },
    attachments: [],
  },
  {
    id: "gentleman",
    name: "Gentleman",
    skinId: "mofli-dough",
    colors: { body: "#20231f" },
    variants: { material: "velvet" },
    attachments: [
      { id: "hat", type: "hat" },
      { id: "monocle", type: "monocle" },
      { id: "mustache", type: "mustache" },
      { id: "bow", type: "bow" },
    ],
  },
  {
    id: "scholar",
    name: "Scholar",
    skinId: "mofli-stone",
    colors: { body: "#6e7b8a" },
    variants: { material: "paper" },
    attachments: [
      { id: "square-glasses", type: "square-glasses", parameters: { size: 1.12 } },
      { id: "necktie", type: "necktie" },
    ],
  },
  {
    id: "artist",
    name: "Artist",
    skinId: "mofli-bean",
    colors: { body: "#a87654" },
    variants: { material: "felt" },
    attachments: [
      { id: "beret", type: "beret" },
      { id: "round-glasses", type: "round-glasses" },
      { id: "scarf", type: "scarf" },
    ],
  },
  {
    id: "cool",
    name: "Cool",
    skinId: "mofli-dough",
    colors: { body: "#556ec7" },
    variants: { material: "vinyl" },
    attachments: [
      { id: "sunglasses", type: "sunglasses" },
      { id: "bow", type: "bow" },
    ],
  },
  {
    id: "royal",
    name: "Royal",
    skinId: "mofli-stone",
    colors: { body: "#dfa547" },
    variants: { material: "velvet" },
    attachments: [
      { id: "crown", type: "crown" },
      { id: "monocle", type: "monocle", parameters: { size: 1.12 } },
    ],
  },
  {
    id: "sprout",
    name: "Sprout",
    skinId: "mofli-dough",
    colors: { body: "#4ab370" },
    variants: { material: "clay" },
    attachments: [
      { id: "sprout", type: "sprout" },
      { id: "round-glasses", type: "round-glasses" },
    ],
  },
  {
    id: "angel",
    name: "Halo",
    skinId: "mofli-bean",
    colors: { body: "#4492d6" },
    variants: { material: "ceramic" },
    attachments: [{ id: "halo", type: "halo" }],
  },
  {
    id: "dapper-cat",
    name: "Dapper Cat",
    skinId: "mofli-dough",
    colors: { body: "#20231f" },
    variants: { material: "fluffy" },
    attachments: [
      { id: "cat-ears", type: "cat-ears" },
      { id: "hat", type: "hat" },
      { id: "monocle", type: "monocle" },
      { id: "bow", type: "bow" },
    ],
  },
  {
    id: "bunny",
    name: "Bunny",
    skinId: "mofli-dough",
    colors: { body: "#db6795" },
    variants: { material: "fluffy" },
    attachments: [
      { id: "belly-patch", type: "belly-patch" },
      { id: "bunny-ears", type: "bunny-ears" },
      { id: "bow", type: "bow" },
    ],
  },
  {
    id: "puppy",
    name: "Puppy",
    skinId: "mofli-stone",
    colors: { body: "#a87654" },
    variants: { material: "felt" },
    attachments: [
      { id: "belly-patch", type: "belly-patch" },
      { id: "floppy-ears", type: "floppy-ears" },
      { id: "scarf", type: "scarf" },
    ],
  },
  {
    id: "wizard",
    name: "Wizard",
    skinId: "mofli-dough",
    colors: { body: "#8c6cc9" },
    variants: { material: "velvet" },
    attachments: [
      { id: "witch-hat", type: "witch-hat" },
      { id: "forehead-crescent", type: "forehead-crescent" },
      { id: "round-glasses", type: "round-glasses" },
      { id: "cape-collar", type: "cape-collar" },
      { id: "orbit-stars", type: "orbit-stars" },
    ],
  },
  {
    id: "dj",
    name: "DJ",
    skinId: "mofli-bean",
    colors: { body: "#3caea6" },
    variants: { material: "vinyl" },
    attachments: [
      { id: "headphones", type: "headphones" },
      { id: "sunglasses", type: "sunglasses" },
      { id: "music-notes", type: "music-notes" },
    ],
  },
  {
    id: "imp",
    name: "Little Imp",
    skinId: "mofli-dough",
    colors: { body: "#d85c5c" },
    variants: { material: "clay" },
    attachments: [
      { id: "devil-horns", type: "devil-horns" },
      { id: "cheek-blush", type: "cheek-blush" },
      { id: "cape-collar", type: "cape-collar" },
    ],
  },
  {
    id: "cherub",
    name: "Cherub",
    skinId: "mofli-dough",
    colors: { body: "#4492d6" },
    variants: { material: "fluffy" },
    attachments: [
      { id: "halo", type: "halo" },
      { id: "angel-wings", type: "angel-wings" },
      { id: "orbit-stars", type: "orbit-stars" },
    ],
  },
  {
    id: "pirate",
    name: "Pirate",
    skinId: "mofli-stone",
    colors: { body: "#6e7b8a" },
    variants: { material: "paper" },
    attachments: [
      { id: "eye-patch", type: "eye-patch" },
      { id: "band-aid", type: "band-aid" },
      { id: "scarf", type: "scarf" },
    ],
  },
  {
    id: "chef",
    name: "Chef",
    skinId: "mofli-dough",
    colors: { body: "#e0824a" },
    variants: { material: "ceramic" },
    attachments: [
      { id: "chef-hat", type: "chef-hat" },
      { id: "mustache", type: "mustache" },
      { id: "bow", type: "bow" },
    ],
  },
  {
    id: "baby",
    name: "Baby Mochi",
    skinId: "mofli-dough",
    colors: { body: "#dfa547" },
    variants: { material: "felt" },
    attachments: [
      { id: "bear-ears", type: "bear-ears" },
      { id: "soft-blush", type: "soft-blush" },
      { id: "pacifier", type: "pacifier" },
      { id: "bell-collar", type: "bell-collar" },
    ],
  },
  {
    id: "kitsune",
    name: "Kitsune",
    skinId: "mofli-bean",
    colors: { body: "#e0824a" },
    variants: { material: "fluffy" },
    attachments: [
      { id: "belly-patch", type: "belly-patch" },
      { id: "fox-ears", type: "fox-ears" },
      { id: "forehead-star", type: "forehead-star" },
      { id: "whiskers", type: "whiskers" },
      { id: "bell-collar", type: "bell-collar" },
      { id: "orbit-stars", type: "orbit-stars" },
    ],
  },
];

/** @deprecated Use {@link characterPresets}. */
export const monochromePresets: readonly CharacterPreset[] = characterPresets;

export function createCharacterPetConfig(preset: CharacterPreset): PetConfig {
  const baseSkin = skinById.get(preset.skinId);
  if (!baseSkin) throw new Error(`Unknown character skin: ${preset.skinId}`);
  const skin: Skin = structuredClone(baseSkin);
  if (preset.colors) {
    skin.colors = { ...skin.colors, ...preset.colors };
  }
  if (preset.variants) {
    skin.variants = { ...(skin.variants ?? {}), ...preset.variants };
  }
  if (preset.design) {
    skin.id = `preset-${preset.id}`;
    skin.name = preset.name;
    skin.design = validateBloubDesign(preset.design);
    if (skin.rigConfig?.shape !== undefined) {
      skin.rigConfig = { ...skin.rigConfig, shape: -1 };
    }
  }
  if (preset.markings) {
    skin.markings = structuredClone(preset.markings) as SurfaceMark[];
  }
  return {
    version: 1,
    skin,
    rigConfig: {
      ...(skin.rigConfig ?? {}),
      ...(preset.design ? { shape: -1 } : {}),
      ...(preset.rigConfig ?? {}),
    },
    pose: { state: 0, expression: -1, ...(preset.pose ?? {}) },
    attachments: preset.attachments.map((a) => ({
      id: a.id,
      type: a.type,
      version: 1 as const,
      ...(a.parameters ? { parameters: { ...a.parameters } } : {}),
      ...(a.color ? { color: a.color } : {}),
    })),
  };
}

/** @deprecated Use {@link createCharacterPetConfig}. */
export const createMonochromePetConfig = createCharacterPetConfig;

function nextSeed(state: { value: number }) {
  state.value = (Math.imul(state.value, 1664525) + 1013904223) >>> 0;
  return state.value / 0x100000000;
}

const mountOrder = [
  { mount: "body.pattern", chance: 0.34 },
  { mount: "head.sides", chance: 0.5 },
  { mount: "head.crown", chance: 0.62 },
  { mount: "head.forehead", chance: 0.26 },
  { mount: "head.eyes", chance: 0.65 },
  { mount: "head.cheeks", chance: 0.38 },
  { mount: "head.mouth", chance: 0.3 },
  { mount: "head.lower.front", chance: 0.62 },
  { mount: "character.orbit", chance: 0.34 },
] as const;

/** Generate a valid, non-conflicting set of 2D accessories. */
export function generateMonochromeAttachments(
  options: {
    seed?: number;
    supportedMounts?: readonly string[];
    excludeSignature?: string;
  } = {},
): PetConfig["attachments"] {
  const rng = {
    value:
      options.seed !== undefined
        ? options.seed >>> 0
        : Math.floor(Math.random() * 0xffffffff) >>> 0,
  };
  const allowed = options.supportedMounts
    ? new Set(options.supportedMounts)
    : null;
  const groups = mountOrder
    .filter(({ mount }) => !allowed || allowed.has(mount))
    .map(({ mount, chance }) => ({
      mount,
      chance,
      items: parts.filter((p) => p.attachment.mount === mount),
    }))
    .filter((g) => g.items.length > 0);
  if (!groups.length) return [];

  for (let attempt = 0; attempt < 8; attempt++) {
    const picked: PetConfig["attachments"] = [];
    for (const group of groups) {
      if (nextSeed(rng) < group.chance) {
        const chosen =
          group.items[Math.floor(nextSeed(rng) * group.items.length)]!;
        picked.push({
          id: chosen.attachment.id,
          type: chosen.attachment.id,
          version: 1,
        });
      }
    }
    if (!picked.length) {
      const group = groups[Math.floor(nextSeed(rng) * groups.length)]!;
      const chosen =
        group.items[Math.floor(nextSeed(rng) * group.items.length)]!;
      picked.push({
        id: chosen.attachment.id,
        type: chosen.attachment.id,
        version: 1,
      });
    }
    const sig = picked.map((a) => a.type).join(",");
    if (!options.excludeSignature || sig !== options.excludeSignature)
      return picked;
  }
  const fallback = groups[0]!.items[0]!;
  return [{ id: fallback.attachment.id, type: fallback.attachment.id, version: 1 }];
}

/** Generate a complete styled 2D PetConfig with curated color, material, and accessories in natural idle pose. */
export function generateCharacterPetConfig(
  options: { seed?: number; skinId?: string } = {},
): PetConfig {
  const rng = {
    value:
      options.seed !== undefined
        ? options.seed >>> 0
        : Math.floor(Math.random() * 0xffffffff) >>> 0,
  };
  const baseSkin =
    (options.skinId ? skinById.get(options.skinId) : undefined) ??
    baseSkins[Math.floor(nextSeed(rng) * baseSkins.length)]!;
  const bodyColor =
    CURATED_BODY_COLORS[Math.floor(nextSeed(rng) * CURATED_BODY_COLORS.length)]!;
  const material =
    CURATED_MATERIALS[Math.floor(nextSeed(rng) * CURATED_MATERIALS.length)]!;
  const skin: Skin = structuredClone(baseSkin);
  skin.colors = { ...skin.colors, body: bodyColor };
  skin.variants = { ...(skin.variants ?? {}), material };
  const attachments = generateMonochromeAttachments({
    seed: Math.floor(nextSeed(rng) * 0xffffffff),
  });
  return {
    version: 1,
    skin,
    rigConfig: structuredClone(skin.rigConfig ?? {}),
    pose: { state: 0, expression: -1 },
    attachments,
  };
}

/** @deprecated Use {@link generateCharacterPetConfig}. */
export const generateMonochromePetConfig = generateCharacterPetConfig;
