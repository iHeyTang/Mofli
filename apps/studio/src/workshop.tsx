import { AccessoryCard } from "./accessory-card.js";
import { CreatePet } from "./create-pet.js";
import { Fragment, useState, useEffect, useRef } from "react";
import { Chip, Tabs, Select, Label, ListBox } from "@heroui/react";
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
} from "lucide-react";
import {
  catalog,
  parts,
  characterPresets,
  presetNames,
  accessoryLabel,
} from "./catalog.js";
import { exportFrameSvg } from "./files.js";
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
  const tab = mode ?? selectedTab;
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
      const skin = {
        ...baseSkin,
        colors: { ...baseSkin.colors, ...(preset.colors ?? {}) },
        variants: { ...(baseSkin.variants ?? {}), ...(preset.variants ?? {}) },
      };
      return {
        preset,
        rig: entry.rig,
        skin,
        attachments: resolved as {
          id: string;
          parameters?: Record<string, number>;
          color?: string;
          attachment: NonNullable<(typeof resolved)[number]["attachment"]>;
        }[],
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  const currentSignature = [
    m.skin.id,
    (m.skin.colors.body ?? "").toLowerCase(),
    m.skin.variants?.material ?? "matte",
    ...m.attachments.map((a) => a.type).sort(),
  ].join("|");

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
          <div className="section-caption">
            基础形象
            <span>{m.entry.skins.length.toString().padStart(2, "0")}</span>
          </div>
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
          <div className="skin-list">
            {m.entry.skins.map((skin, i) => (
              <button
                className="skin-tile"
                key={skin.id}
                aria-pressed={m.skin.id === skin.id}
                onClick={() => m.choose(skin)}
              >
                <Thumbnail rig={m.entry.rig} skin={skin} pose={{ state: 0 }} />
                <span>
                  <strong>{skin.name}</strong>
                  <small>
                    {skin.design
                      ? "独立轮廓 · 专属五官"
                      : m.entry.name + " / 原型"}
                  </small>
                </span>
                {m.skin.id === skin.id ? (
                  <Check size={14} />
                ) : (
                  <span className="tile-number">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                )}
              </button>
            ))}
          </div>
          {availablePresets.length > 0 && (
            <section className="preset-section" aria-label="形象预设">
              <div className="section-caption preset-heading">
                <span>形象预设</span>
                <Action
                  id="shuffle-character"
                  title="随机生成形象"
                  onPress={() => m.shuffleCharacter()}
                >
                  <Shuffle size={12} />
                  随机
                </Action>
              </div>
              <div className="preset-list">
                {availablePresets.map(({ preset, rig, skin, attachments }) => {
                  const mat = skin.variants?.material ?? "matte";
                  const sig = [
                    preset.skinId,
                    (skin.colors.body ?? "").toLowerCase(),
                    mat,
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
                        pose={{ state: 0, expression: -1 }}
                        attachments={attachments}
                      />
                      <strong>{label}</strong>
                      {active && <Check size={12} />}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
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
  const defaultShape =
    m.entry.skins.find((s) => s.id === m.skin.id)?.rigConfig?.shape ??
    m.entry.rig.parameters.shape?.default ??
    0;
  const inspectorShapes = [
    ...m.shapeOptions.filter((s) => s.index >= 8),
    ...m.shapeOptions.filter((s) => s.index < 8),
  ];
  const selectedShapeKey = String(
    (m.config.shape ?? -1) < 0 ? 0 : (m.config.shape ?? 0),
  );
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
                  {value.toUpperCase()}
                  <input
                    id={key === "body" ? "ink" : key}
                    type="color"
                    value={value}
                    onChange={(e) => m.color(key, e.target.value)}
                  />
                </span>
              </label>
              {key === "body" && (
                <div
                  className="body-color-swatches"
                  role="group"
                  aria-label="身体推荐配色"
                >
                  {BODY_COLOR_SWATCHES.map((swatch) => {
                    const active =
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
        <Action
          onPress={() =>
            m.choose(m.entry.skins.find((s) => s.id === m.skin.id) ?? m.skin)
          }
        >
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
                aria-pressed={m.config.shape === shape.index}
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
              if (key !== null) m.setConfig({ shape: Number(key) });
            }}
          >
            <Label>基础轮廓</Label>
            <Select.Trigger id="shape-select">
              <Select.Value />
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover className="studio-select-popover">
              <ListBox aria-label="基础轮廓">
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
        {m.entry.rig.variants?.eyes && (
          <div className="inspector-control-group">
            <span className="inspector-field-label">眼睛样式</span>
            <div className="segmented" role="group" aria-label="眼睛样式">
              {(
                [
                  ["solid", "实心眼"],
                  ["socket", "眼眶瞳孔"],
                ] as const
              ).map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={(m.skin.variants?.eyes ?? "solid") === value}
                  onClick={() => m.setVariant("eyes", value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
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
function MotionDock({ compact = false }: { compact?: boolean } = {}) {
  const m = useModel();
  const tab = m.sequence;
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
            : tab + "-choices"
      }
    >
      {tab === "state"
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
        onSelectionChange={(key) => m.selectSequence(key as typeof m.sequence)}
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
            </Tabs.List>
          </Tabs.ListContainer>
          {actionFilters}
          {statusTools}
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
  const showDemo = m.propDemoActive && !m.deskInputActive && !m.privacyPreview;
  return (
    <div
      className="prop-stage-bar"
      role="toolbar"
      aria-label={`${spec.label}互动体验`}
    >
      <span className="prop-stage-name">
        <span
          className={showDemo ? "prop-live-dot is-live" : "prop-live-dot"}
          aria-hidden="true"
        />
        {spec.label}
      </span>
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
                <div className="panel-heading">选择动作</div>
                <MotionDock compact />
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
