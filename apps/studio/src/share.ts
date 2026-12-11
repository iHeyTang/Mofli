import type { PetConfig, SurfaceMark } from "@mofli/core";
import { catalog, registry } from "./catalog.js";

interface ShareAttachmentV1 {
  t: string;
  p?: Record<string, number>;
  c?: string;
}

interface ShareDesignV1 {
  m?: string;
  s?: unknown;
}

interface SharePayloadV1 {
  v: 1;
  s: string;
  sid?: string;
  n?: string;
  c?: Record<string, string>;
  var?: Record<string, string>;
  d?: ShareDesignV1;
  mk?: SurfaceMark[];
  rc?: Record<string, number>;
  p?: Record<string, number>;
  a?: ShareAttachmentV1[];
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(token: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]{1,8192}$/.test(token)) {
    throw new Error("Invalid share token");
  }
  const padded = token.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((token.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Encode a PetConfig into a compact, diff-based URL-safe token. */
export function encodeSharePet(config: PetConfig): string {
  const entry = catalog.find((e) => e.rig.id === config.skin.rig) ?? catalog[0]!;
  const skinDesign = config.skin.design as { motion?: string; shapeSpec?: unknown } | undefined;
  const base =
    entry.skins.find((s) => s.id === config.skin.id) ??
    (skinDesign?.shapeSpec
      ? entry.skins.find((s) => s.id === "bloub-reference")
      : undefined) ??
    entry.skins[0]!;

  const payload: SharePayloadV1 = { v: 1, s: base.id };
  if (config.skin.id && config.skin.id !== base.id) {
    payload.sid = config.skin.id;
  }
  if (config.skin.name && config.skin.name !== base.name) {
    payload.n = config.skin.name;
  }

  const colors: Record<string, string> = {};
  for (const [k, v] of Object.entries(config.skin.colors)) {
    if (v.toLowerCase() !== (base.colors[k] ?? "").toLowerCase()) {
      colors[k] = v;
    }
  }
  if (Object.keys(colors).length) payload.c = colors;

  const variants: Record<string, string> = {};
  for (const [k, v] of Object.entries(config.skin.variants ?? {})) {
    if (v !== base.variants?.[k]) variants[k] = v;
  }
  if (Object.keys(variants).length) payload.var = variants;

  const baseDesign = base.design as { motion?: string; shapeSpec?: unknown } | undefined;
  if (skinDesign?.shapeSpec && JSON.stringify(skinDesign.shapeSpec) !== JSON.stringify(baseDesign?.shapeSpec)) {
    payload.d = {
      ...(skinDesign.motion ? { m: skinDesign.motion } : {}),
      s: skinDesign.shapeSpec,
    };
  }
  if (config.skin.markings?.length) {
    payload.mk = config.skin.markings.map((m) => ({ ...m }));
  }

  const rc: Record<string, number> = {};
  for (const [k, rule] of Object.entries(entry.rig.parameters)) {
    const def = base.rigConfig?.[k] ?? rule.default;
    const val = config.rigConfig[k];
    if (val !== undefined && Math.abs(val - def) > 1e-4) {
      rc[k] = round3(val);
    }
  }
  if (Object.keys(rc).length) payload.rc = rc;

  const pose: Record<string, number> = {};
  for (const [k, rule] of Object.entries(entry.rig.poseParameters ?? {})) {
    const val = config.pose[k];
    if (val !== undefined && Math.abs(val - rule.default) > 1e-4) {
      pose[k] = round3(val);
    }
  }
  if (Object.keys(pose).length) payload.p = pose;

  if (config.attachments.length) {
    payload.a = config.attachments.map((att) => {
      const item: ShareAttachmentV1 = { t: att.type };
      if (att.parameters && Object.keys(att.parameters).length) {
        item.p = Object.fromEntries(
          Object.entries(att.parameters).map(([k, v]) => [k, round3(v)]),
        );
      }
      if (att.color) item.c = att.color;
      return item;
    });
  }

  const json = JSON.stringify(payload);
  return toBase64Url(new TextEncoder().encode(json));
}

/** Decode and strictly validate a `?pet=` token into a full PetConfig. */
export function decodeSharePet(token: string): PetConfig {
  const json = new TextDecoder().decode(fromBase64Url(token));
  const raw = JSON.parse(json) as SharePayloadV1;
  if (!raw || typeof raw !== "object" || raw.v !== 1 || typeof raw.s !== "string") {
    throw new Error("Unsupported share payload");
  }
  const entry = catalog.find((e) => e.skins.some((s) => s.id === raw.s));
  const base = entry?.skins.find((s) => s.id === raw.s);
  if (!entry || !base) throw new Error(`Unknown skin: ${raw.s}`);

  const mergedVariants = {
    ...(base.variants ?? {}),
    ...(raw.var ?? {}),
  };

  const candidate: PetConfig = {
    version: 1,
    skin: {
      ...structuredClone(base),
      ...(typeof raw.sid === "string" && /^[a-z0-9][a-z0-9-]{0,47}$/i.test(raw.sid)
        ? { id: raw.sid }
        : {}),
      ...(typeof raw.n === "string" && raw.n.trim() ? { name: raw.n.trim().slice(0, 80) } : {}),
      colors: { ...base.colors, ...(raw.c ?? {}) },
      ...(Object.keys(mergedVariants).length ? { variants: mergedVariants } : {}),
      ...(raw.d?.s
        ? {
            design: {
              version: 1,
              motion: raw.d.m ?? "mellow",
              shapeSpec: raw.d.s,
            },
          }
        : {}),
      ...(Array.isArray(raw.mk) && raw.mk.length ? { markings: raw.mk } : {}),
    },
    rigConfig: {
      ...(base.rigConfig ?? {}),
      ...(raw.d?.s ? { shape: -1 } : {}),
      ...(raw.rc ?? {}),
    },
    pose: {
      ...(entry.rig.poseParameters?.state ? { state: 0 } : {}),
      ...(raw.p ?? {}),
    },
    attachments: (raw.a ?? []).map((item) => ({
      id: item.t,
      type: item.t,
      version: 1 as const,
      ...(item.p ? { parameters: item.p } : {}),
      ...(item.c ? { color: item.c } : {}),
    })),
  };
  return registry.resolve(candidate).config;
}

/** Build a shareable Studio URL carrying the compact `?pet=` parameter. */
export function buildShareUrl(config: PetConfig): string {
  const token = encodeSharePet(config);
  const url = new URL(window.location.href);
  url.pathname = url.pathname.replace(/\/project\/?$/, "/");
  url.search = "";
  url.hash = "";
  url.searchParams.set("pet", token);
  return url.toString();
}
