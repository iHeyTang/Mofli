import {
  MOFLI_JSON_SCHEMAS,
  PetEngine,
  SecondaryMotionSolver,
  WardrobeController,
  applyBundlePatch,
  buildAiAuthoringPrompt,
  buildAiPatchPrompt,
  composeAttachments,
  describeCreature,
  resolveHandGuide,
  resolvePropStates,
  sampleTimeline,
  sanitizeCreatureBundle,
  type CreatureBundle,
  type CueKind,
  type DeclarativeAttachmentData,
  type MountDynamicsMap,
  type PetConfig,
  type PropStateSpec,
  type RigConfig,
  type RigPose,
  type SemanticIntent,
  type Skin,
  type SkinSurfaceStyle,
  type SurfaceGradient,
  type SurfaceMark,
  type SurfaceParams,
  type WardrobeTransitionOptions,
} from "@mofli/core";
import { renderSpriteSheet } from "@mofli/core/canvas";
import {
  bindDomActivity,
  createAudioReactivity,
  type AudioReactivityController,
  type DomActivityController,
} from "@mofli/core/browser";
import { buildShareUrl, decodeSharePet } from "./share.js";
import { exportAnimatedGifFile, exportFramePng } from "./files.js";
import {
  getPropInteractionSpec,
  type PropInteractionSpec,
} from "./prop-demo.js";
import {
  catalog,
  sourceSkinIds,
  registry,
  parts,
  upsertDynamicPart,
  initialSkin,
  project,
  projectMode,
  projectKey,
  statesFor,
  expressionsFor,
  shapeOptions,
  characterPresets,
  createCharacterPetConfig,
  generateMonochromeAttachments,
  generateCharacterPetConfig,
  presetNames,
  propStateLabel,
  validateBloubDesign,
  type BloubContourSpec,
  type CharacterPreset,
} from "./catalog.js";
export class StudioModel {
  engine: PetEngine;
  private customAttachmentData = new Map<string, DeclarativeAttachmentData>();
  create(name: string, shapeSpec?: BloubContourSpec) {
    const entry = catalog[0];
    if (!entry) throw new Error("没有可用的宠物模板");
    const template = shapeSpec
      ? (entry.skins.find((s) => s.id === "bloub-reference") ?? entry.skins[0])
      : entry.skins[0];
    const skin: Skin = {
      ...structuredClone(template),
      id: "pet-" + crypto.randomUUID().slice(0, 12),
      name: name.trim() || "Mallow",
      ...(shapeSpec
        ? {
            design: validateBloubDesign({
              version: 1,
              motion: "mellow",
              shapeSpec,
            }),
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
          }
        : {}),
    };
    entry.skins.push(skin);
    this.import({
      version: 1,
      skin,
      rigConfig: skin.rigConfig ?? {},
      pose: {},
      attachments: [],
    });
    this.clearStatus();
    this.changed(`已创建：${skin.name}`);
  }
  time = 0;
  timelineStart = 0;
  sequence: "expression" | "state" | "status" = "expression";
  cycling = false;
  activeItem = 0;
  playing = true;
  debug = false;
  renderMode: "svg" | "canvas" = "svg";
  zoom = 1;
  exportingGif = false;
  activeIntent: SemanticIntent | null = null;
  micActive = false;
  private audioCtrl: AudioReactivityController | null = null;
  deskInputActive = false;
  privacyPreview = false;
  propDemoActive = false;
  activePropState = "idle";
  private propDemoElapsed = 0;
  private propBurst: {
    propId: string;
    actionId: string;
    elapsed: number;
    duration: number;
  } | null = null;
  private domActivityCtrl: DomActivityController | null = null;
  status = "";
  private statusTimer: ReturnType<typeof setTimeout> | null = null;
  dirty = false;
  attachments: PetConfig["attachments"] = [];
  private wardrobe = new WardrobeController();
  listeners = new Set<() => void>();
  revision = 0;
  constructor() {
    const rig = catalog.find((e) => e.rig.id === initialSkin.rig)!.rig;
    this.engine = new PetEngine(rig, initialSkin, {
      pose: rig.poseParameters?.state
        ? {
            state: Math.max(
              rig.poseParameters.state.min,
              Math.min(0, rig.poseParameters.state.max),
            ),
          }
        : {},
    });
    this.attachments = (project.defaultAttachments ?? []).map((id) => ({
      id,
      type: id,
      version: 1,
    }));
    try {
      registry.resolve(this.export());
    } catch {
      this.attachments = [];
    }
    let loadedShare = false;
    if (typeof window !== "undefined") {
      const token = new URLSearchParams(window.location.search).get("pet");
      if (token) {
        try {
          const shared = registry.resolve(decodeSharePet(token));
          this.engine = shared.engine;
          this.attachments = shared.config.attachments;
          this.status = "已载入分享的伙伴";
          loadedShare = true;
        } catch {
          this.status = "分享链接无效，已加载默认形象";
        }
      }
    }
    if (!loadedShare && projectMode) {
      try {
        const raw = sessionStorage.getItem("mofli.draft:" + projectKey);
        if (raw) {
          const draft = JSON.parse(raw),
            base =
              catalog
                .flatMap((e) => e.skins)
                .find((s) => s.id === draft.skinId) ?? draft.customSkin;
          if (base)
            this.import({
              version: 1,
              skin: {
                ...base,
                colors: { ...base.colors, ...draft.colors },
                ...(draft.variants
                  ? { variants: { ...(base.variants ?? {}), ...draft.variants } }
                  : {}),
                ...(draft.design !== undefined ? { design: draft.design } : {}),
                ...(draft.surface !== undefined ? { surface: draft.surface } : {}),
                ...(draft.markings !== undefined ? { markings: draft.markings } : {}),
              },
              rigConfig: { ...base.rigConfig, ...draft.rigConfig },
              pose: draft.pose,
              attachments: draft.attachments,
            });
        }
      } catch {
        this.status = "源码已更新，使用项目默认配置";
      }
    }
    this.syncHandGuide();
  }
  private syncHandGuide(transition: WardrobeTransitionOptions = { style: "none" }) {
    const instances = this.attachmentInstances();
    this.wardrobe.set(instances, this.time, transition);
    this.engine.setHandGuide(resolveHandGuide(instances));
    this.engine.setPropStates(resolvePropStates(instances));
  }
  get propStates(): PropStateSpec[] {
    return this.engine.getPropStates();
  }
  setPropState(stateId: string) {
    const spec = this.activePropSpec;
    if (!spec) return;
    if (stateId === "idle") {
      this.propDemoActive = false;
      this.propBurst = null;
      this.activePropState = "idle";
      this.engine.clearPropState(this.time);
      this.changed(`${spec.label}：已切换为静置`);
      return;
    }
    if (this.privacyPreview) {
      this.privacyPreview = false;
      this.domActivityCtrl?.setPrivacy(false);
      this.engine.handle({ type: "privacy", active: false }, this.time);
    }
    this.ensurePawsEnabled();
    this.propDemoActive = false;
    this.propBurst = null;
    this.playing = true;
    this.syncHandGuide();
    this.activePropState = stateId;
    this.engine.setPropState(stateId, this.time);
    const matched = this.propStates.find((s) => s.id === stateId);
    const label = propStateLabel(stateId, matched?.label ?? stateId);
    this.changed(`${spec.label}状态：${label}`);
  }
  get activePropId(): string | null {
    for (const a of this.attachments) {
      const meta = parts.find((p) => p.attachment.id === a.type);
      if (meta?.attachment.mount === "character.prop") return a.type;
    }
    return null;
  }
  get activePropSpec(): PropInteractionSpec | null {
    return this.activePropId ? getPropInteractionSpec(this.activePropId) : null;
  }
  private ensurePawsEnabled(): boolean {
    if (
      this.entry.rig.variants?.hands?.includes("paws") &&
      this.skin.variants?.hands !== "paws"
    ) {
      this.engine.setCharacter(
        {
          skin: {
            ...this.skin,
            variants: { ...(this.skin.variants ?? {}), hands: "paws" },
          },
          rigConfig: this.config,
          pose: this.pose,
        },
        this.time,
        { restart: false },
      );
      return true;
    }
    return false;
  }
  stepPropInteraction(dt: number) {
    if (dt <= 0) return;
    const propId = this.activePropId;
    if (!propId || this.privacyPreview) return;
    const spec = getPropInteractionSpec(propId);
    const emit = (event: Parameters<PetEngine["handle"]>[0], at: number) => {
      this.engine.handle(event, at);
    };
    if (this.propBurst && this.propBurst.propId === propId) {
      const prev = this.propBurst.elapsed;
      const next = prev + dt;
      this.propBurst.elapsed = next;
      spec.stepAction(this.propBurst.actionId, prev, next, emit, this.time);
      if (next >= this.propBurst.duration) {
        this.propBurst = null;
      }
      return;
    }
    if (this.propDemoActive && !this.deskInputActive) {
      const prev = this.propDemoElapsed;
      const next = prev + dt;
      this.propDemoElapsed = next;
      spec.stepDemo(prev, next, emit, this.time);
    }
  }
  togglePropDemo() {
    const spec = this.activePropSpec;
    if (!spec) return;
    if (this.propDemoActive) {
      this.propDemoActive = false;
      this.propBurst = null;
      this.changed(`已暂停${spec.label}自动演示`);
      return;
    }
    if (this.deskInputActive) {
      this.domActivityCtrl?.destroy();
      this.domActivityCtrl = null;
      this.deskInputActive = false;
    }
    if (this.privacyPreview) {
      this.privacyPreview = false;
      this.engine.handle({ type: "privacy", active: false }, this.time);
    }
    this.ensurePawsEnabled();
    this.playing = true;
    this.propDemoActive = true;
    this.activePropState = "idle";
    this.engine.clearPropState(this.time);
    this.propBurst = null;
    this.propDemoElapsed = 0;
    this.stepPropInteraction(0.1);
    this.changed(`正在演示${spec.label}互动效果`);
  }
  triggerPropAction(actionId: string) {
    const propId = this.activePropId;
    if (!propId) return;
    const spec = getPropInteractionSpec(propId);
    const action = spec.actions.find((a) => a.id === actionId);
    if (!action) return;
    if (this.privacyPreview) {
      this.privacyPreview = false;
      this.domActivityCtrl?.setPrivacy(false);
      this.engine.handle({ type: "privacy", active: false }, this.time);
    }
    this.ensurePawsEnabled();
    this.playing = true;
    if (this.activePropState !== "idle") {
      this.activePropState = "idle";
      this.engine.clearPropState(this.time);
    }
    this.propBurst = {
      propId,
      actionId: action.id,
      elapsed: 0,
      duration: action.duration,
    };
    this.stepPropInteraction(0.06);
    this.changed(`${spec.label}：${action.label}`);
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  snapshot = () => this.revision;
  clearStatus() {
    if (this.statusTimer) {
      clearTimeout(this.statusTimer);
      this.statusTimer = null;
    }
    this.status = "";
  }
  changed(message?: string) {
    this.syncHandGuide();
    this.revision++;
    this.dirty = true;
    if (message) {
      if (this.statusTimer) clearTimeout(this.statusTimer);
      this.status = message;
      const ms = message.includes("失败") ? 5500 : 3200;
      this.statusTimer = setTimeout(() => {
        this.statusTimer = null;
        if (this.status !== message) return;
        this.status = "";
        this.revision++;
        for (const fn of this.listeners) fn();
      }, ms);
    }
    this.saveDraft();
    for (const fn of this.listeners) fn();
  }
  get skin() {
    return this.engine.getSkin();
  }
  get entry() {
    return catalog.find((e) => e.rig.id === this.skin.rig)!;
  }
  get pose() {
    return this.engine.getPose();
  }
  get config() {
    return this.engine.getRigConfig();
  }
  get states() {
    return statesFor(this.entry.rig);
  }
  get actionStates() {
    return this.states.filter((s) => s.scene !== "cue");
  }
  get statusStates(): readonly {
    id: string;
    name: string;
    scene: string;
    index: number;
    duration: number;
    posterTime: number;
    supportsExpression: boolean;
    intent?: SemanticIntent;
  }[] {
    const cues = this.states.filter((s) => s.scene === "cue");
    const speaking = {
      id: "speaking",
      name: "说话中",
      scene: "cue",
      index: -2,
      duration: 2.4,
      posterTime: 0.65,
      supportsExpression: true,
      intent: "speaking" as const,
    };
    const workIdx = cues.findIndex((s) => s.id === "work-pump");
    if (workIdx >= 0) {
      return [...cues.slice(0, workIdx + 1), speaking, ...cues.slice(workIdx + 1)];
    }
    return [...cues, speaking];
  }
  get expressions() {
    return expressionsFor(this.entry.rig);
  }
  get shapeOptions() {
    return shapeOptions;
  }
  get items() {
    if (this.sequence === "state") return this.actionStates;
    if (this.sequence === "status") return this.statusStates;
    return [{ index: -1, name: "自然" }, ...this.expressions].map((s) => ({
      ...s,
      duration: 2.4,
    }));
  }
  get duration() {
    if (this.cycling)
      return this.items.reduce((sum, item) => sum + item.duration, 0);
    const active =
      this.selectedItem >= 0
        ? this.items[this.selectedItem]
        : this.states.find((s) => s.index === this.pose.state);
    return active?.duration ?? 2.4;
  }
  get selectedItem() {
    if (this.cycling) return this.activeItem;
    if (this.sequence === "status") {
      if (this.activeIntent === "speaking") {
        return this.statusStates.findIndex((s) => s.id === "speaking");
      }
      return this.statusStates.findIndex((s) => s.index === this.pose.state);
    }
    if (this.sequence === "state") {
      if (this.activeIntent === "speaking") return -1;
      return this.actionStates.findIndex((s) => s.index === this.pose.state);
    }
    return Math.max(
      0,
      this.items.findIndex((s) => s.index === this.pose.expression),
    );
  }
  get currentLabel() {
    if (this.selectedItem >= 0 && this.items[this.selectedItem]) {
      return this.items[this.selectedItem]!.name;
    }
    if (this.activeIntent === "speaking") return "说话中";
    return (
      this.states.find((s) => s.index === this.pose.state)?.name ?? "自然"
    );
  }
  get progress() {
    return (
      (((this.time - this.timelineStart) % this.duration) + this.duration) %
      this.duration
    );
  }
  notifyPlayback() {
    this.revision++;
    for (const fn of this.listeners) fn();
  }
  selectSequence(sequence: StudioModel["sequence"]) {
    if (this.sequence === sequence) return;
    this.sequence = sequence;
    const current = this.selectedItem;
    this.activeItem = Math.max(0, current);
    this.timelineStart =
      this.time -
      (this.cycling
        ? this.items
            .slice(0, this.activeItem)
            .reduce((sum, item) => sum + item.duration, 0)
        : 0);
    this.changed();
  }
  applyItem(position: number, at = this.time) {
    const item = this.items[position] as
      | { index: number; intent?: SemanticIntent }
      | undefined;
    if (!item) return;
    this.activeItem = position;
    if (this.sequence === "state" || this.sequence === "status") {
      if (item.intent) {
        this.activeIntent = item.intent;
        this.engine.setPose({ ...this.pose, state: 0 }, at);
        this.engine.react(item.intent, at);
      } else {
        if (this.activeIntent) {
          this.activeIntent = null;
          this.engine.react("idle", at);
        }
        this.engine.setPose({ ...this.pose, state: item.index }, at);
      }
    } else {
      const currentState = this.states.find((s) => s.index === this.pose.state);
      const keepState = currentState?.supportsExpression !== false;
      const statePatch: RigPose =
        !keepState && this.entry.rig.poseParameters?.state ? { state: 0 } : {};
      this.engine.setPose(
        { ...this.pose, ...statePatch, expression: item.index },
        at,
      );
    }
  }
  selectItem(position: number) {
    if (
      this.sequence === "status" &&
      !this.cycling &&
      this.selectedItem === position
    ) {
      this.resetToIdle();
      return;
    }
    this.applyItem(position);
    this.timelineStart =
      this.time -
      (this.cycling
        ? this.items
            .slice(0, position)
            .reduce((sum, item) => sum + item.duration, 0)
        : 0);
    this.changed();
  }
  resetToIdle() {
    if (this.activeIntent) {
      this.activeIntent = null;
      this.engine.react("idle", this.time);
    }
    if (this.entry.rig.poseParameters?.state) {
      this.engine.setPose({ ...this.pose, state: 0 }, this.time);
    }
    this.timelineStart = this.time;
    this.changed();
  }
  async toggleMic() {
    if (this.micActive) {
      this.audioCtrl?.disconnect();
      this.micActive = false;
      this.changed("已关闭麦克风律动");
      return;
    }
    try {
      if (!this.audioCtrl) {
        this.audioCtrl = createAudioReactivity((level, pulse) => {
          this.engine.handle({ type: "audio", level, pulse }, this.time);
        });
      }
      await this.audioCtrl.connectMicrophone();
      this.micActive = true;
      this.changed("已开启麦克风律动，试着说句话吧");
    } catch {
      this.micActive = false;
      this.changed("无法访问麦克风，请检查浏览器权限");
    }
  }
  toggleDeskInput() {
    if (this.deskInputActive) {
      this.domActivityCtrl?.destroy();
      this.domActivityCtrl = null;
      this.deskInputActive = false;
      if (this.privacyPreview) {
        this.engine.handle({ type: "privacy", active: true }, this.time);
      }
      this.changed("已关闭键鼠联动");
      return;
    }
    this.propDemoActive = false;
    this.propBurst = null;
    if (this.activePropState !== "idle") {
      this.activePropState = "idle";
      this.engine.clearPropState(this.time);
    }
    this.domActivityCtrl = bindDomActivity(
      {
        handle: (event, t) => {
          this.engine.handle(event, t);
        },
      },
      {
        getTime: () => this.time,
        keyboard: true,
        pointer: true,
        passwordPrivacy: true,
      },
    );
    if (this.privacyPreview) this.domActivityCtrl.setPrivacy(true);
    this.deskInputActive = true;
    this.changed("已开启键鼠联动，敲键盘或移动鼠标试试");
  }
  togglePrivacyPreview() {
    const next = !this.privacyPreview;
    this.privacyPreview = next;
    let autoHands = false;
    if (
      next &&
      this.entry.rig.variants?.hands?.includes("paws") &&
      this.skin.variants?.hands !== "paws"
    ) {
      this.setVariant("hands", "paws");
      autoHands = true;
    }
    if (this.domActivityCtrl) {
      this.domActivityCtrl.setPrivacy(next);
    } else {
      this.engine.handle({ type: "privacy", active: next }, this.time);
    }
    this.changed(
      next
        ? autoHands
          ? "已开启隐私捂眼（已自动开启团团手）"
          : "已开启隐私捂眼"
        : "已解除隐私捂眼",
    );
  }
  toggleCycle() {
    const position = this.selectedItem;
    this.cycling = !this.cycling;
    this.selectItem(position);
  }
  syncSequence() {
    if (!this.cycling) return;
    let remaining = this.progress;
    const position = this.items.findIndex((item) => {
      if (remaining < item.duration - 1e-8) return true;
      remaining -= item.duration;
      return false;
    });
    if (position >= 0 && position !== this.activeItem) {
      this.applyItem(position);
      this.notifyPlayback();
    }
  }
  export() {
    return registry.export(this.engine, this.attachments);
  }
  exportBundle(): CreatureBundle {
    const config = this.export();
    const usedCustom = config.attachments
      .map((ref) => this.customAttachmentData.get(ref.type))
      .filter((d): d is DeclarativeAttachmentData => Boolean(d));
    return {
      version: 1,
      config,
      ...(usedCustom.length ? { attachments: usedCustom } : {}),
    };
  }
  get dynamicAttachmentCount() {
    return this.customAttachmentData.size;
  }
  import(value: unknown, options?: { sanitize?: boolean }) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("无效的宠物 JSON");
    }
    const obj = value as Record<string, unknown>;
    if (obj.version !== undefined && obj.version !== 1) {
      throw new Error(`不支持的配置版本: ${String(obj.version)}`);
    }
    const isBundle = "config" in obj;
    let nextEngine: PetEngine;
    let nextConfig: PetConfig;
    let customCount = 0;
    let warningCount = 0;

    if (isBundle || options?.sanitize) {
      const sanitized = sanitizeCreatureBundle(obj, registry);
      warningCount = sanitized.warnings.length;
      const resolved = registry.resolveBundle(sanitized.bundle, {
        register: true,
        replace: true,
      });
      nextEngine = resolved.engine;
      nextConfig = resolved.config;
      customCount = resolved.customAttachments.length;
      if (sanitized.bundle.attachments?.length) {
        for (const rawData of sanitized.bundle.attachments) {
          this.customAttachmentData.set(rawData.id, rawData);
        }
      }
      for (const att of resolved.customAttachments) {
        const meta = this.customAttachmentData.get(att.id);
        upsertDynamicPart(meta?.name ?? att.id, att);
      }
    } else {
      const next = registry.resolve(value);
      nextEngine = next.engine;
      nextConfig = next.config;
    }

    this.engine = nextEngine;
    this.cycling = false;
    this.activeIntent = null;
    this.privacyPreview = false;
    this.domActivityCtrl?.setPrivacy(false);
    const entry = catalog.find((e) => e.rig.id === nextConfig.skin.rig)!;
    if (!entry.skins.some((s) => s.id === nextConfig.skin.id))
      entry.skins.push(nextConfig.skin);
    this.attachments = nextConfig.attachments;
    this.propBurst = null;
    this.activePropState = "idle";
    this.propDemoElapsed = 0;
    this.propDemoActive = !!this.activePropId && !this.deskInputActive;
    this.time = 0;
    this.timelineStart = 0;
    const msg =
      customCount > 0
        ? `已载入 AI 角色包（含 ${customCount} 件自定义零件${warningCount ? `，自动修正 ${warningCount} 项` : ""}）`
        : warningCount > 0
          ? `已载入形象（自动修正 ${warningCount} 项）`
          : "已还原完整宠物";
    this.changed(msg);
  }
  importJsonText(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed) throw new Error("请先粘贴 JSON 内容");
    const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
    const body = fenced ? fenced[1]!.trim() : trimmed;
    const parsed = JSON.parse(body);
    this.import(parsed, { sanitize: true });
  }
  private async copyText(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.cssText = "position:fixed;left:-9999px;opacity:0";
      document.body.append(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
    }
    this.changed(message);
    return text;
  }
  copyAiPrompt() {
    return this.copyText(
      buildAiAuthoringPrompt(registry),
      "已复制 AI 创作提示词，直接发给任意大模型即可生成角色",
    );
  }
  copyAiPatchPrompt() {
    return this.copyText(
      buildAiPatchPrompt(this.exportBundle(), registry),
      "已复制当前角色的状态摘要与 AI 增量微调提示词",
    );
  }
  copyAiSchema() {
    return this.copyText(
      JSON.stringify(MOFLI_JSON_SCHEMAS.creatureBundle, null, 2),
      "已复制 CreatureBundle JSON Schema",
    );
  }
  describeCurrentCreature() {
    return describeCreature(this.exportBundle(), registry);
  }
  applyPatchJsonText(rawText: string): { changed: string[]; warnings: string[] } {
    const trimmed = rawText.trim();
    if (!trimmed) throw new Error("请先粘贴 Patch JSON 内容");
    const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
    const body = fenced ? fenced[1]!.trim() : trimmed;
    const parsed = JSON.parse(body);
    const res = applyBundlePatch(this.exportBundle(), parsed, registry);
    this.import(res.bundle, { sanitize: false });
    this.changed(
      res.changed.length
        ? `已应用增量 Patch（修改 ${res.changed.length} 项）`
        : "Patch 已解析，无字段变更",
    );
    return { changed: res.changed, warnings: res.warnings };
  }
  choose(skin: Skin) {
    const same = skin.rig === this.skin.rig;
    this.activeIntent = null;
    const uprightSkin =
      skin.id === "bloub-reference" && !skin.rigConfig?.customFace
        ? {
            ...skin,
            rigConfig: {
              ...(skin.rigConfig ?? {}),
              customFace: 1,
              faceYaw: 0,
              facePitch: 0,
              faceRoll: 0,
            },
          }
        : skin;
    if (same) {
      this.engine.react("idle", this.time);
      this.engine.setSkin(uprightSkin, this.time, { restart: false });
    } else {
      const rig = catalog.find((e) => e.rig.id === uprightSkin.rig)!.rig;
      this.engine = new PetEngine(rig, uprightSkin, {
        pose: rig.poseParameters?.state
          ? {
              state: Math.max(
                rig.poseParameters.state.min,
                Math.min(0, rig.poseParameters.state.max),
              ),
            }
          : {},
      });
      this.time = 0;
      this.attachments = this.attachments.filter(
        (a) =>
          rig.mounts?.[
            parts.find((p) => p.attachment.id === a.type)!.attachment.mount
          ],
      );
    }
    this.timelineStart = this.time;
    if (
      this.sequence === "expression" &&
      !this.entry.rig.poseParameters?.expression
    )
      this.sequence = "state";
    if (this.cycling) this.applyItem(0);
    this.clearStatus();
    this.changed();
  }
  setConfig(config: RigConfig) {
    const keys = Object.keys(config);
    const poseAngleControls = ["faceYaw", "facePitch", "faceRoll"];
    const eyeSizeControls = ["eyeWidth", "eyeHeight", "eyeSpacing"];
    if (
      keys.some((key) => poseAngleControls.includes(key)) &&
      this.entry.rig.parameters.customFace
    ) {
      this.cycling = false;
      this.sequence = "expression";
      config = { ...config, customFace: 1 };
      this.engine.setPose(
        { ...this.pose, state: 0, expression: -1 },
        this.time,
      );
      this.timelineStart = this.time;
    } else if (
      keys.some((key) => eyeSizeControls.includes(key)) &&
      this.entry.rig.parameters.customFace
    ) {
      config = { ...config, customFace: 1 };
    }
    this.engine.setRigConfig({ ...this.config, ...config }, this.time);
    this.changed();
  }
  setShapeSpec(shapeSpec: BloubContourSpec) {
    const curDesign = this.skin.design as { motion?: string } | undefined;
    const rawMotion =
      this.skin.variants?.temperament ?? curDesign?.motion ?? "mellow";
    const motion = (
      rawMotion === "spry" || rawMotion === "steady" || rawMotion === "classic"
        ? rawMotion
        : "mellow"
    ) as "mellow" | "spry" | "steady" | "classic";
    const nextDesign = validateBloubDesign({
      version: 1,
      motion,
      shapeSpec,
    });
    const nextSkin: Skin = {
      ...this.skin,
      design: nextDesign,
      ...(this.skin.rigConfig?.shape !== undefined
        ? { rigConfig: { ...this.skin.rigConfig, shape: -1 } }
        : {}),
    };
    this.engine.setCharacter(
      {
        skin: nextSkin,
        rigConfig: { ...this.config, shape: -1 },
        pose: this.pose,
      },
      this.time,
      { restart: false },
    );
    this.changed();
  }
  resetSkinDefaults() {
    const presetMatch = characterPresets.find(
      (p) => p.design && `preset-${p.id}` === this.skin.id,
    );
    if (presetMatch) {
      const defaults = createCharacterPetConfig(presetMatch);
      this.engine.setCharacter(
        {
          skin: defaults.skin,
          rigConfig: defaults.rigConfig,
          pose: this.pose,
        },
        this.time,
        { restart: false },
      );
      this.clearStatus();
      this.changed();
      return;
    }
    this.choose(this.entry.skins.find((s) => s.id === this.skin.id) ?? this.skin);
  }
  setPose(pose: RigPose) {
    if (this.activeIntent) {
      this.activeIntent = null;
      this.engine.react("idle", this.time);
    }
    this.engine.setPose({ ...this.pose, ...pose }, this.time);
    this.timelineStart = this.time;
    this.changed();
  }
  state(index: number) {
    this.setPose({ state: index });
  }
  emitCue(kind: CueKind, text?: string) {
    this.playing = true;
    this.engine.emitCue(
      {
        kind,
        mount: "head.crown",
        ...(text ? { text } : {}),
      },
      this.time,
    );
    if (kind === "alert" || kind === "burst") {
      this.engine.impulse({ y: -1.15, squash: -0.52 }, this.time);
    } else if (kind === "sweat") {
      this.engine.impulse({ x: -0.25, y: 0.62, squash: 0.35 }, this.time);
    } else {
      this.engine.impulse({ y: -0.68, squash: -0.3 }, this.time);
    }
    this.changed();
  }
  color(key: string, value: string) {
    let nextSkin: Skin = { ...this.skin, colors: { ...this.skin.colors, [key]: value } };
    // Choosing a solid body color clears an active body gradient so the solid swatch applies immediately
    if (key === "body" && nextSkin.surface?.gradient) {
      const { gradient: _g, ...restSurface } = nextSkin.surface;
      if (Object.keys(restSurface).length > 0) {
        nextSkin = { ...nextSkin, surface: restSurface };
      } else {
        const { surface: _s, ...restSkin } = nextSkin;
        nextSkin = restSkin;
      }
    }
    this.engine.setCharacter(
      {
        skin: nextSkin,
        rigConfig: this.config,
        pose: this.pose,
      },
      this.time,
      { restart: false },
    );
    this.changed();
  }
  setSurfaceGradient(gradient: SurfaceGradient | null, silent = false) {
    const prev = this.skin.surface ?? {};
    const nextSurface: SkinSurfaceStyle = {
      ...(prev.params ? { params: prev.params } : {}),
      ...(gradient ? { gradient } : {}),
    };
    const nextSkin: Skin =
      nextSurface.gradient || nextSurface.params
        ? { ...this.skin, surface: nextSurface }
        : (() => {
            const { surface: _removed, ...rest } = this.skin;
            return rest;
          })();
    this.engine.setCharacter(
      { skin: nextSkin, rigConfig: this.config, pose: this.pose },
      this.time,
      { restart: false },
    );
    this.changed(
      silent ? undefined : gradient ? "已切换身体多色渐变" : "已切回身体纯色",
    );
  }
  setSurfaceParam<K extends keyof SurfaceParams>(key: K, value: SurfaceParams[K] | undefined) {
    const prev = this.skin.surface ?? {};
    const nextParams: SurfaceParams = { ...(prev.params ?? {}) };
    if (value === undefined) delete nextParams[key];
    else nextParams[key] = value;
    const nextSurface: SkinSurfaceStyle = {
      ...(prev.gradient ? { gradient: prev.gradient } : {}),
      ...(Object.keys(nextParams).length ? { params: nextParams } : {}),
    };
    const nextSkin: Skin =
      nextSurface.gradient || nextSurface.params
        ? { ...this.skin, surface: nextSurface }
        : (() => {
            const { surface: _removed, ...rest } = this.skin;
            return rest;
          })();
    this.engine.setCharacter(
      { skin: nextSkin, rigConfig: this.config, pose: this.pose },
      this.time,
      { restart: false },
    );
    this.changed();
  }
  resetSurfaceParams() {
    if (!this.skin.surface?.params) return;
    const { params: _removed, ...restSurface } = this.skin.surface;
    const nextSkin: Skin = restSurface.gradient
      ? { ...this.skin, surface: restSurface }
      : (() => {
          const { surface: _s, ...restSkin } = this.skin;
          return restSkin;
        })();
    this.engine.setCharacter(
      { skin: nextSkin, rigConfig: this.config, pose: this.pose },
      this.time,
      { restart: false },
    );
    this.changed("已重置材质微调参数");
  }
  resetSurfaceStyle() {
    if (!this.skin.surface) return;
    const { surface: _removed, ...rest } = this.skin;
    this.engine.setCharacter(
      { skin: rest, rigConfig: this.config, pose: this.pose },
      this.time,
      { restart: false },
    );
    this.changed("已重置体表渐层与材质参数");
  }
  setVariant(key: string, value: string) {
    let nextConfig = this.config;
    if (key === "eyes" && value !== (this.skin.variants?.eyes ?? "solid")) {
      const base = this.entry.skins.find((s) => s.id === this.skin.id);
      const nativeEyes = base?.variants?.eyes ?? "solid";
      const params = this.entry.rig.parameters;
      if (params.eyeWidth && params.eyeHeight) {
        if (value === "socket") {
          if (nativeEyes === "socket" && base?.rigConfig) {
            nextConfig = {
              ...nextConfig,
              eyeWidth: base.rigConfig.eyeWidth ?? nextConfig.eyeWidth,
              eyeHeight: base.rigConfig.eyeHeight ?? nextConfig.eyeHeight,
              ...(params.eyeSpacing && base.rigConfig.eyeSpacing !== undefined
                ? { eyeSpacing: base.rigConfig.eyeSpacing }
                : {}),
            };
          } else {
            nextConfig = {
              ...nextConfig,
              eyeWidth: Math.max(nextConfig.eyeWidth ?? 0.17, 0.17),
              eyeHeight: Math.max(nextConfig.eyeHeight ?? 0.4, 0.4),
              ...(params.eyeSpacing
                ? { eyeSpacing: Math.min(nextConfig.eyeSpacing ?? 22, 22) }
                : {}),
            };
          }
        } else if (value === "solid") {
          if (nativeEyes === "solid" && base?.rigConfig) {
            nextConfig = {
              ...nextConfig,
              eyeWidth: base.rigConfig.eyeWidth ?? nextConfig.eyeWidth,
              eyeHeight: base.rigConfig.eyeHeight ?? nextConfig.eyeHeight,
              ...(params.eyeSpacing && base.rigConfig.eyeSpacing !== undefined
                ? { eyeSpacing: base.rigConfig.eyeSpacing }
                : {}),
            };
          } else {
            nextConfig = {
              ...nextConfig,
              eyeWidth: 0.18,
              eyeHeight: 0.28,
              ...(params.eyeSpacing ? { eyeSpacing: 22 } : {}),
            };
          }
        }
      }
    }
    this.engine.setCharacter(
      {
        skin: {
          ...this.skin,
          variants: { ...(this.skin.variants ?? {}), [key]: value },
        },
        rigConfig: nextConfig,
        pose: this.pose,
      },
      this.time,
      { restart: false },
    );
    this.changed();
  }
  wear(type: string, on: boolean) {
    const mount = parts.find((p) => p.attachment.id === type)?.attachment.mount;
    const next = this.attachments.filter(
      (a) =>
        a.type !== type &&
        (!on ||
          parts.find((p) => p.attachment.id === a.type)?.attachment.mount !==
            mount),
    );
    if (on) next.push({ id: type, type, version: 1 });
    registry.export(this.engine, next);
    this.attachments = next;
    this.syncHandGuide({ style: "pop" });
    let statusMessage: string | undefined;
    if (mount === "character.prop") {
      this.propBurst = null;
      this.propDemoElapsed = 0;
      this.activePropState = "idle";
      this.engine.clearPropState(this.time);
      if (on) {
        const autoHands = this.ensurePawsEnabled();
        if (!this.deskInputActive) {
          this.propDemoActive = true;
          this.playing = true;
          if (!this.privacyPreview) {
            this.stepPropInteraction(0.1);
          }
        }
        const spec = getPropInteractionSpec(type);
        statusMessage = autoHands
          ? `已装备${spec.label}（已自动开启团团手与互动演示）`
          : `已装备${spec.label}，正在演示互动效果`;
      } else {
        this.propDemoActive = false;
      }
    }
    this.changed(statusMessage);
  }
  partParam(type: string, key: string, value: number) {
    const next = this.attachments.map((a) =>
      a.type === type
        ? { ...a, parameters: { ...a.parameters, [key]: value } }
        : a,
    );
    registry.export(this.engine, next);
    this.attachments = next;
    this.changed();
  }
  partColor(type: string, color?: string) {
    const next = this.attachments.map((a) => {
      if (a.type !== type) return a;
      if (!color) {
        const { color: _removed, ...rest } = a;
        return rest;
      }
      return { ...a, color };
    });
    registry.export(this.engine, next);
    this.attachments = next;
    this.changed();
  }
  createGifSampler() {
    const engine = new PetEngine(this.entry.rig, this.skin, {
      rigConfig: this.config,
      pose: this.pose,
      transitionDuration: 0,
    });
    if (this.activeIntent) engine.react(this.activeIntent, 0);
    const instances = this.attachmentInstances();
    engine.setHandGuide(resolveHandGuide(instances));
    engine.setPropStates(resolvePropStates(instances));
    if (this.activePropState !== "idle" && !this.privacyPreview) {
      engine.setPropState(this.activePropState, 0);
    }
    const demoSpec =
      this.activePropId && this.propDemoActive && !this.privacyPreview
        ? getPropInteractionSpec(this.activePropId)
        : null;
    const solver = new SecondaryMotionSolver();
    let prevT = -1;
    return (t: number) => {
      if (demoSpec) {
        const startT = prevT < 0 ? 0 : prevT;
        if (t > startT) {
          demoSpec.stepDemo(
            startT,
            t,
            (ev, at) => engine.handle(ev, at),
            t,
          );
        }
      }
      const base = engine.sample(t);
      const dt = prevT < 0 ? 0 : Math.max(0, t - prevT);
      prevT = t;
      const dyn = solver.step(base, dt);
      return composeAttachments(base, instances, t, dyn);
    };
  }
  async copyShareUrl() {
    const url = buildShareUrl(this.export());
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = url;
      textarea.style.cssText = "position:fixed;left:-9999px;opacity:0";
      document.body.append(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
    }
    this.changed("分享链接已复制");
    return url;
  }
  async exportPng() {
    try {
      await exportFramePng(this.frame(), this.skin.id + ".png", 1024);
      this.changed("已导出高清透明 PNG");
    } catch (err) {
      this.changed("PNG 导出失败：" + (err instanceof Error ? err.message : String(err)));
    }
  }
  async exportSpriteSheet(includeAtlas = false) {
    try {
      const itemDuration = Math.max(0.8, this.items[this.selectedItem]?.duration ?? 2.0);
      const count = 8;
      const fps = Math.max(4, Math.min(24, Math.round(count / itemDuration)));
      const samples = sampleTimeline(this.engine, {
        from: this.timelineStart,
        duration: count / fps,
        fps,
        attachments: this.attachmentInstances(),
        secondaryMotion: true,
        preserveState: true,
      });
      const sheet = renderSpriteSheet(
        samples.map((s) => s.frame),
        {
          cellWidth: 256,
          cellHeight: 256,
          columns: 4,
          fps,
          name: this.skin.id,
          createSurface: (w, h) => {
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            return c;
          },
        },
      );
      if (includeAtlas) {
        const atlasBlob = new Blob([JSON.stringify(sheet.atlas, null, 2)], {
          type: "application/json",
        });
        const atlasUrl = URL.createObjectURL(atlasBlob);
        const atlasLink = document.createElement("a");
        atlasLink.href = atlasUrl;
        atlasLink.download = `${this.skin.id}-atlas.json`;
        atlasLink.click();
        setTimeout(() => URL.revokeObjectURL(atlasUrl), 1000);
        this.changed("已导出引擎无关精灵图集 Atlas JSON（含帧坐标与挂载点）");
        return;
      }
      const blob = await new Promise<Blob>((resolve, reject) => {
        if (sheet.surface.convertToBlob) {
          sheet.surface.convertToBlob({ type: "image/png" }).then(resolve, reject);
        } else if (sheet.surface.toBlob) {
          sheet.surface.toBlob((b) => (b ? resolve(b) : reject(new Error("Empty blob"))), "image/png");
        } else {
          reject(new Error("Canvas export unavailable"));
        }
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${this.skin.id}-spritesheet.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.changed("已通过 Canvas2D 导出 8 帧透明精灵表 PNG");
    } catch (err) {
      this.changed("精灵表导出失败：" + (err instanceof Error ? err.message : String(err)));
    }
  }
  async exportGif() {
    if (this.exportingGif) return;
    this.exportingGif = true;
    this.changed("正在生成透明 GIF…");
    try {
      const itemDuration = this.items[this.selectedItem]?.duration ?? 2.4;
      await exportAnimatedGifFile(
        this.createGifSampler(),
        itemDuration,
        this.skin.id + ".gif",
        { size: 384, fps: 14 },
      );
      this.exportingGif = false;
      this.changed("已导出透明动态 GIF");
    } catch (err) {
      this.exportingGif = false;
      this.changed("GIF 导出失败：" + (err instanceof Error ? err.message : String(err)));
    }
  }
  applyPreset(preset: CharacterPreset) {
    const next = registry.resolve(createCharacterPetConfig(preset));
    this.engine = next.engine;
    this.sequence = "expression";
    this.cycling = false;
    this.attachments = next.config.attachments;
    this.propBurst = null;
    this.activePropState = "idle";
    this.propDemoElapsed = 0;
    this.propDemoActive = !!this.activePropId && !this.deskInputActive;
    this.time = 0;
    this.timelineStart = 0;
    this.changed(`已应用形象：${presetNames[preset.id] ?? preset.name}`);
  }
  shuffleAttachments() {
    const supportedMounts = Object.keys(this.entry.rig.mounts ?? {});
    const excludeSignature = this.attachments.map((a) => a.type).join(",");
    const next = generateMonochromeAttachments({
      supportedMounts,
      excludeSignature,
    });
    registry.export(this.engine, next);
    this.attachments = next;
    this.syncHandGuide({ style: "pop" });
    this.changed("已随机搭配饰品");
  }
  shuffleCharacter() {
    const next = registry.resolve(generateCharacterPetConfig());
    this.engine = next.engine;
    this.sequence = "expression";
    this.cycling = false;
    this.activeIntent = null;
    this.privacyPreview = false;
    this.domActivityCtrl?.setPrivacy(false);
    this.attachments = next.config.attachments;
    this.propBurst = null;
    this.activePropState = "idle";
    this.propDemoElapsed = 0;
    this.propDemoActive = !!this.activePropId && !this.deskInputActive;
    this.time = 0;
    this.timelineStart = 0;
    this.changed(`已随机生成：${next.config.skin.name}`);
  }
  clearAttachments() {
    if (!this.attachments.length) return;
    this.attachments = [];
    this.syncHandGuide({ style: "pop" });
    this.propDemoActive = false;
    this.propBurst = null;
    if (this.activePropState !== "idle") {
      this.activePropState = "idle";
      this.engine.clearPropState(this.time);
    }
    this.propDemoElapsed = 0;
    this.changed("已清空饰品");
  }
  attachmentInstances() {
    return this.attachments.map((a) => ({
      id: a.id,
      parameters: a.parameters,
      ...(a.color ? { color: a.color } : {}),
      attachment: parts.find((p) => p.attachment.id === a.type)!.attachment,
    }));
  }
  baseFrame() {
    this.syncSequence();
    return this.engine.sample(this.time);
  }
  composeFrame(
    base: ReturnType<PetEngine["sample"]>,
    dynamics?: MountDynamicsMap,
  ) {
    return this.wardrobe.compose(base, this.time, dynamics);
  }
  frame(dynamics?: MountDynamicsMap) {
    return this.composeFrame(this.baseFrame(), dynamics);
  }
  setMarkings(markings: readonly SurfaceMark[]) {
    const nextSkin: Skin = markings.length
      ? { ...this.skin, markings: structuredClone(markings) as SurfaceMark[] }
      : (() => {
          const { markings: _removed, ...rest } = this.skin;
          return rest;
        })();
    this.engine.setCharacter(
      { skin: nextSkin, rigConfig: this.config, pose: this.pose },
      this.time,
      { restart: false },
    );
    this.changed(markings.length ? `已同步 ${markings.length} 处体表涂鸦` : "已清空体表涂鸦");
  }
  seek(value: number) {
    this.time = Math.max(0, Math.min(value, this.duration - 0.0001));
    this.timelineStart = 0;
    this.engine = new PetEngine(this.entry.rig, this.skin, {
      rigConfig: this.config,
      pose: this.pose,
      transitionDuration: 0,
    });
    if (this.activeIntent && !this.cycling) {
      this.engine.react(this.activeIntent, 0);
    }
    if (this.privacyPreview) {
      this.engine.handle({ type: "privacy", active: true }, this.time);
    }
    this.syncHandGuide();
    if (this.activePropState !== "idle") {
      this.engine.setPropState(this.activePropState, 0);
    }
    if (this.cycling) {
      let remaining = this.time;
      const position = this.items.findIndex((item) => {
        if (remaining < item.duration - 1e-8) return true;
        remaining -= item.duration;
        return false;
      });
      this.applyItem(Math.max(0, position), Math.max(0, this.time - remaining));
    }
    this.timelineStart = 0;
    this.changed();
  }
  restart() {
    this.seek(0);
  }
  saveDraft() {
    if (!projectMode) return;
    const base =
      this.entry.skins.find((s) => s.id === this.skin.id) ?? this.skin;
    const defaults = Object.fromEntries(
      Object.entries(this.entry.rig.parameters).map(([k, r]) => [
        k,
        base.rigConfig?.[k] ?? r.default,
      ]),
    );
    const variantDiff = Object.fromEntries(
      Object.entries(this.skin.variants ?? {}).filter(
        ([k, v]) => v !== base.variants?.[k],
      ),
    );
    sessionStorage.setItem(
      "mofli.draft:" + projectKey,
      JSON.stringify({
        skinId: base.id,
        ...(!sourceSkinIds.has(base.id) ? { customSkin: base } : {}),
        colors: Object.fromEntries(
          Object.entries(this.skin.colors).filter(
            ([k, v]) => v !== base.colors[k],
          ),
        ),
        ...(Object.keys(variantDiff).length ? { variants: variantDiff } : {}),
        ...(this.skin.design !== base.design && this.skin.design !== undefined
          ? { design: this.skin.design }
          : {}),
        ...(this.skin.surface !== base.surface && this.skin.surface !== undefined
          ? { surface: this.skin.surface }
          : {}),
        ...(this.skin.markings?.length ? { markings: this.skin.markings } : {}),
        rigConfig: Object.fromEntries(
          Object.entries(this.config).filter(([k, v]) => v !== defaults[k]),
        ),
        pose: this.pose,
        attachments: this.attachments,
      }),
    );
  }
}
export const model = new StudioModel();
