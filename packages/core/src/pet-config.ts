import { collectResourcePacks, type ResourcePack } from "./resource-pack.js";
import {
  PetEngine,
  validateSkin,
  type Skin,
  type Rig,
  type RigConfig,
  type RigPose,
} from "./index.js";
import {
  composeAttachments,
  resolveHandGuide,
  type Attachment,
  type AttachmentInstance,
} from "./attachments.js";
import {
  defineDeclarativeAttachment,
  validateDeclarativeAttachment,
  type DeclarativeAttachmentData,
} from "./attachment-scene.js";
import { resolvePropStates } from "./prop-state.js";
export interface AttachmentRef {
  id: string;
  type: string;
  version: 1;
  parameters?: Record<string, number>;
  color?: string;
}
export interface PetConfig {
  version: 1;
  skin: Skin;
  rigConfig: RigConfig;
  pose: RigPose;
  attachments: AttachmentRef[];
}
/**
 * Self-contained, pure-JSON creature bundle ideal for AI generation or sharing.
 * Pairs a complete PetConfig (including custom Skin.design & Skin.markings) with
 * optional inline pure-JSON custom accessories and interactive props.
 */
export interface CreatureBundle {
  version: 1;
  config: PetConfig;
  attachments?: DeclarativeAttachmentData[];
}
/** Explicit trusted implementation registry; configuration never imports code. */
export class PetRegistry {
  private rigs = new Map<string, Rig>();
  private parts = new Map<string, Attachment>();
  private skins = new Map<string, Skin>();
  private packIds = new Set<string>();
  registerPacks(...packs: ResourcePack[]) {
    for (const p of packs)
      if (this.packIds.has(p.id)) throw new Error(`Duplicate pack: ${p.id}`);
    const resources = collectResourcePacks([
      {
        id: "__installed",
        version: 1,
        rigs: [...this.rigs.values()],
        skins: [...this.skins.values()],
        attachments: [...this.parts.values()].map((attachment) => ({
          name: attachment.id,
          attachment,
        })),
      },
      ...packs,
    ]);
    this.rigs = new Map(resources.rigs.map((r) => [r.id, r]));
    this.parts = new Map(
      resources.attachments.map((p) => [p.attachment.id, p.attachment]),
    );
    this.skins = new Map(resources.skins.map((s) => [s.id, s]));
    for (const p of packs) this.packIds.add(p.id);
    return this;
  }
  registerRig(rig: Rig) {
    if (this.rigs.has(rig.id)) throw new Error(`Duplicate rig: ${rig.id}`);
    this.rigs.set(rig.id, rig);
    return this;
  }
  getRig(id: string): Rig | undefined {
    return this.rigs.get(id);
  }
  listRigs(): Rig[] {
    return [...this.rigs.values()];
  }
  listSkins(): Skin[] {
    return [...this.skins.values()].map((s) => structuredClone(s));
  }
  /** Validate and register a pure-JSON Skin against an installed Rig. */
  registerSkinData(data: unknown, options: { replace?: boolean } = {}): Skin {
    const raw = data as { rig?: string; id?: string } | null;
    if (!raw || typeof raw !== "object" || typeof raw.rig !== "string") {
      throw new Error("Invalid skin data");
    }
    const rig = this.rigs.get(raw.rig);
    if (!rig) throw new Error(`Rig not installed: ${raw.rig}`);
    const skin = validateSkin(data, rig);
    if (!options.replace && this.skins.has(skin.id)) {
      throw new Error(`Duplicate skin: ${skin.id}`);
    }
    this.skins.set(skin.id, skin);
    return structuredClone(skin);
  }
  registerAttachment(part: Attachment) {
    if (this.parts.has(part.id))
      throw new Error(`Duplicate attachment: ${part.id}`);
    this.parts.set(part.id, part);
    return this;
  }
  /** Validate, dry-run compile, and register a pure-JSON accessory or interactive prop (zero executable code). */
  registerAttachmentData(
    data: unknown,
    options: { replace?: boolean } = {},
  ): Attachment {
    const part = defineDeclarativeAttachment(data);
    if (!options.replace && this.parts.has(part.id)) {
      throw new Error(`Duplicate attachment: ${part.id}`);
    }
    this.parts.set(part.id, part);
    return part;
  }
  getAttachment(id: string): Attachment | undefined {
    return this.parts.get(id);
  }
  listAttachments(): Attachment[] {
    return [...this.parts.values()];
  }
  resolveAttachment(
    input: string | AttachmentRef | AttachmentInstance,
  ): { ref: AttachmentRef; instance: AttachmentInstance } {
    if (typeof input === "string") {
      const attachment = this.parts.get(input);
      if (!attachment) throw new Error(`Attachment not installed: ${input}`);
      return {
        ref: { id: attachment.id, type: attachment.id, version: 1 },
        instance: { id: attachment.id, attachment },
      };
    }
    if (input && typeof input === "object" && "attachment" in input) {
      const inst = input as AttachmentInstance;
      if (
        typeof inst.id !== "string" ||
        !/^[\w-]+$/.test(inst.id) ||
        !inst.attachment ||
        typeof inst.attachment.id !== "string"
      ) {
        throw new Error("Invalid attachment instance");
      }
      if (
        inst.color !== undefined &&
        (typeof inst.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(inst.color))
      ) {
        throw new Error(`Invalid attachment color: ${inst.id}`);
      }
      return {
        ref: {
          id: inst.id,
          type: inst.attachment.id,
          version: 1,
          ...(inst.parameters ? { parameters: structuredClone(inst.parameters) } : {}),
          ...(inst.color ? { color: inst.color } : {}),
        },
        instance: {
          id: inst.id,
          attachment: inst.attachment,
          ...(inst.parameters ? { parameters: structuredClone(inst.parameters) } : {}),
          ...(inst.color ? { color: inst.color } : {}),
        },
      };
    }
    const ref = input as AttachmentRef;
    if (
      !ref ||
      typeof ref !== "object" ||
      ref.version !== 1 ||
      Object.keys(ref).some(
        (k) => !["id", "type", "version", "parameters", "color"].includes(k),
      )
    ) {
      throw new Error("Invalid attachment reference");
    }
    if (
      ref.color !== undefined &&
      (typeof ref.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(ref.color))
    ) {
      throw new Error("Invalid attachment color");
    }
    const attachment = this.parts.get(ref.type);
    if (!attachment) throw new Error(`Attachment not installed: ${ref.type}`);
    return {
      ref: structuredClone(ref),
      instance: {
        id: ref.id,
        attachment,
        parameters:
          ref.parameters === undefined
            ? undefined
            : structuredClone(ref.parameters),
        ...(ref.color !== undefined ? { color: ref.color } : {}),
      },
    };
  }
  resolve(value: unknown): {
    config: PetConfig;
    engine: PetEngine;
    instances: AttachmentInstance[];
  } {
    let v = value as PetConfig;
    if (
      !v ||
      typeof v !== "object" ||
      v.version !== 1 ||
      Object.keys(v).some(
        (k) =>
          !["version", "skin", "rigConfig", "pose", "attachments"].includes(k),
      )
    )
      throw new Error("Invalid pet configuration");
    const rig = this.rigs.get(v.skin?.rig);
    if (!rig) throw new Error(`Rig not installed: ${v.skin?.rig}`);
    const skin = validateSkin(v.skin, rig);
    for (const field of [v.rigConfig, v.pose])
      if (
        !field ||
        typeof field !== "object" ||
        Array.isArray(field) ||
        Object.values(field).some(
          (n) => typeof n !== "number" || !Number.isFinite(n),
        )
      )
        throw new Error("Invalid pet parameters");
    if (!Array.isArray(v.attachments) || v.attachments.length > 16)
      throw new Error("Invalid attachment list");
    const instances = v.attachments.map((ref) => {
      if (
        !ref ||
        typeof ref !== "object" ||
        ref.version !== 1 ||
        Object.keys(ref).some(
          (k) => !["id", "type", "version", "parameters", "color"].includes(k),
        )
      )
        throw new Error("Invalid attachment reference");
      if (
        ref.color !== undefined &&
        (typeof ref.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(ref.color))
      )
        throw new Error("Invalid attachment color");
      const attachment = this.parts.get(ref.type);
      if (!attachment) throw new Error(`Attachment not installed: ${ref.type}`);
      return {
        id: ref.id,
        attachment,
        parameters:
          ref.parameters === undefined
            ? undefined
            : structuredClone(ref.parameters),
        ...(ref.color !== undefined ? { color: ref.color } : {}),
      };
    });
    const engine = new PetEngine(rig, skin, {
      rigConfig: v.rigConfig,
      pose: v.pose,
    });
    engine.setHandGuide(resolveHandGuide(instances));
    engine.setPropStates(resolvePropStates(instances));
    composeAttachments(engine.sample(0, true), instances); // atomic validation, including compatibility and conflicts
    const config: PetConfig = {
      version: 1,
      skin: engine.getSkin(),
      rigConfig: engine.getRigConfig(),
      pose: engine.getPose(),
      attachments: structuredClone(v.attachments),
    };
    return { config, engine, instances };
  }
  /**
   * Atomically validate and resolve a self-contained pure-JSON CreatureBundle
   * (PetConfig + optional inline DeclarativeAttachmentData accessories/props).
   * Never mutates the registry on validation failure; optionally registers validated
   * custom attachments when `options.register` is true.
   */
  resolveBundle(
    value: unknown,
    options: { register?: boolean; replace?: boolean } = {},
  ): {
    bundle: CreatureBundle;
    config: PetConfig;
    engine: PetEngine;
    instances: AttachmentInstance[];
    customAttachments: Attachment[];
  } {
    const raw = value as Partial<CreatureBundle> & Record<string, unknown>;
    if (
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw) ||
      raw.version !== 1 ||
      Object.keys(raw).some((k) => !["version", "config", "attachments"].includes(k))
    ) {
      throw new Error("Invalid creature bundle");
    }
    if (
      raw.attachments !== undefined &&
      (!Array.isArray(raw.attachments) || raw.attachments.length > 12)
    ) {
      throw new Error("Creature bundle allows at most 12 custom attachments");
    }

    const validatedDefs: DeclarativeAttachmentData[] = [];
    const compiledCustom: Attachment[] = [];
    const customIds = new Set<string>();
    for (const item of raw.attachments ?? []) {
      const def = validateDeclarativeAttachment(item);
      if (customIds.has(def.id)) {
        throw new Error(`Duplicate custom attachment in bundle: ${def.id}`);
      }
      if (options.register && !options.replace && this.parts.has(def.id)) {
        throw new Error(`Duplicate attachment: ${def.id}`);
      }
      customIds.add(def.id);
      validatedDefs.push(def);
      compiledCustom.push(defineDeclarativeAttachment(def));
    }

    // Resolve atomically against a temporary overlay registry so failed bundles never mutate `this`
    const scoped = new PetRegistry();
    for (const rig of this.rigs.values()) scoped.registerRig(rig);
    for (const part of this.parts.values()) scoped.registerAttachment(part);
    for (const custom of compiledCustom) {
      if (scoped.getAttachment(custom.id)) {
        scoped.parts.set(custom.id, custom);
      } else {
        scoped.registerAttachment(custom);
      }
    }
    const resolved = scoped.resolve(raw.config);

    if (options.register) {
      for (const custom of compiledCustom) {
        this.parts.set(custom.id, custom);
      }
    }

    return {
      bundle: {
        version: 1,
        config: resolved.config,
        ...(validatedDefs.length ? { attachments: validatedDefs } : {}),
      },
      config: resolved.config,
      engine: resolved.engine,
      instances: resolved.instances,
      customAttachments: compiledCustom,
    };
  }
  create(value: unknown) {
    const { config, engine, instances } = this.resolve(value);
    return {
      engine,
      sample: (time: number, reducedMotion = false) =>
        composeAttachments(
          engine.sample(time, reducedMotion),
          instances,
          reducedMotion ? 0 : time,
        ),
      exportConfig: (): PetConfig => ({
        ...structuredClone(config),
        skin: engine.getSkin(),
        rigConfig: engine.getRigConfig(),
        pose: engine.getPose(),
      }),
    };
  }
  export(engine: PetEngine, attachments: PetConfig["attachments"]): PetConfig {
    return this.resolve({
      version: 1,
      skin: engine.getSkin(),
      rigConfig: engine.getRigConfig(),
      pose: engine.getPose(),
      attachments,
    }).config;
  }
}
