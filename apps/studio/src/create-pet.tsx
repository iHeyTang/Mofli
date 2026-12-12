import { useRef, useState } from "react";
import { Plus, Sparkles, X, Copy } from "lucide-react";
import {
  declarativeShapeOptions,
  type BloubContourSpec,
} from "./catalog.js";
import { model } from "./model.js";

const SAMPLE_AI_PLACEHOLDER = `{
  "version": 1,
  "config": {
    "version": 1,
    "skin": {
      "version": 1,
      "id": "ai-pudding",
      "name": "焦糖布丁",
      "rig": "bloub-reference",
      "colors": { "body": "#f5c26b", "paper": "#2b1d12" },
      "variants": { "material": "clay", "hands": "paws" },
      "design": {
        "version": 1,
        "motion": "mellow",
        "shapeSpec": { "base": "pear", "flatBottom": 0.24 }
      }
    },
    "rigConfig": { "shape": -1, "customFace": 1, "faceRoll": 0 },
    "pose": { "state": 0 },
    "attachments": []
  }
}`;

export function AiImportDialog({
  triggerLabel = "AI 导入",
  triggerId = "open-ai-import",
  triggerClassName = "create-pet-button ai-import-trigger",
  onLoaded,
}: {
  triggerLabel?: string;
  triggerId?: string;
  triggerClassName?: string;
  onLoaded?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    try {
      model.importJsonText(text);
      setError("");
      setText("");
      dialog.current?.close();
      onLoaded?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <>
      <button
        id={triggerId}
        type="button"
        className={triggerClassName}
        onClick={() => {
          setError("");
          dialog.current?.showModal();
        }}
      >
        <Sparkles size={14} />
        {triggerLabel}
      </button>
      <dialog ref={dialog} className="create-pet-dialog ai-import-dialog">
        <form onSubmit={submit}>
          <div className="panel-heading">
            <span>粘贴 AI 生成的角色 JSON</span>
            <button
              type="button"
              aria-label="关闭 AI 导入"
              onClick={() => dialog.current?.close()}
            >
              <X size={18} />
            </button>
          </div>
          <p className="ai-import-hint">
            支持纯 JSON <code>CreatureBundle</code> 或 <code>PetConfig</code>
            （含新轮廓、3D 表面纹样、自定义饰品与互动道具，自动清洗常见格式瑕疵）。
          </p>
          <div className="ai-import-toolbar">
            <button
              type="button"
              className="ai-mini-btn"
              onClick={() => void model.copyAiPrompt()}
            >
              <Copy size={12} />
              复制 AI 提示词
            </button>
            <button
              type="button"
              className="ai-mini-btn"
              onClick={() => {
                setText(SAMPLE_AI_PLACEHOLDER);
                setError("");
              }}
            >
              填入示例
            </button>
          </div>
          <textarea
            id={triggerId + "-textarea"}
            className="ai-json-textarea"
            rows={10}
            spellCheck={false}
            placeholder={SAMPLE_AI_PLACEHOLDER}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError("");
            }}
          />
          {error && (
            <p className="ai-import-error" role="alert">
              导入失败：{error}
            </p>
          )}
          <button
            id={triggerId + "-submit"}
            className="create-pet-submit"
            type="submit"
          >
            载入并预览
          </button>
        </form>
      </dialog>
    </>
  );
}

const SAMPLE_PATCH_PLACEHOLDER = `{
  "version": 1,
  "note": "换日落渐层丝绒、柔和描边并戴圆眼镜",
  "skin": {
    "variants": { "material": "velvet", "hands": "paws" },
    "surface": {
      "gradient": {
        "kind": "linear",
        "angle": 110,
        "stops": [
          { "offset": 0, "color": "#ff9a76" },
          { "offset": 0.55, "color": "#f26b6b" },
          { "offset": 1, "color": "#7b4b94" }
        ]
      },
      "params": { "sheen": 1.35, "outlineWidth": 2.2, "outlineColor": "#3a1e38" }
    }
  },
  "attachments": {
    "wear": [{ "type": "round-glasses" }]
  }
}`;

export function AiPatchDialog({
  triggerLabel = "增量微调 Patch",
  triggerId = "project-ai-patch",
  triggerClassName = "ai-import-inline-btn",
  onApplied,
}: {
  triggerLabel?: string;
  triggerId?: string;
  triggerClassName?: string;
  onApplied?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [summaryText, setSummaryText] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    try {
      model.applyPatchJsonText(text);
      setError("");
      setText("");
      dialog.current?.close();
      onApplied?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <>
      <button
        id={triggerId}
        type="button"
        className={triggerClassName}
        onClick={() => {
          setError("");
          setSummaryText(model.describeCurrentCreature().text);
          dialog.current?.showModal();
        }}
      >
        <Sparkles size={14} />
        {triggerLabel}
      </button>
      <dialog ref={dialog} className="create-pet-dialog ai-import-dialog">
        <form onSubmit={submit}>
          <div className="panel-heading">
            <span>应用 AI 增量 Patch</span>
            <button
              type="button"
              aria-label="关闭增量微调"
              onClick={() => dialog.current?.close()}
            >
              <X size={18} />
            </button>
          </div>
          <p className="ai-import-hint">
            只修改 JSON 中声明的字段，自动保留未改动的基础轮廓、涂鸦与饰品。
          </p>
          {summaryText && (
            <pre className="ai-patch-summary" aria-label="当前宠物状态摘要">
              {summaryText}
            </pre>
          )}
          <div className="ai-import-toolbar">
            <button
              type="button"
              className="ai-mini-btn"
              onClick={() => void model.copyAiPatchPrompt()}
            >
              <Copy size={12} />
              复制状态 + Patch 提示词
            </button>
            <button
              type="button"
              className="ai-mini-btn"
              onClick={() => {
                setText(SAMPLE_PATCH_PLACEHOLDER);
                setError("");
              }}
            >
              填入示例 Patch
            </button>
          </div>
          <textarea
            id={triggerId + "-textarea"}
            className="ai-json-textarea"
            rows={9}
            spellCheck={false}
            placeholder={SAMPLE_PATCH_PLACEHOLDER}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError("");
            }}
          />
          {error && (
            <p className="ai-import-error" role="alert">
              应用失败：{error}
            </p>
          )}
          <button
            id={triggerId + "-submit"}
            className="create-pet-submit"
            type="submit"
          >
            应用增量修改并预览
          </button>
        </form>
      </dialog>
    </>
  );
}

export function CreatePet() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selectedSpecId, setSelectedSpecId] = useState<string>("default");

  const startChoices: {
    id: string;
    name: string;
    shapeSpec?: BloubContourSpec;
  }[] = [
    { id: "default", name: "棉团原形" },
    ...declarativeShapeOptions.map((o) => ({
      id: o.id,
      name: o.name,
      shapeSpec: o.shapeSpec,
    })),
  ];

  return (
    <div className="library-top-actions">
      <button
        type="button"
        className="create-pet-button"
        onClick={() => {
          setSelectedSpecId("default");
          dialog.current?.showModal();
        }}
      >
        <Plus size={14} />
        新建宠物
      </button>
      <AiImportDialog />
      <dialog ref={dialog} className="create-pet-dialog">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const chosen = startChoices.find((c) => c.id === selectedSpecId);
            model.create(String(form.get("name") ?? ""), chosen?.shapeSpec);
            dialog.current?.close();
          }}
        >
          <div className="panel-heading">
            <span>新建宠物</span>
            <button
              type="button"
              aria-label="关闭新建"
              onClick={() => dialog.current?.close()}
            >
              <X size={18} />
            </button>
          </div>
          <label className="pet-name-field">
            名字
            <input name="name" maxLength={60} placeholder="Mallow" />
          </label>
          <div className="create-shape-section">
            <span className="inspector-field-label">起始轮廓</span>
            <div
              className="create-shape-grid"
              role="group"
              aria-label="起始轮廓"
            >
              {startChoices.map((choice) => (
                <button
                  key={choice.id}
                  type="button"
                  className="create-shape-pill"
                  aria-pressed={selectedSpecId === choice.id}
                  onClick={() => setSelectedSpecId(choice.id)}
                >
                  {choice.name}
                </button>
              ))}
            </div>
          </div>
          <button className="create-pet-submit" type="submit">
            创建
          </button>
        </form>
      </dialog>
    </div>
  );
}
