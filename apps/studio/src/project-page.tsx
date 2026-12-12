import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ArrowDownToLine, FileJson, Code2, Sparkles, Copy } from "lucide-react";
import { projectMode, projectKey } from "./catalog.js";
import { useModel, Action } from "./components.js";
import { AiImportDialog, AiPatchDialog } from "./create-pet.js";
import { download, exportFrameSvg } from "./files.js";
export function ProjectPage() {
  const m = useModel();
  const navigate = useNavigate();
  const restore = useMutation({
    mutationFn: async () => {
      const value = localStorage.getItem("mofli.pet.v1");
      if (!value) throw new Error("尚无本地保存");
      m.import(JSON.parse(value));
    },
    onError: (e) => m.changed(e.message),
  });
  return (
    <main className="project-page">
      <h1>从工作台，到你的应用。</h1>
      <p className="project-intro">
        保存一份可继续编辑的宠物，用 AI 纯 JSON 协议生成全新物种，或者把它带进自己的项目。
      </p>
      <div className="delivery-grid">
        <section>
          <FileJson size={24} />
          <h2>宠物配置</h2>
          <p>包含皮肤、骨架参数、当前姿态和所有饰品。随时导入，继续创作。</p>
          <Action
            primary
            id="save-pet"
            onPress={() => {
              download(
                JSON.stringify(m.export(), null, 2),
                m.skin.id + ".pet.json",
              );
              localStorage.setItem("mofli.pet.v1", JSON.stringify(m.export()));
              m.changed("宠物配置已导出");
            }}
          >
            <ArrowDownToLine size={16} />
            导出宠物 JSON
          </Action>
          <Action id="restore-pet" onPress={() => restore.mutate()}>
            恢复本地保存
          </Action>
        </section>
        <section>
          <Code2 size={24} />
          <h2>应用运行包</h2>
          <p>
            {projectMode
              ? "先保存到项目，再在项目目录执行："
              : "在创作者项目里，用 CLI 把配置打包为独立的浏览器模块："}
          </p>
          <code>
            {projectMode
              ? "npm run export:pet"
              : "mofli export ./my-pet.pet.json"}
          </code>
          <p>运行包保留鼠标与键盘交互，无需安装 Studio。</p>
          <code>mountPet(container)</code>
        </section>
        <section className="ai-protocol-card">
          <Sparkles size={24} />
          <h2>AI 纯 JSON 创作协议</h2>
          <p>
            零可执行代码、无需内置模型密钥。把能力说明书或 JSON Schema 发给任意大模型，即可直接生成全新基础轮廓、3D 体表纹样、自定义饰品与互动道具，并一键载入工作台实时预览。
          </p>
          <div className="ai-protocol-actions">
            <Action
              primary
              id="copy-ai-prompt"
              onPress={() => void m.copyAiPrompt()}
            >
              <Copy size={15} />
              复制 AI 提示词
            </Action>
            <Action
              id="copy-ai-schema"
              onPress={() => void m.copyAiSchema()}
            >
              <FileJson size={15} />
              复制 JSON Schema
            </Action>
            <Action
              id="save-bundle"
              onPress={() => {
                download(
                  JSON.stringify(m.exportBundle(), null, 2),
                  m.skin.id + ".bundle.json",
                );
                m.changed("已导出自包含 CreatureBundle");
              }}
            >
              <ArrowDownToLine size={15} />
              导出角色包 Bundle
            </Action>
            <AiImportDialog
              triggerId="project-ai-import"
              triggerLabel="粘贴 AI JSON 载入"
              triggerClassName="ai-import-inline-btn"
              onLoaded={() => void navigate({ to: "/" })}
            />
            <AiPatchDialog
              triggerId="project-ai-patch"
              triggerLabel="AI 增量微调 Patch"
              triggerClassName="ai-import-inline-btn"
              onApplied={() => void navigate({ to: "/" })}
            />
            <Action
              id="copy-ai-patch-prompt"
              onPress={() => void m.copyAiPatchPrompt()}
            >
              <Copy size={15} />
              复制增量微调提示词
            </Action>
          </div>
        </section>
      </div>
      <div className="project-detail">
        <h3>当前项目</h3>
        <dl>
          <div>
            <dt>工作模式</dt>
            <dd>{projectMode ? "本地源码开发" : "独立工作台"}</dd>
          </div>
          <div>
            <dt>位置</dt>
            <dd>{projectMode ? projectKey : "当前浏览器"}</dd>
          </div>
          <div>
            <dt>骨架</dt>
            <dd>{m.entry.name} ({m.entry.rig.id})</dd>
          </div>
          <div>
            <dt>饰品</dt>
            <dd>{m.attachments.length} 件</dd>
          </div>
        </dl>
        <div className="secondary-exports">
          <Action
            id="save-skin"
            onPress={() =>
              download(
                JSON.stringify(m.engine.exportSkin(), null, 2),
                m.skin.id + ".skin.json",
              )
            }
          >
            导出皮肤 JSON
          </Action>
          <Action
            id="export-png"
            onPress={() => void m.exportPng()}
          >
            导出高清 PNG
          </Action>
          <Action
            id="export-gif"
            disabled={m.exportingGif}
            onPress={() => void m.exportGif()}
          >
            {m.exportingGif ? "正在生成 GIF…" : "导出透明 GIF"}
          </Action>
          <Action
            id="export-sprite-sheet"
            onPress={() => void m.exportSpriteSheet(false)}
          >
            导出 Canvas2D 精灵表
          </Action>
          <Action
            id="export-sprite-atlas"
            onPress={() => void m.exportSpriteSheet(true)}
          >
            导出图集 Atlas JSON
          </Action>
          <Action
            id="export"
            onPress={() => {
              exportFrameSvg(m.frame(), m.skin.id + ".svg");
              m.changed("已导出当前 SVG");
            }}
          >
            导出当前 SVG
          </Action>
          <Action
            id="copy-share-link"
            onPress={() => void m.copyShareUrl()}
          >
            复制分享链接
          </Action>
        </div>
      </div>
      <p className="credits">
        Bloub reference calculations by Jérémy Perret · MIT attribution
        retained.
      </p>
    </main>
  );
}
