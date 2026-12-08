import type { PetConfig, RigConfig, RigPose, Skin } from "@mofli/core";
import { bloubSkin } from "./skins/bloub/index.js";
import { doughSkin } from "./skins/mofli-dough/index.js";
import { beanSkin } from "./skins/mofli-bean/index.js";
import { stoneSkin } from "./skins/mofli-stone/index.js";
import { parts } from "./accessories/index.js";

export interface MonochromePreset {
  id: string;
  name: string;
  skinId: string;
  rigConfig?: RigConfig;
  pose?: RigPose;
  attachments: readonly {
    id: string;
    type: string;
    parameters?: Record<string, number>;
  }[];
}

const monochromeSkins: readonly Skin[] = [
  doughSkin,
  beanSkin,
  stoneSkin,
  bloubSkin,
];

const skinById = new Map(monochromeSkins.map((s) => [s.id, s]));

export const monochromePresets: readonly MonochromePreset[] = [
  {
    id: "gentleman",
    name: "Gentleman",
    skinId: "mofli-dough",
    pose: { state: 0, expression: 12 },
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
    pose: { state: 0, expression: 1 },
    attachments: [
      { id: "square-glasses", type: "square-glasses", parameters: { size: 1.12 } },
      { id: "necktie", type: "necktie" },
    ],
  },
  {
    id: "artist",
    name: "Artist",
    skinId: "mofli-bean",
    pose: { state: 0, expression: 11 },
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
    pose: { state: 0, expression: 12 },
    attachments: [
      { id: "sunglasses", type: "sunglasses" },
      { id: "bow", type: "bow" },
    ],
  },
  {
    id: "royal",
    name: "Royal",
    skinId: "mofli-stone",
    pose: { state: 0, expression: 4 },
    attachments: [
      { id: "crown", type: "crown" },
      { id: "monocle", type: "monocle", parameters: { size: 1.12 } },
    ],
  },
  {
    id: "sprout",
    name: "Sprout",
    skinId: "mofli-dough",
    pose: { state: 0, expression: 4 },
    attachments: [
      { id: "sprout", type: "sprout" },
      { id: "round-glasses", type: "round-glasses" },
    ],
  },
  {
    id: "angel",
    name: "Halo",
    skinId: "mofli-bean",
    pose: { state: 0, expression: 0 },
    attachments: [{ id: "halo", type: "halo" }],
  },
  {
    id: "dapper-cat",
    name: "Dapper Cat",
    skinId: "mofli-dough",
    pose: { state: 0, expression: 12 },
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
    pose: { state: 0, expression: 4 },
    attachments: [
      { id: "bunny-ears", type: "bunny-ears" },
      { id: "bow", type: "bow" },
    ],
  },
  {
    id: "puppy",
    name: "Puppy",
    skinId: "mofli-stone",
    pose: { state: 0, expression: 0 },
    attachments: [
      { id: "floppy-ears", type: "floppy-ears" },
      { id: "scarf", type: "scarf" },
    ],
  },
  {
    id: "wizard",
    name: "Wizard",
    skinId: "mofli-dough",
    pose: { state: 0, expression: 11 },
    attachments: [
      { id: "witch-hat", type: "witch-hat" },
      { id: "round-glasses", type: "round-glasses" },
      { id: "cape-collar", type: "cape-collar" },
      { id: "orbit-stars", type: "orbit-stars" },
    ],
  },
  {
    id: "dj",
    name: "DJ",
    skinId: "mofli-bean",
    pose: { state: 0, expression: 3 },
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
    pose: { state: 0, expression: 12 },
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
    pose: { state: 0, expression: 4 },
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
    pose: { state: 0, expression: 12 },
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
    pose: { state: 0, expression: 4 },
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
    pose: { state: 0, expression: 0 },
    attachments: [
      { id: "bear-ears", type: "bear-ears" },
      { id: "cheek-blush", type: "cheek-blush" },
      { id: "pacifier", type: "pacifier" },
      { id: "bell-collar", type: "bell-collar" },
    ],
  },
  {
    id: "kitsune",
    name: "Kitsune",
    skinId: "mofli-bean",
    pose: { state: 0, expression: 11 },
    attachments: [
      { id: "fox-ears", type: "fox-ears" },
      { id: "forehead-star", type: "forehead-star" },
      { id: "whiskers", type: "whiskers" },
      { id: "bell-collar", type: "bell-collar" },
      { id: "orbit-stars", type: "orbit-stars" },
    ],
  },
];

export function createMonochromePetConfig(preset: MonochromePreset): PetConfig {
  const skin = skinById.get(preset.skinId);
  if (!skin) throw new Error(`Unknown monochrome skin: ${preset.skinId}`);
  return {
    version: 1,
    skin: structuredClone(skin),
    rigConfig: { ...(skin.rigConfig ?? {}), ...(preset.rigConfig ?? {}) },
    pose: { state: 0, ...(preset.pose ?? {}) },
    attachments: preset.attachments.map((a) => ({
      id: a.id,
      type: a.type,
      version: 1 as const,
      ...(a.parameters ? { parameters: { ...a.parameters } } : {}),
    })),
  };
}

function nextSeed(state: { value: number }) {
  state.value = (Math.imul(state.value, 1664525) + 1013904223) >>> 0;
  return state.value / 0x100000000;
}

const mountOrder = [
  { mount: "head.sides", chance: 0.5 },
  { mount: "head.crown", chance: 0.62 },
  { mount: "head.forehead", chance: 0.26 },
  { mount: "head.eyes", chance: 0.65 },
  { mount: "head.cheeks", chance: 0.38 },
  { mount: "head.mouth", chance: 0.3 },
  { mount: "head.lower.front", chance: 0.62 },
  { mount: "character.orbit", chance: 0.34 },
] as const;

/** Generate a valid, non-conflicting set of monochrome 2D accessories. */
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

/** Generate a complete monochrome 2D PetConfig with skin, expression and accessories. */
export function generateMonochromePetConfig(
  options: { seed?: number; skinId?: string } = {},
): PetConfig {
  const rng = {
    value:
      options.seed !== undefined
        ? options.seed >>> 0
        : Math.floor(Math.random() * 0xffffffff) >>> 0,
  };
  const skin =
    (options.skinId ? skinById.get(options.skinId) : undefined) ??
    monochromeSkins[Math.floor(nextSeed(rng) * monochromeSkins.length)]!;
  const expressionPool = [-1, 0, 1, 4, 11, 12];
  const expression =
    expressionPool[Math.floor(nextSeed(rng) * expressionPool.length)]!;
  const attachments = generateMonochromeAttachments({
    seed: Math.floor(nextSeed(rng) * 0xffffffff),
  });
  return {
    version: 1,
    skin: structuredClone(skin),
    rigConfig: structuredClone(skin.rigConfig ?? {}),
    pose: { state: 0, expression },
    attachments,
  };
}
