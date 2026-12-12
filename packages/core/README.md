# @mofli/core

[GitHub](https://github.com/iHeyTang/Mofli) · [Issues](https://github.com/iHeyTang/Mofli/issues)

Mofli 的资源协议、校验、时钟、注册、绑定、纯 JSON 创作与增量 Patch 协议（`CreatureBundle`、`DeclarativeAttachmentData`、`applyBundlePatch`、`MOFLI_JSON_SCHEMAS`）、自定义眼型、多色体表渐变与参数化材质、多段柔性链条、自定义信号、多轨 `BehaviorMixer`、主动跳跃运动、引擎状态快照/还原、动态道具状态、瞬态矢量特效、多宠协同以及可插拔 SVG / Canvas2D（`@mofli/core/canvas`）渲染。默认入口不读取 DOM，浏览器能力位于 `@mofli/core/browser`。运行时无外部依赖。

## 使用 SDK

在自己的应用或资源项目中安装：

```sh
npm install @mofli/core
```

使用公共导出实现自己的骨架、皮肤与饰品，或注册现有资源包。此流程无需下载 Mofli 源码，更多协议说明见 [资源包指南](https://github.com/iHeyTang/Mofli/blob/main/docs/resource-packs.md)。

## 修改 Core 本身

在克隆后的 Mofli 仓库中修改 `packages/core/src`。构建与验证方式见[源码开发指南](https://github.com/iHeyTang/Mofli/blob/main/CONTRIBUTING.md)。

## License

Mofli v0.1 is a prototype. Mofli code is licensed under [MIT](LICENSE). Third-party code retains its original attribution; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
