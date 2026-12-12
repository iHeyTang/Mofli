import { AccessoryCard } from "./accessory-card.js";
import { CreatePet } from "./create-pet.js";
import { Fragment, useState, useEffect, useRef } from "react";
import { Chip, Tabs, Select, Label, ListBox } from "@heroui/react";
import type { CueKind, SurfaceGradient } from "@mofli/core";
import {
  RotateCcw,
  Play,
  Pause,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Box,
  Check,
  Plus,
  Minus,
  Smile,
  X,
  Shuffle,
  Download,
  Image as ImageIcon,
  Film,
  Share2,
  Mic,
  Radio,
  Keyboard,
  EyeOff,
  Layers,
} from "lucide-react";
import {
  catalog,
  parts,
  sourceSkinIds,
  characterPresets,
  createCharacterPetConfig,
  declarativeShapeOptions,
  validateBloubDesign,
  presetNames,
  accessoryLabel,
  propStateLabel,
} from "./catalog.js";
import { exportFrameSvg } from "./files.js";
import { buildColorWheelGradient } from "./color-wheel.js";
import { GradientWheelEditor } from "./gradient-wheel.js";
import {
  useModel,
  Action,
  Thumbnail,
  Range,
  PetStage,
  PlaybackSlider,
} from "./components.js";
const ACCESSORY_COLOR_SWATCHES: readonly { name: string; hex: string }[] = [
  { name: "石榴红", hex: "#d85c5c" },
  { name: "落日橘", hex: "#e0824a" },
  { name: "蜂蜜黄", hex: "#dfa547" },
  { name: "海沫青", hex: "#3caea6" },
  { name: "晴空蓝", hex: "#4492d6" },
  { name: "蔷薇粉", hex: "#db6795" },
];
const mountNames: Record<string, string> = {
  "body.pattern": "身体花纹",
  "face.eyes": "自定义眼型",
  "head.crown": "头顶中央",
  "head.sides": "耳饰",
  "head.eyes": "眼部",
  "head.mouth": "面部",
  "head.lower.front": "下缘中央",
  "head.forehead": "额头",
  "head.cheeks": "双颊",
  "head.lower.sides": "下缘两侧",
  "character.orbit": "角色环绕",
  "character.prop": "互动道具",
};
const materialNames: Record<string, string> = {
  matte: "哑光",
  fluffy: "毛茸茸",
  felt: "羊毛毡",
  velvet: "丝绒",
  clay: "软陶",
  vinyl: "磨砂",
  ceramic: "素陶",
  paper: "版画",
};
function Library({ mode }: { mode?: "skins" | "parts" } = {}) {
  const m = useModel();
  const [selectedTab, setTab] = useState<"skins" | "parts">("skins");
  const [libraryFilter, setLibraryFilter] = useState<
    "all" | "base" | "species" | "style"
  >("all");
  const tab = mode ?? selectedTab;
  const shapeSpecKey = (skin: { design?: unknown }) =>
    JSON.stringify(
      (skin.design as { shapeSpec?: unknown } | undefined)?.shapeSpec ?? "",
    );
  const availablePresets = characterPresets
    .map((preset) => {
      const entry = catalog.find((c) =>
        c.skins.some((s) => s.id === preset.skinId),
      );
      const baseSkin = entry?.skins.find((s) => s.id === preset.skinId);
      const resolved = preset.attachments.map((ref) => ({
        id: ref.id,
        parameters: ref.parameters,
        color: ref.color,
        attachment: parts.find((p) => p.attachment.id === ref.type)?.attachment,
      }));
      if (!entry || !baseSkin || resolved.some((r) => !r.attachment)) return null;
      const presetConfig = createCharacterPetConfig(preset);
      return {
        preset,
        rig: entry.rig,
        skin: presetConfig.skin,
        rigConfig: presetConfig.rigConfig,
        attachments: resolved as {
          id: string;
          parameters?: Record<string, number>;
          color?: string;
          attachment: NonNullable<(typeof resolved)[number]["attachment"]>;
        }[],
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  const customSkins = m.entry.skins.filter((s) => !sourceSkinIds.has(s.id));
  const starterSkins = m.entry.skins.filter((s) => sourceSkinIds.has(s.id));
  const speciesPresets = availablePresets.filter((item) =>
    Boolean(item.preset.design),
  );
  const stylePresets = availablePresets.filter((item) => !item.preset.design);
  const currentSignature = [
    m.skin.id,
    (m.skin.colors.body ?? "").toLowerCase(),
    m.skin.variants?.material ?? "matte",
    shapeSpecKey(m.skin),
    ...m.attachments.map((a) => a.type).sort(),
  ].join("|");
  const currentMatchesPreset = availablePresets.some(({ preset, skin }) => {
    const sig = [
      skin.id,
      (skin.colors.body ?? "").toLowerCase(),
      skin.variants?.material ?? "matte",
      shapeSpecKey(skin),
      ...preset.attachments.map((a) => a.type).sort(),
    ].join("|");
    return currentSignature === sig;
  });

  const showBases = libraryFilter === "all" || libraryFilter === "base";
  const showSpecies = libraryFilter === "all" || libraryFilter === "species";
  const showStyles = libraryFilter === "all" || libraryFilter === "style";

  const renderSkinTile = (skin: (typeof m.entry.skins)[number]) => {
    const active =
      m.skin.id === skin.id &&
      !currentMatchesPreset &&
      (m.attachments.length === 0 || !sourceSkinIds.has(skin.id));
    return (
      <button
        type="button"
        className="preset-tile"
        key={skin.id}
        data-skin={skin.id}
        aria-pressed={active}
        onClick={() => m.choose(skin)}
      >
        <Thumbnail
          rig={m.entry.rig}
          skin={skin}
          config={
            skin.id === "bloub-reference" && !skin.rigConfig?.customFace
              ? { customFace: 1, faceYaw: 0, facePitch: 0, faceRoll: 0 }
              : skin.rigConfig
          }
          pose={{ state: 0 }}
        />
        <strong>{skin.name}</strong>
        {active && <Check size={12} aria-hidden="true" />}
      </button>
    );
  };

  const renderPresetTile = ({
    preset,
    rig,
    skin,
    rigConfig,
    attachments,
  }: (typeof availablePresets)[number]) => {
    const mat = skin.variants?.material ?? "matte";
    const sig = [
      skin.id,
      (skin.colors.body ?? "").toLowerCase(),
      mat,
      shapeSpecKey(skin),
      ...preset.attachments.map((a) => a.type).sort(),
    ].join("|");
    const active = currentSignature === sig;
    const label = presetNames[preset.id] ?? preset.name;
    return (
      <button
        type="button"
        key={preset.id}
        className="preset-tile"
        data-preset={preset.id}
        aria-pressed={active}
        title={`${label} · ${materialNames[mat] ?? mat}`}
        onClick={() => m.applyPreset(preset)}
      >
        <Thumbnail
          rig={rig}
          skin={skin}
          config={rigConfig}
          pose={{ state: 0, expression: -1 }}
          attachments={attachments}
        />
        <strong>{label}</strong>
        {active && <Check size={12} aria-hidden="true" />}
      </button>
    );
  };

  return (
    <>
      <div className="panel-heading">
        <span>
          {mode === "skins"
            ? "选择角色"
            : mode === "parts"
              ? "搭配饰品"
              : "素材库"}
        </span>
        <Shapes size={15} />
      </div>
      {!mode && (
        <div className="segmented">
          <button
            aria-pressed={tab === "skins"}
            onClick={() => setTab("skins")}
          >
            <Shapes size={14} />
            角色
          </button>
          <button
            aria-pressed={tab === "parts"}
            onClick={() => setTab("parts")}
          >
            <Sparkles size={14} />
            饰品
          </button>
        </div>
      )}
      {tab === "skins" ? (
        <>
          <CreatePet />
          {catalog.length > 1 && (
            <Select
              className="rig-select-field"
              value={m.skin.rig}
              onChange={(key) => {
                const entry = catalog.find((c) => c.rig.id === key);
                if (entry) m.choose(entry.skins[0]);
              }}
            >
              <Label>骨架</Label>
              <Select.Trigger id="rig-select">
                <Select.Value />
                <Select.Indicator />
              </Select.Trigger>
              <Select.Popover className="studio-select-popover">
                <ListBox aria-label="骨架">
                  {catalog.map((entry) => (
                    <ListBox.Item
                      id={entry.rig.id}
                      key={entry.rig.id}
                      textValue={entry.name}
                    >
                      {entry.name}
                      <ListBox.ItemIndicator />
                    </ListBox.Item>
                  ))}
                </ListBox>
              </Select.Popover>
            </Select>
          )}
          <select
            id="skin-select"
            className="sr-only"
            aria-label="兼容皮肤"
            value={m.skin.id}
            onChange={(e) =>
              m.choose(m.entry.skins.find((s) => s.id === e.target.value)!)
            }
          >
            {[
              ...m.entry.skins,
              ...(m.entry.skins.some((s) => s.id === m.skin.id)
                ? []
                : [m.skin]),
            ].map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <section className="unified-library-section" aria-label="形象库">
            <div className="section-caption preset-heading">
              <span>形象库</span>
              <Action
                id="shuffle-character"
                title="随机生成形象"
                onPress={() => m.shuffleCharacter()}
              >
                <Shuffle size={12} />
                随机
              </Action>
            </div>
            <div
              className="library-filter-bar"
              role="group"
              aria-label="形象分类"
            >
              {(
                [
                  ["all", "全部"],
                  ["base", "素体"],
                  ["species", "创意造型"],
                  ["style", "风格穿搭"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className="library-filter-pill"
                  aria-pressed={libraryFilter === id}
                  onClick={() => setLibraryFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="preset-list">
              {showBases && customSkins.map(renderSkinTile)}
              {showBases && starterSkins.map(renderSkinTile)}
              {showSpecies && speciesPresets.map(renderPresetTile)}
              {showStyles && stylePresets.map(renderPresetTile)}
            </div>
          </section>
        </>
      ) : (
        <>
          <div className="section-caption">
            可挂载饰品
            <span>{parts.length.toString().padStart(2, "0")}</span>
          </div>
          <div className="accessory-actions">
            <Action
              id="shuffle-parts"
              title="随机搭配饰品"
              onPress={() => m.shuffleAttachments()}
            >
              <Shuffle size={13} />
              随机搭配
            </Action>
            {m.attachments.length > 0 && (
              <Action
                id="clear-parts"
                title="清空饰品"
                onPress={() => m.clearAttachments()}
              >
                <X size={13} />
                清空
              </Action>
            )}
          </div>
          <div className="attachment-list">
            {Array.from(
              new Set([
                ...Object.keys(mountNames),
                ...parts.map((p) => p.attachment.mount),
              ]),
            ).map((mount) => {
              const options = parts.filter((p) => p.attachment.mount === mount);
              if (!options.length) return null;
              const selected = options.find((p) =>
                m.attachments.some((a) => a.type === p.attachment.id),
              );
              const worn = m.attachments.find(
                (a) => a.type === selected?.attachment.id,
              );
              return (
                <section
                  className="attachment-group"
                  aria-label={mountNames[mount] ?? mount}
                  key={mount}
                >
                  <div className="attachment-group-heading">
                    <h3>{mountNames[mount] ?? mount}</h3>
                    {selected ? (
                      <Action
                        title={`移除${mountNames[mount] ?? mount}饰品`}
                        onPress={() => m.wear(selected.attachment.id, false)}
                      >
                        <X size={12} />
                      </Action>
                    ) : (
                      <span>{options.length} 款</span>
                    )}
                  </div>
                  <div className="attachment-options">
                    {options.map(({ name, attachment: a }) => {
                      const label = accessoryLabel(a.id, name);
                      const checked = !!m.attachments.find(
                          (p) => p.type === a.id,
                        ),
                        enabled = !!m.entry.rig.mounts?.[a.mount];
                      return (
                        <AccessoryCard
                          id={"wear-" + a.id}
                          name={label}
                          key={a.id}
                          checked={checked}
                          enabled={enabled}
                          onChange={(value) => {
                            try {
                              m.wear(a.id, value);
                            } catch (err) {
                              m.changed(String(err));
                            }
                          }}
                        >
                          {enabled ? (
                            <Thumbnail
                              rig={m.entry.rig}
                              skin={
                                a.slot === "body.surface" ||
                                a.slot === "stage.under-hands" ||
                                a.slot === "stage.over-hands"
                                  ? {
                                      ...m.skin,
                                      variants: {
                                        ...(m.skin.variants ?? {}),
                                        material: "matte",
                                      },
                                    }
                                  : m.skin
                              }
                              pose={{ state: 0 }}
                              attachment={a}
                              attachmentColor={checked ? worn?.color : undefined}
                              accessoryOnly
                            />
                          ) : (
                            <Sparkles size={23} />
                          )}
                        </AccessoryCard>
                      );
                    })}
                  </div>
                  {selected && worn && (
                    <div
                      className="accessory-color-bar"
                      role="group"
                      aria-label={`${accessoryLabel(selected.attachment.id, selected.name)}配色`}
                    >
                      <div className="accessory-color-head">
                        <span>饰品配色</span>
                        <div className="accessory-color-controls">
                          <button
                            type="button"
                            className="accessory-color-follow"
                            aria-pressed={!worn.color}
                            onClick={() =>
                              m.partColor(selected.attachment.id, undefined)
                            }
                          >
                            随主体
                          </button>
                          <input
                            className="accessory-color-picker"
                            type="color"
                            aria-label={`${accessoryLabel(selected.attachment.id, selected.name)}自定义颜色`}
                            value={worn.color ?? m.skin.colors.body ?? "#20231f"}
                            onChange={(e) =>
                              m.partColor(selected.attachment.id, e.target.value)
                            }
                          />
                        </div>
                      </div>
                      <div className="accessory-color-swatches">
                        {ACCESSORY_COLOR_SWATCHES.map((swatch) => {
                          const active =
                            worn.color?.toLowerCase() === swatch.hex.toLowerCase();
                          return (
                            <button
                              key={swatch.hex}
                              type="button"
                              className="color-swatch"
                              data-accessory-color={swatch.hex}
                              style={{ backgroundColor: swatch.hex }}
                              title={`${swatch.name} ${swatch.hex.toUpperCase()}`}
                              aria-label={`饰品颜色：${swatch.name}`}
                              aria-pressed={active}
                              onClick={() =>
                                m.partColor(selected.attachment.id, swatch.hex)
                              }
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {selected &&
                    worn &&
                    Object.entries(selected.attachment.parameters ?? {}).map(
                      ([key, r]) => (
                        <Range
                          key={key}
                          id={
                            selected.attachment.id === "hat" &&
                            key === "hoverHeight"
                              ? "hat-height"
                              : selected.attachment.id + "-" + key
                          }
                          label={
                            key === "hoverHeight"
                              ? "悬浮高度"
                              : key === "size"
                                ? "尺寸"
                                : key
                          }
                          min={r.min}
                          max={r.max}
                          value={worn.parameters?.[key] ?? r.default}
                          onChange={(v) =>
                            m.partParam(selected.attachment.id, key, v)
                          }
                        />
                      ),
                    )}
                </section>
              );
            })}
          </div>
          <div className="library-note">
            <Sparkles size={18} />
            <p>
              不同位置可组合佩戴。
              <br />
              <span>同一位置选择新款会替换旧款。</span>
            </p>
          </div>
        </>
      )}
    </>
  );
}
const BODY_GRADIENT_PRESETS: ReadonlyArray<{
  id: string;
  name: string;
  gradient: SurfaceGradient;
}> = [
  {
    id: "sunset",
    name: "日落珊瑚",
    gradient: {
      kind: "linear",
      angle: 72,
      stops: [
        { offset: 0, color: "#f6aa6e" },
        { offset: 0.5, color: "#ea766e" },
        { offset: 1, color: "#c25684" },
      ],
    },
  },
  {
    id: "matcha-cream",
    name: "春芽抹茶",
    gradient: {
      kind: "linear",
      angle: 76,
      stops: [
        { offset: 0, color: "#c2d48a" },
        { offset: 0.5, color: "#80b87d" },
        { offset: 1, color: "#45927a" },
      ],
    },
  },
  {
    id: "starry",
    name: "星夜靛紫",
    gradient: {
      kind: "linear",
      angle: 70,
      stops: [
        { offset: 0, color: "#689ee2" },
        { offset: 0.5, color: "#6c72cc" },
        { offset: 1, color: "#6e4b9c" },
      ],
    },
  },
  {
    id: "toast-crust",
    name: "焦糖蜂蜜",
    gradient: {
      kind: "radial",
      center: { x: -0.1, y: -0.14 },
      radius: 1.15,
      stops: [
        { offset: 0, color: "#edd086" },
        { offset: 0.55, color: "#dda055" },
        { offset: 1, color: "#b76e3e" },
      ],
    },
  },
  {
    id: "sea-mint",
    name: "海盐晴蓝",
    gradient: {
      kind: "linear",
      angle: 74,
      stops: [
        { offset: 0, color: "#7cd7ca" },
        { offset: 0.5, color: "#4ab6ce" },
        { offset: 1, color: "#4289c9" },
      ],
    },
  },
  {
    id: "peach-glow",
    name: "樱桃奶桃",
    gradient: {
      kind: "radial",
      center: { x: -0.1, y: -0.16 },
      radius: 1.15,
      stops: [
        { offset: 0, color: "#f8bca6" },
        { offset: 0.55, color: "#ec9294" },
        { offset: 1, color: "#cc6c8e" },
      ],
    },
  },
];

function gradientPreviewCss(g: SurfaceGradient): string {
  const stops = g.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(", ");
  return g.kind === "radial"
    ? `radial-gradient(circle at 50% 42%, ${stops})`
    : `linear-gradient(${(g.angle ?? 90) + 90}deg, ${stops})`;
}

const BODY_COLOR_SWATCHES: readonly { name: string; hex: string }[] = [
  { name: "经典黑", hex: "#20231f" },
  { name: "雾蓝灰", hex: "#6e7b8a" },
  { name: "奶咖棕", hex: "#a87654" },
  { name: "石榴红", hex: "#d85c5c" },
  { name: "落日橘", hex: "#e0824a" },
  { name: "蜂蜜黄", hex: "#dfa547" },
  { name: "青草绿", hex: "#4ab370" },
  { name: "海沫青", hex: "#3caea6" },
  { name: "晴空蓝", hex: "#4492d6" },
  { name: "牛仔蓝", hex: "#556ec7" },
  { name: "香芋紫", hex: "#8c6cc9" },
  { name: "蔷薇粉", hex: "#db6795" },
];
function Inspector({ mobile = false }: { mobile?: boolean } = {}) {
  const m = useModel();
  const labels: Record<string, string> = {
    bodyWidth: "体宽",
    bodyHeight: "体高",
    pawSize: "团团手大小",
    eyeWidth: "眼宽",
    eyeHeight: "眼高",
    eyeSpacing: "眼间距",
    faceYaw: "左右偏转",
    facePitch: "上下俯仰",
    faceRoll: "默认歪头",
  };
  const currentShapeSpec = (
    m.skin.design as { shapeSpec?: unknown } | undefined
  )?.shapeSpec;
  const currentSpecJson = currentShapeSpec
    ? JSON.stringify(currentShapeSpec)
    : "";
  const matchedSpecOption = currentSpecJson
    ? declarativeShapeOptions.find(
        (opt) => JSON.stringify(opt.shapeSpec) === currentSpecJson,
      )
    : undefined;
  const hasCustomContour = Boolean(currentShapeSpec);
  const usingDeclarativeShape = hasCustomContour && (m.config.shape ?? -1) < 0;
  const defaultShape = hasCustomContour
    ? -1
    : (m.entry.skins.find((s) => s.id === m.skin.id)?.rigConfig?.shape ??
      m.entry.rig.parameters.shape?.default ??
      0);
  const specPreviewSkin = (shapeSpec: (typeof declarativeShapeOptions)[number]["shapeSpec"]) => ({
    ...m.skin,
    design: validateBloubDesign({ version: 1, motion: "mellow", shapeSpec }),
    ...(m.skin.rigConfig?.shape !== undefined
      ? { rigConfig: { ...m.skin.rigConfig, shape: -1 } }
      : {}),
  });
  const inspectorShapes = [
    ...m.shapeOptions.filter((s) => s.index >= 8),
    ...m.shapeOptions.filter((s) => s.index < 8),
  ];
  const selectedShapeKey = usingDeclarativeShape
    ? (matchedSpecOption?.id ?? "spec:custom")
    : String((m.config.shape ?? -1) < 0 ? 0 : (m.config.shape ?? 0));
  const activeTemperament =
    m.skin.variants?.temperament ??
    (m.skin.design as { motion?: string } | undefined)?.motion ??
    "classic";
  return (
    <>
      <div className="panel-heading">
        <span>角色属性</span>
        <SlidersHorizontal size={15} />
      </div>
      <div className="inspector-identity">
        <Thumbnail
          rig={m.entry.rig}
          skin={m.skin}
          config={m.config}
          pose={{ state: 0 }}
        />
        <div>
          <strong>{m.skin.name}</strong>
          <small>{m.entry.name} 骨架</small>
        </div>
      </div>
      <section className="inspector-section">
        <h3>外观色彩</h3>
        <div className="color-list">
          {Object.entries(m.skin.colors).map(([key, value]) => (
            <Fragment key={key}>
              <label>
                <span>
                  {(
                    {
                      body: "身体",
                      paper: "画布",
                      face: "五官",
                      accent: "点缀",
                      accessory: "饰品",
                    } as Record<string, string>
                  )[key] ?? key}
                </span>
                <span className="color-value">
                  {key === "body" && m.skin.surface?.gradient
                    ? "多色渐变"
                    : value.toUpperCase()}
                  <input
                    id={key === "body" ? "ink" : key}
                    type="color"
                    title={key === "body" ? "点击自选纯色" : undefined}
                    value={value}
                    onChange={(e) => m.color(key, e.target.value)}
                  />
                </span>
              </label>
              {key === "body" && (
                <div className="body-fill-picker">
                  <div
                    className="body-color-swatches"
                    role="group"
                    aria-label="身体推荐配色"
                  >
                    {BODY_COLOR_SWATCHES.map((swatch) => {
                      const active =
                        !m.skin.surface?.gradient &&
                        value.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          className="color-swatch"
                          data-color={swatch.hex}
                          style={{ backgroundColor: swatch.hex }}
                          title={`${swatch.name} ${swatch.hex.toUpperCase()}`}
                          aria-label={`身体颜色：${swatch.name}`}
                          aria-pressed={active}
                          onClick={() => m.color("body", swatch.hex)}
                        />
                      );
                    })}
                  </div>
                  <div
                    className="body-color-swatches body-gradient-swatches"
                    role="group"
                    aria-label="身体渐变配色"
                  >
                    {BODY_GRADIENT_PRESETS.map((preset) => {
                      const cur = m.skin.surface?.gradient;
                      const active =
                        Boolean(cur) &&
                        cur!.kind === preset.gradient.kind &&
                        cur!.stops.length === preset.gradient.stops.length &&
                        cur!.stops.every(
                          (s, i) =>
                            s.color.toLowerCase() ===
                            preset.gradient.stops[i]!.color.toLowerCase(),
                        );
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          className="color-swatch gradient-swatch"
                          data-gradient={preset.id}
                          style={{
                            backgroundImage: gradientPreviewCss(preset.gradient),
                          }}
                          title={`身体渐变：${preset.name}`}
                          aria-label={`身体渐变：${preset.name}`}
                          aria-pressed={active}
                          onClick={() =>
                            m.setSurfaceGradient(
                              active ? null : structuredClone(preset.gradient),
                            )
                          }
                        />
                      );
                    })}
                  </div>
                  {!m.skin.surface?.gradient ? (
                    <button
                      type="button"
                      className="gradient-custom-trigger"
                      data-gradient="custom"
                      onClick={() =>
                        m.setSurfaceGradient(
                          buildColorWheelGradient(value, 3, "linear", 72),
                        )
                      }
                    >
                      <Plus size={12} />
                      色环自定义渐变
                    </button>
                  ) : (
                    <GradientWheelEditor
                      gradient={m.skin.surface.gradient}
                      onChange={(next) => m.setSurfaceGradient(next, true)}
                    />
                  )}
                </div>
              )}
            </Fragment>
          ))}
        </div>
        {m.entry.rig.variants?.material && (
          <div className="inspector-control-group material-control-group">
            <span className="inspector-field-label">表面材质</span>
            <div
              className="segmented segmented-material"
              role="group"
              aria-label="表面材质"
            >
              {(
                [
                  ["matte", "哑光"],
                  ["fluffy", "毛茸茸"],
                  ["felt", "羊毛毡"],
                  ["velvet", "丝绒"],
                  ["clay", "软陶"],
                  ["vinyl", "磨砂"],
                  ["ceramic", "素陶"],
                  ["paper", "版画"],
                ] as const
              ).map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={(m.skin.variants?.material ?? "matte") === value}
                  onClick={() => m.setVariant("material", value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="inspector-control-group surface-tune-group">
          <div className="surface-tune-head">
            <span className="inspector-field-label">材质微调</span>
            {m.skin.surface?.params && (
              <button
                type="button"
                className="surface-tune-reset"
                onClick={() => m.resetSurfaceParams()}
              >
                重置
              </button>
            )}
          </div>
          {(m.skin.variants?.material ?? "matte") !== "matte" && (
            <>
              <Range
                label="质感细节"
                value={m.skin.surface?.params?.detail ?? 1}
                min={0}
                max={2}
                onChange={(v) => m.setSurfaceParam("detail", Math.round(v * 20) / 20)}
              />
              {((m.skin.variants?.material ?? "matte") === "fluffy" ||
                (m.skin.variants?.material ?? "matte") === "felt") && (
                <Range
                  label="绒毛蓬松"
                  value={m.skin.surface?.params?.fluff ?? 1}
                  min={0}
                  max={2}
                  onChange={(v) => m.setSurfaceParam("fluff", Math.round(v * 20) / 20)}
                />
              )}
              <Range
                label="光泽高光"
                value={m.skin.surface?.params?.sheen ?? 1}
                min={0}
                max={2}
                onChange={(v) => m.setSurfaceParam("sheen", Math.round(v * 20) / 20)}
              />
              <Range
                label="立体阴影"
                value={m.skin.surface?.params?.shading ?? 1}
                min={0}
                max={2}
                onChange={(v) => m.setSurfaceParam("shading", Math.round(v * 20) / 20)}
              />
            </>
          )}
          <Range
            label="轮廓描边"
            value={m.skin.surface?.params?.outlineWidth ?? 0}
            min={0}
            max={5}
            onChange={(v) =>
              m.setSurfaceParam("outlineWidth", v <= 0.05 ? 0 : Math.round(v * 10) / 10)
            }
          />
        </div>
        <Action onPress={() => m.resetSkinDefaults()}>
          <RotateCcw size={13} />
          恢复皮肤默认
        </Action>
      </section>
      {mobile && m.entry.rig.parameters.shape && (
        <section className="inspector-section">
          <h3>基础轮廓</h3>
          <div className="motion-strip">
            {[
              {
                index: defaultShape,
                name: "皮肤默认",
              },
              ...m.shapeOptions.filter((s) => s.index < 8),
              ...m.shapeOptions.filter(
                (s) => s.index >= 8 && s.index !== defaultShape,
              ),
            ].map((shape, index) => (
              <button
                key={index}
                className="motion-tile"
                data-shape={shape.index}
                aria-pressed={
                  !usingDeclarativeShape && m.config.shape === shape.index
                }
                onClick={() => m.setConfig({ shape: shape.index })}
              >
                <Thumbnail
                  rig={m.entry.rig}
                  skin={m.skin}
                  config={{ ...m.config, shape: shape.index }}
                  pose={{ state: 0, expression: -1 }}
                />
                <span>{shape.name}</span>
              </button>
            ))}
            {declarativeShapeOptions.map((opt) => (
              <button
                key={opt.id}
                className="motion-tile"
                data-shape-spec={opt.id}
                aria-pressed={selectedShapeKey === opt.id}
                onClick={() => m.setShapeSpec(opt.shapeSpec)}
              >
                <Thumbnail
                  rig={m.entry.rig}
                  skin={specPreviewSkin(opt.shapeSpec)}
                  config={{ ...m.config, shape: -1 }}
                  pose={{ state: 0, expression: -1 }}
                />
                <span>{opt.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="inspector-section" id="rig-parameters">
        <h3>形态参数</h3>
        {!mobile && m.entry.rig.parameters.shape && (
          <Select
            className="rig-select-field inspector-select-field"
            value={selectedShapeKey}
            onChange={(key) => {
              if (key === null) return;
              const str = String(key);
              if (str.startsWith("spec:")) {
                const found = declarativeShapeOptions.find((o) => o.id === str);
                if (found) m.setShapeSpec(found.shapeSpec);
                return;
              }
              m.setConfig({ shape: Number(str) });
            }}
          >
            <Label>基础轮廓</Label>
            <Select.Trigger id="shape-select">
              <Select.Value />
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover className="studio-select-popover">
              <ListBox aria-label="基础轮廓">
                {usingDeclarativeShape && !matchedSpecOption && (
                  <ListBox.Item
                    id="spec:custom"
                    key="spec:custom"
                    textValue="自定义轮廓"
                  >
                    <span className="shape-option">
                      <Thumbnail
                        rig={m.entry.rig}
                        skin={m.skin}
                        config={{ ...m.config, shape: -1 }}
                        pose={{ state: 0, expression: -1 }}
                      />
                      <span>自定义轮廓</span>
                    </span>
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                )}
                {inspectorShapes.map((shape) => (
                  <ListBox.Item
                    id={String(shape.index)}
                    key={shape.index}
                    textValue={shape.name}
                  >
                    <span className="shape-option">
                      <Thumbnail
                        rig={m.entry.rig}
                        skin={m.skin}
                        config={{ ...m.config, shape: shape.index }}
                        pose={{ state: 0, expression: -1 }}
                      />
                      <span>{shape.name}</span>
                    </span>
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                ))}
                {declarativeShapeOptions.map((opt) => (
                  <ListBox.Item id={opt.id} key={opt.id} textValue={opt.name}>
                    <span className="shape-option">
                      <Thumbnail
                        rig={m.entry.rig}
                        skin={specPreviewSkin(opt.shapeSpec)}
                        config={{ ...m.config, shape: -1 }}
                        pose={{ state: 0, expression: -1 }}
                      />
                      <span>{opt.name}</span>
                    </span>
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                ))}
              </ListBox>
            </Select.Popover>
          </Select>
        )}
        {m.entry.rig.variants?.temperament && (
          <div className="inspector-control-group">
            <span className="inspector-field-label">性格节奏</span>
            <div
              className="segmented segmented-compact"
              role="group"
              aria-label="性格节奏"
            >
              {(
                [
                  ["mellow", "柔和"],
                  ["spry", "灵动"],
                  ["steady", "稳重"],
                  ["classic", "经典"],
                ] as const
              ).map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={activeTemperament === value}
                  onClick={() => m.setVariant("temperament", value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {m.entry.rig.variants?.eyes && (() => {
          const customEyeParts = parts.filter(
            (p) => p.attachment.mount === "face.eyes",
          );
          const customEyeIds = new Set(customEyeParts.map((p) => p.attachment.id));
          const wornEye = m.attachments.find((a) => customEyeIds.has(a.type));
          const activeEyeVariant = wornEye
            ? null
            : (m.skin.variants?.eyes ?? "solid");
          return (
            <div className="inspector-control-group">
              <span className="inspector-field-label">眼睛样式</span>
              <div
                className="segmented segmented-compact"
                role="group"
                aria-label="眼睛样式"
                style={customEyeParts.length > 0 ? { marginBottom: "6px" } : undefined}
              >
                {(
                  [
                    ["solid", "实心眼"],
                    ["socket", "眼眶瞳孔"],
                    ["none", "素脸"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    type="button"
                    key={value}
                    aria-pressed={activeEyeVariant === value}
                    onClick={() => {
                      if (wornEye) m.wear(wornEye.type, false);
                      m.setVariant("eyes", value);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {customEyeParts.length > 0 && (
                <div
                  className="segmented segmented-compact"
                  role="group"
                  aria-label="自定义眼型"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: "4px",
                  }}
                >
                  {customEyeParts.map((part) => {
                    const active = wornEye?.type === part.attachment.id;
                    return (
                      <button
                        type="button"
                        key={part.attachment.id}
                        data-custom-eye={part.attachment.id}
                        aria-pressed={active}
                        style={{ fontSize: "11px" }}
                        onClick={() => m.wear(part.attachment.id, !active)}
                      >
                        {accessoryLabel(part.attachment.id, part.name)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}
        {m.entry.rig.variants?.hands && (
          <div className="inspector-control-group">
            <span className="inspector-field-label">肢体挂载 · 团团手</span>
            <div className="segmented" role="group" aria-label="团团手开关">
              {(
                [
                  ["none", "关闭"],
                  ["paws", "开启团团手"],
                ] as const
              ).map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  data-hands={value}
                  aria-pressed={(m.skin.variants?.hands ?? "none") === value}
                  onClick={() => m.setVariant("hands", value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {Object.entries(m.entry.rig.parameters)
          .filter(
            ([k]) =>
              ![
                "shape",
                "customFace",
                "faceYaw",
                "facePitch",
                "faceRoll",
              ].includes(k) &&
              (k !== "pawSize" || (m.skin.variants?.hands ?? "none") === "paws"),
          )
          .map(([k, r]) => (
            <Range
              key={k}
              label={labels[k] ?? k}
              value={m.config[k]}
              min={r.min}
              max={r.max}
              onChange={(v) => m.setConfig({ [k]: v })}
            />
          ))}
      </section>
      {m.entry.rig.parameters.faceYaw && (
        <section className="inspector-section" id="face-pose-parameters">
          <h3>面部默认姿态</h3>
          {(["faceYaw", "facePitch", "faceRoll"] as const).map((k) => {
            const r = m.entry.rig.parameters[k];
            return r ? (
              <Range
                key={k}
                label={labels[k] ?? k}
                value={m.config[k]}
                min={r.min}
                max={r.max}
                step={1}
                unit="°"
                onChange={(v) => m.setConfig({ [k]: v })}
              />
            ) : null;
          })}
        </section>
      )}
      <section className="inspector-section">
        <h3>当前装配</h3>
        <div className="assembly-row">
          <span className="assembly-dot" /> {m.skin.name}
        </div>
        {m.attachments.length ? (
          m.attachments.map((a) => {
            const entry = parts.find((p) => p.attachment.id === a.type)!;
            return (
              <div key={a.id} className="assembly-row">
                <span
                  className="assembly-dot"
                  style={a.color ? { backgroundColor: a.color } : undefined}
                />
                {accessoryLabel(a.type, entry.name)}
                <Action title="移除饰品" onPress={() => m.wear(a.type, false)}>
                  <X size={12} />
                </Action>
              </div>
            );
          })
        ) : (
          <p className="muted">尚未佩戴饰品</p>
        )}
      </section>
    </>
  );
}
type ActionGroup = {
  id: string;
  label: string;
  scenes: readonly string[] | null;
};
const ACTION_GROUPS: readonly ActionGroup[] = [
  { id: "all", label: "全部", scenes: null },
  { id: "body", label: "肢体", scenes: ["body"] },
  { id: "effect", label: "特效", scenes: ["effect"] },
];
const STUDIO_CUES: readonly {
  kind: CueKind;
  label: string;
  text?: string;
  posterTime: number;
}[] = [
  { kind: "sparkle", label: "闪光", posterTime: 0.42 },
  { kind: "heart", label: "爱心", posterTime: 0.42 },
  { kind: "star", label: "星星", posterTime: 0.42 },
  { kind: "note", label: "音符", posterTime: 0.44 },
  { kind: "sweat", label: "流汗", posterTime: 0.34 },
  { kind: "alert", label: "感叹", posterTime: 0.24 },
  { kind: "check", label: "完成", posterTime: 0.44 },
  { kind: "burst", label: "爆发", posterTime: 0.24 },
  { kind: "badge", label: "+10 徽章", text: "+10", posterTime: 0.38 },
];

function MotionDock({
  compact = false,
  modeOverride,
}: { compact?: boolean; modeOverride?: "cue" } = {}) {
  const m = useModel();
  const [cueTab, setCueTab] = useState(false);
  const tab: "expression" | "state" | "status" | "cue" =
    modeOverride === "cue" ? "cue" : !compact && cueTab ? "cue" : m.sequence;
  const dock = useRef<HTMLElement>(null);
  const [actionGroup, setActionGroup] = useState("all");
  const [height, setHeight] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("mofli-motion-dock-height"));
      return saved >= 140 && saved <= 520 ? saved : 240;
    } catch {
      return 240;
    }
  });
  const [maximum, setMaximum] = useState(520);
  const drag = useRef<{ y: number; height: number } | null>(null);
  const resize = (value: number) =>
    setHeight(Math.max(140, Math.min(maximum, value)));
  useEffect(() => {
    setActionGroup("all");
  }, [m.skin.rig]);
  useEffect(() => {
    if (m.cycling && actionGroup !== "all") setActionGroup("all");
  }, [m.cycling, actionGroup]);
  useEffect(() => {
    if (compact || !dock.current?.parentElement) return;
    const workspace = dock.current.parentElement;
    const observer = new ResizeObserver(() => {
      const limit = Math.max(140, Math.min(520, workspace.clientHeight - 280));
      setMaximum(limit);
      setHeight((value) => Math.min(value, limit));
    });
    observer.observe(workspace);
    return () => observer.disconnect();
  }, [compact]);
  useEffect(() => {
    if (!compact)
      try {
        localStorage.setItem("mofli-motion-dock-height", String(height));
      } catch {}
  }, [height, compact]);

  useEffect(() => {
    if (m.cycling)
      dock.current
        ?.querySelector('[aria-pressed="true"]')
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab, m.selectedItem, m.cycling]);
  const expressions = m.expressions;
  const actionGroups = ACTION_GROUPS;
  const currentGroup = actionGroups.find((g) => g.id === actionGroup);
  const visibleActions = m.actionStates
    .map((state, originalIndex) => ({ state, originalIndex }))
    .filter(
      ({ state }) =>
        !currentGroup?.scenes ||
        currentGroup.scenes.includes(state.scene ?? "effect"),
    );
  const activeState = m.states.find((s) => s.index === m.pose.state);
  const activeStatus =
    m.activeIntent === "speaking"
      ? m.statusStates.find((s) => s.id === "speaking")
      : m.statusStates.find((s) => s.index === m.pose.state);
  const activeBadge =
    activeStatus ??
    (activeState && activeState.index > 0 ? activeState : undefined);
  const showFilters = tab === "state" && m.actionStates.length > 8;
  const actionFilters = showFilters ? (
    <div className="action-filters" role="group" aria-label="动作场景筛选">
      {actionGroups.map((group) => (
        <button
          type="button"
          key={group.id}
          className="action-filter"
          aria-pressed={actionGroup === group.id}
          onClick={() => setActionGroup(group.id)}
        >
          {group.label}
        </button>
      ))}
    </div>
  ) : null;
  const statusTools =
    tab === "status" ? (
      <div className="dock-status-tools">
        <button
          type="button"
          id="desk-input-toggle"
          className="dock-mic-btn"
          aria-pressed={m.deskInputActive}
          title="开启或关闭实时键盘与鼠标轨迹联动"
          onClick={(e) => {
            m.toggleDeskInput();
            e.currentTarget.blur();
          }}
        >
          <Keyboard size={12} />
          <span>{m.deskInputActive ? "停止联动" : "键鼠联动"}</span>
        </button>
        <button
          type="button"
          id="privacy-shield-toggle"
          className="dock-mic-btn"
          aria-pressed={m.privacyPreview}
          title="预览密码输入时的隐私捂眼姿态"
          onClick={(e) => {
            m.togglePrivacyPreview();
            e.currentTarget.blur();
          }}
        >
          <EyeOff size={12} />
          <span>{m.privacyPreview ? "解除捂眼" : "隐私捂眼"}</span>
        </button>
        <button
          type="button"
          id="mic-action"
          className="dock-mic-btn"
          aria-pressed={m.micActive}
          title="开启或关闭麦克风实时语音律动"
          onClick={() => void m.toggleMic()}
        >
          <Mic size={12} />
          <span>{m.micActive ? "停止收音" : "语音律动"}</span>
        </button>
      </div>
    ) : null;
  const choices = (
    <div
      className="motion-strip"
      id={
        tab === "state"
          ? "states"
          : tab === "status"
            ? "statuses"
            : tab === "cue"
              ? "cues"
              : tab + "-choices"
      }
    >
      {tab === "cue"
        ? STUDIO_CUES.map((c) => (
            <button
              type="button"
              key={c.kind}
              data-studio-cue={c.kind}
              className="motion-tile"
              onClick={() => m.emitCue(c.kind, c.text)}
            >
              <Thumbnail
                rig={m.entry.rig}
                skin={m.skin}
                config={m.config}
                pose={{ state: 0 }}
                cue={{ kind: c.kind, ...(c.text ? { text: c.text } : {}) }}
                time={c.posterTime}
              />
              <span>{c.label}</span>
            </button>
          ))
        : tab === "state"
        ? visibleActions.map(({ state: s, originalIndex }) => (
            <button
              key={s.id}
              data-state={s.id}
              className="motion-tile"
              aria-pressed={m.selectedItem === originalIndex}
              onClick={() => m.selectItem(originalIndex)}
            >
              <Thumbnail
                rig={m.entry.rig}
                skin={m.skin}
                config={m.config}
                pose={{ ...m.pose, state: s.index }}
                time={s.posterTime}
              />
              <span>{s.name}</span>
            </button>
          ))
        : tab === "status"
          ? m.statusStates.map((s, originalIndex) => (
              <button
                key={s.id}
                data-state={s.id}
                data-status={s.id}
                className="motion-tile"
                aria-pressed={m.selectedItem === originalIndex}
                onClick={() => m.selectItem(originalIndex)}
              >
                <Thumbnail
                  rig={m.entry.rig}
                  skin={m.skin}
                  config={m.config}
                  pose={{
                    ...m.pose,
                    state: s.intent ? 0 : s.index,
                  }}
                  intent={s.intent}
                  time={s.posterTime}
                />
                <span>{s.name}</span>
              </button>
            ))
          : m.items.map((s, i) => (
              <button
                key={i}
                data-expression={s.index}
                aria-label={s.name}
                className="motion-tile"
                aria-pressed={m.selectedItem === i}
                onClick={() => m.selectItem(i)}
              >
                <Thumbnail
                  rig={m.entry.rig}
                  skin={m.skin}
                  config={m.config}
                  pose={{
                    state: 0,
                    expression: s.index,
                  }}
                />
                <span>{s.name}</span>
              </button>
            ))}
    </div>
  );
  if (compact)
    return (
      <section className="motion-dock" ref={dock}>
        {actionFilters}
        {statusTools}
        {choices}
      </section>
    );
  return (
    <section
      className="motion-dock motion-dock-resizable"
      ref={dock}
      style={{ height }}
    >
      <div
        className="dock-resize-handle"
        role="separator"
        tabIndex={0}
        aria-label="调整动作面板高度"
        aria-orientation="horizontal"
        aria-valuemin={140}
        aria-valuemax={maximum}
        aria-valuenow={height}
        aria-valuetext={`${height} 像素`}
        title="上下拖拽调整高度，也可使用方向键"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          drag.current = { y: event.clientY, height };
          event.currentTarget.setPointerCapture(event.pointerId);
          event.preventDefault();
        }}
        onPointerMove={(event) => {
          if (drag.current)
            resize(drag.current.height + drag.current.y - event.clientY);
        }}
        onPointerUp={(event) => {
          drag.current = null;
          event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onKeyDown={(event) => {
          if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key))
            return;
          event.preventDefault();
          resize(
            event.key === "Home"
              ? 140
              : event.key === "End"
                ? maximum
                : height + (event.key === "ArrowUp" ? 24 : -24),
          );
        }}
      >
        <span />
      </div>
      <Tabs
        selectedKey={tab}
        onSelectionChange={(key) => {
          const next = String(key);
          if (next === "cue") {
            setCueTab(true);
            return;
          }
          setCueTab(false);
          m.selectSequence(next as typeof m.sequence);
        }}
      >
        <div className="dock-heading">
          <Tabs.ListContainer>
            <Tabs.List aria-label="动作素材">
              {m.entry.rig.poseParameters?.expression && (
                <Tabs.Tab id="expression">
                  表情 <Chip size="sm">{expressions.length + 1}</Chip>
                  <Tabs.Indicator />
                </Tabs.Tab>
              )}
              <Tabs.Tab id="state">
                动作 <Chip size="sm">{m.actionStates.length}</Chip>
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="status">
                状态 <Chip size="sm">{m.statusStates.length}</Chip>
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="cue">
                瞬态特效 <Chip size="sm">{STUDIO_CUES.length}</Chip>
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
          {actionFilters}
          {statusTools}
          {tab === "cue" && (
            <span className="dock-cue-note">
              点击叠加瞬态反馈 · 不写入静态配置
            </span>
          )}
          {tab === "expression" && activeBadge && (
            <button
              type="button"
              className="dock-combo-pill"
              title="点击恢复待机"
              onClick={() => m.resetToIdle()}
            >
              <span>
                {activeStatus ? "状态" : "动作"}：{activeBadge.name}
              </span>
              <X size={11} />
            </button>
          )}
        </div>
        <Tabs.Panel id={tab}>{choices}</Tabs.Panel>
      </Tabs>
    </section>
  );
}
function PropStageBar() {
  const m = useModel();
  const spec = m.activePropSpec;
  if (!spec) return null;
  const propStates = m.propStates;
  const isLive =
    (m.propDemoActive || m.activePropState !== "idle") &&
    !m.deskInputActive &&
    !m.privacyPreview;
  return (
    <div
      className="prop-stage-bar"
      role="toolbar"
      aria-label={`${spec.label}互动体验`}
    >
      <span className="prop-stage-name">
        <span
          className={isLive ? "prop-live-dot is-live" : "prop-live-dot"}
          aria-hidden="true"
        />
        {spec.label}
      </span>
      {propStates.length > 0 && (
        <>
          <i />
          <div className="prop-state-group" role="group" aria-label="道具状态">
            <button
              type="button"
              data-prop-state="idle"
              className="prop-stage-btn prop-state-btn"
              aria-pressed={m.activePropState === "idle" && !m.propDemoActive}
              title="切换为静置状态"
              onClick={(e) => {
                m.setPropState("idle");
                e.currentTarget.blur();
              }}
            >
              静置
            </button>
            {propStates.map((st) => (
              <button
                key={st.id}
                type="button"
                data-prop-state={st.id}
                className="prop-stage-btn prop-state-btn"
                aria-pressed={m.activePropState === st.id}
                title={st.description ?? st.label}
                onClick={(e) => {
                  m.setPropState(st.id);
                  e.currentTarget.blur();
                }}
              >
                {propStateLabel(st.id, st.label)}
              </button>
            ))}
          </div>
        </>
      )}
      <i />
      <button
        type="button"
        id="prop-demo-toggle"
        className="prop-stage-btn"
        aria-pressed={m.propDemoActive}
        title="循环演示当前互动道具的专属交互动画"
        onClick={(e) => {
          m.togglePropDemo();
          e.currentTarget.blur();
        }}
      >
        {m.propDemoActive ? <Pause size={11} /> : <Play size={11} />}
        <span>{m.propDemoActive ? "停止演示" : "自动演示"}</span>
      </button>
      {spec.actions.map((action) => (
        <button
          key={action.id}
          type="button"
          data-prop-action={action.id}
          className="prop-stage-btn"
          title={action.title}
          onClick={(e) => {
            m.triggerPropAction(action.id);
            e.currentTarget.blur();
          }}
        >
          <Sparkles size={11} />
          <span>{action.label}</span>
        </button>
      ))}
      <i />
      <button
        type="button"
        id="stage-desk-input-toggle"
        className="prop-stage-btn"
        aria-pressed={m.deskInputActive}
        title="开启后直接用你的真实键盘和鼠标控制当前道具"
        onClick={(e) => {
          m.toggleDeskInput();
          e.currentTarget.blur();
        }}
      >
        <Keyboard size={11} />
        <span>{m.deskInputActive ? "键鼠接管中" : "键鼠联动"}</span>
      </button>
      <button
        type="button"
        id="stage-privacy-toggle"
        className="prop-stage-btn"
        aria-pressed={m.privacyPreview}
        title="预览输入密码时的隐私捂眼姿态"
        onClick={(e) => {
          m.togglePrivacyPreview();
          e.currentTarget.blur();
        }}
      >
        <EyeOff size={11} />
        <span>{m.privacyPreview ? "解除捂眼" : "隐私捂眼"}</span>
      </button>
    </div>
  );
}
export function Workshop() {
  const m = useModel();
  const [isMobile, setIsMobile] = useState(
    () => window.matchMedia("(max-width: 800px)").matches,
  );
  const [mobileTab, setMobileTab] = useState("skins");
  const [mobileCueView, setMobileCueView] = useState(false);
  const editor = useRef<HTMLDivElement>(null);
  const mobileTabs = [
    { id: "skins", label: "角色", icon: Shapes },
    { id: "parts", label: "饰品", icon: Sparkles },
    { id: "properties", label: "属性", icon: SlidersHorizontal },
    { id: "expression", label: "表情", icon: Smile },
    { id: "state", label: "动作", icon: Play },
    { id: "status", label: "状态", icon: Radio },
  ];
  const chooseTab = (id: string) => {
    setMobileTab(id);
    if (
      id === "state" ||
      id === "status" ||
      (id === "expression" && m.entry.rig.poseParameters?.expression)
    ) {
      if (m.sequence !== id) m.selectSequence(id);
    }
    editor.current?.scrollTo({ top: 0 });
  };
  useEffect(() => {
    const query = window.matchMedia("(max-width: 800px)");
    const update = () => setIsMobile(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (
      isMobile &&
      (mobileTab === "state" ||
        mobileTab === "status" ||
        (mobileTab === "expression" &&
          m.entry.rig.poseParameters?.expression)) &&
      m.sequence !== mobileTab
    )
      m.selectSequence(mobileTab);
  }, [isMobile, mobileTab, m, m.sequence, m.skin.rig]);
  return (
    <main className="workshop">
      {!isMobile && (
        <aside className="library-panel" aria-label="素材库">
          <Library />
        </aside>
      )}
      <section className="workspace" aria-label={`${m.skin.name} 宠物预览`}>
        <div className="preview-frame">
          <PropStageBar />
          <PetStage />
          <div className="canvas-tools">
            <Action
              title="缩小"
              onPress={() => {
                m.zoom = Math.max(0.5, m.zoom - 0.1);
                m.changed();
              }}
            >
              <Minus size={14} />
            </Action>
            <span>{Math.round(m.zoom * 100)}%</span>
            <Action
              title="放大"
              onPress={() => {
                m.zoom = Math.min(1.5, m.zoom + 0.1);
                m.changed();
              }}
            >
              <Plus size={14} />
            </Action>
            <i />
            <Action
              id="shuffle-look"
              title="随机搭配"
              onPress={() => m.shuffleAttachments()}
            >
              <Shuffle size={14} />
              <span className="tool-label">随机搭配</span>
            </Action>
            <Action
              id="quick-export-png"
              title="导出透明 PNG"
              onPress={() => void m.exportPng()}
            >
              <ImageIcon size={14} />
              <span className="tool-label">PNG</span>
            </Action>
            <Action
              id="quick-export-gif"
              title="导出动态 GIF"
              disabled={m.exportingGif}
              onPress={() => void m.exportGif()}
            >
              <Film size={14} />
              <span className="tool-label">
                {m.exportingGif ? "生成中" : "GIF"}
              </span>
            </Action>
            <Action
              id="quick-export-svg"
              title="导出 SVG"
              onPress={() => {
                exportFrameSvg(m.frame(), m.skin.id + ".svg");
                m.changed("已导出当前 SVG");
              }}
            >
              <Download size={14} />
              <span className="tool-label">SVG</span>
            </Action>
            <Action
              id="quick-share-pet"
              title="复制分享链接"
              onPress={() => void m.copyShareUrl()}
            >
              <Share2 size={14} />
              <span className="tool-label">分享</span>
            </Action>
            <i />
            <Action
              id="toggle-render-mode"
              title="切换 SVG / Canvas2D 实时渲染器"
              onPress={() => {
                m.renderMode = m.renderMode === "svg" ? "canvas" : "svg";
                m.changed(
                  m.renderMode === "canvas"
                    ? "已切换为无 DOM Canvas2D 渲染器"
                    : "已切换为 SVG + WebGL2 渲染器",
                );
              }}
            >
              <Layers size={14} />
              <span className="tool-label">
                {m.renderMode === "canvas" ? "Canvas2D" : "SVG"}
              </span>
            </Action>
            <Action
              title="挂载调试"
              onPress={() => {
                m.debug = !m.debug;
                m.changed();
              }}
            >
              <Box size={15} />
              <span className="tool-label">
                {m.debug ? "关闭调试" : "挂载调试"}
              </span>
            </Action>
          </div>
        </div>
        <div className="transport">
          <Action
            id="play"
            title={m.playing ? "暂停" : "播放"}
            onPress={() => {
              m.playing = !m.playing;
              m.changed();
            }}
          >
            {m.playing ? <Pause size={16} /> : <Play size={16} />}
          </Action>
          <Action id="restart" title="重播" onPress={() => m.restart()}>
            <RotateCcw size={15} />
          </Action>
          <Chip size="sm" variant="soft">
            {m.currentLabel}
          </Chip>
          <PlaybackSlider />
          <span id="timecode" />
          {m.items.length > 1 && (
            <Action id="cycle" onPress={() => m.toggleCycle()}>
              {m.cycling ? "单项循环" : "全序列"}
            </Action>
          )}
        </div>
        {!isMobile && <MotionDock />}
      </section>
      {!isMobile && (
        <aside className="inspector-panel" aria-label="角色属性">
          <Inspector />
        </aside>
      )}
      {isMobile && (
        <>
          <div
            className="mobile-editor"
            ref={editor}
            role="tabpanel"
            id="mobile-editor"
            aria-labelledby={`mobile-tab-${mobileTab}`}
            tabIndex={0}
          >
            {(mobileTab === "skins" || mobileTab === "parts") && (
              <Library mode={mobileTab} />
            )}
            {mobileTab === "properties" && <Inspector mobile />}
            {mobileTab === "expression" &&
              (m.entry.rig.poseParameters?.expression ? (
                <>
                  <div className="panel-heading">选择表情</div>
                  <MotionDock compact />
                </>
              ) : (
                <p className="mobile-empty">
                  当前角色不支持独立表情，可到「动作」选择姿态。
                </p>
              ))}
            {mobileTab === "state" && (
              <>
                <div className="panel-heading">
                  <span>{mobileCueView ? "瞬态特效" : "选择动作"}</span>
                  <div className="mobile-subtabs" role="group" aria-label="动作与特效切换">
                    <button
                      type="button"
                      className="action-filter"
                      aria-pressed={!mobileCueView}
                      onClick={() => setMobileCueView(false)}
                    >
                      动作
                    </button>
                    <button
                      type="button"
                      className="action-filter"
                      aria-pressed={mobileCueView}
                      onClick={() => setMobileCueView(true)}
                    >
                      瞬态特效
                    </button>
                  </div>
                </div>
                <MotionDock compact modeOverride={mobileCueView ? "cue" : undefined} />
              </>
            )}
            {mobileTab === "status" && (
              <>
                <div className="panel-heading">选择状态</div>
                <MotionDock compact />
              </>
            )}
          </div>
          <div className="mobile-tabs" role="tablist" aria-label="宠物编辑">
            {mobileTabs.map(({ id, label, icon: Icon }, index) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`mobile-tab-${id}`}
                aria-controls="mobile-editor"
                aria-selected={mobileTab === id}
                tabIndex={mobileTab === id ? 0 : -1}
                onClick={() => chooseTab(id)}
                onKeyDown={(event) => {
                  const total = mobileTabs.length;
                  const next =
                    event.key === "ArrowRight"
                      ? (index + 1) % total
                      : event.key === "ArrowLeft"
                        ? (index + total - 1) % total
                        : event.key === "Home"
                          ? 0
                          : event.key === "End"
                            ? total - 1
                            : -1;
                  if (next >= 0) {
                    event.preventDefault();
                    chooseTab(mobileTabs[next].id);
                    document
                      .getElementById(`mobile-tab-${mobileTabs[next].id}`)
                      ?.focus();
                  }
                }}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
