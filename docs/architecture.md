# 架构

## 资源与包

`@mofli/core` 提供协议与运行时；`@mofli/grove` 提供官方资源；`@mofli/studio` 是调用公共 SDK 的编辑应用。Core 不依赖具体资源或 Studio。

npm 包是分发单元，骨架、皮肤和饰品是逻辑资源。一个包可以包含多种资源，兼容性由协议决定。详见 [资源包](resource-packs.md)。

| 层 | 负责 | 输入与输出 |
| --- | --- | --- |
| Core | 注册与校验、事件和时间、通用过渡、饰品组合、渲染 | 资源与配置 → Frame |
| Rig | 拓扑、控制范围、五官与轮廓形变、状态动作、挂载约束 | 时间、状态、皮肤 → 几何与挂载数据 |
| Skin | 配色、受支持的造型与五官数据、几何默认值 | 绑定一个 Rig 的可校验数据 |
| Attachment | 局部几何、材质颜色、安装参数、局部运动 | 挂载 ID 与场景数据 |
| Studio | 素材选择、预览、配置编辑、保存与导出 | 资源包 → 完整宠物配置或运行包 |

## 采样与渲染

PetEngine 接收活动、心情、视线与交互事件。Rig 的 `sample` 根据显式时间和当前状态生成 Frame，不应读取全局时钟、随机值或修改输入。相同状态快照下采样可重复，不等同于完整历史事件重放。

Frame 包含有稳定 ID 的图元、渲染资源和挂载信息。浏览器入口负责 SVG DOM、输入与生命周期；动画帧不经过 React 状态树。无 DOM 的宿主可以自行驱动采样并消费 Frame。

## 骨架约束

骨架声明颜色槽、参数范围、姿态通道及可选表面与样式能力。`prepare` 在皮肤应用前计算绑定；验证失败不能破坏已应用的皮肤。几何表示属于骨架，不要求所有骨架使用相同采样点数或球面模型。

`Rig.updateSkin` 可返回骨架自身的过渡实现，使轮廓、五官与挂载沿统一姿态变化。没有此能力时，Core 对兼容图元插值，对不兼容图元淡化。通用过渡不保证速度连续或任意拓扑的形变质量。

Grove 的 2D 头部骨架（Bloub）使用受约束的头部模型。表情、朝向、体宽/体高、眼部参数与符号状态由骨架处理，皮肤提供其支持的外观定义；耳朵等部位通过 `head.sides` 饰品接口组合。饰品依赖骨架提供的局部坐标系、成对成员、曲面区域或整体范围。

## 饰品组合

骨架逐帧输出位置、朝向、尺度和可见性。Core 将饰品的局部场景投影到挂载空间；饰品无需复制视角或身体形变算法。体积饰品可使用受支持的网格定义；同一 mesh 内按深度排序。

该模型不提供任意相交面的遮挡求解或自动避让。帽子等造型通过自身悬空设计避免穿插，前景平面饰品按声明的层级绘制。Grove 的头部骨架按真实 3D 纵深顺序分层：`head.behind`（背后饰品）< `stage.desk`（平铺桌面道具，如键鼠/手绘板/合成器，位于主体与身体饰品下方）< 主体与 `body.surface`（花纹与体表涂鸦）< `face.eyes`（自定义眼睛，独立于 `head.eyes` 眼镜挂载点，采用纯轮廓 `body-clip` 遮罩）< `head.overlay`（眼镜、帽子、刘海等头身佩戴饰品）< `stage.under-hands`（持握或前景立式道具，如相机/吉他/掌机/马克杯/麦克风/木鱼，遮挡主体与饰品）< 前爪 `limbs.front` < `stage.over-hands`（笔记本屏幕盖板、漂浮键帽、闪光、音符与瞬态特效）。详情见 [饰品开发](attachment-authoring.md)。

## 互动道具状态协议

互动道具可通过 `Attachment.states`（`PropStateSpec[]`）声明其支持的语义状态（例如键鼠的 `slow` / `rapid` / `browse`、相机的 `aim` / `burst`）及通用的、与具体道具无关的宠物联动提示（`PropPetReaction`：头部俯仰、晃动幅度、身体弹跳、节拍频率、神态提示、手部运动模式与可选 `HandPoseGuide` 覆写）。

`@mofli/core` 只提供通用协议与纯时间状态机（`PetEngine.getPropStates()` / `setPropState()` / `clearPropState()` / `getPropState()`、`prop.state` 事件以及浏览器/Web Component/React 透传），保证跨速度切换时节拍相位单调连续且无定时器、无业务规则。何时触发哪种状态（如根据 WPM 阈值、当前应用、任务进度）完全由下游宿主决定。Rig 只消费通用的 `ResolvedPropReaction` 通道，不硬编码具体道具 ID；Studio 也只通过公共 SDK 动态发现并展示道具状态。

## 交互扩展协议（动态换装、物理冲击、瞬态特效、剧本与体表涂鸦）

- **动态换装与过渡（`WardrobeController`）**：支持运行时 `setAttachments()` / `wear()` / `unwear()` / `clearAttachments()` 与纯解析进出场动画（`pop` / `drop` / `fade` / `none`），原子校验兼容性并自动同步 `handGuide` 与 `propStates`。
- **全身物理冲击、惯性、主动运动表现与软体接触挤压（`BodyPhysicsTracker`）**：通过闭式阻尼谐振叠加 `impulse({ x, y, spin, squash })`、被动拖拽惯性 `feedMotion({ vx, vy })`、以及宿主驱动的**主动运动躯体表现** `setLocomotion({ vx, vy, grounded, phase })` 与原地定向蹦跳原语 `hop({ dx, height, duration })`（蓄力下蹲 → 顺向前倾拉伸腾空 + 视线先行 + 团团手收放 → 底部极坐标软体贴地压扁缓冲回弹）；位移坐标系与空间地形始终归下游宿主，Core 只负责纯确定性的躯体表现。并通过 `setContact` / `setContacts` 驱动多方向极坐标轮廓挤压。
- **矢量瞬态特效发射器（`CueTracker`）**：`emitCue({ kind, mount?, text?, color?, count? })` 在前景矢量层发射纯 SVG 特效（`sparkle` / `heart` / `star` / `note` / `sweat` / `alert` / `check` / `burst` / `badge`），无 DOM 叠层，自动随导出帧保留。
- **事件总线、道具热区与时间轴剧本（`SequencePlayer`）**：`Attachment.hitArea` 声明可选局部可点击区域，浏览器运行时通过 `pet.on(...)` 派发 `tap` / `attachment.tap` / `prop.tap` / `pet` / `drag` / `sleep.change` / `prop.state` / `attachments.change` / `sequence.end`；`playSequence(...)` 以纯时间步进编排可中断小剧场。
- **3D 体表涂鸦（`Skin.markings`）、自主闲暇观望与多宠群体求解（`stepPetGroup` / `stepIdleGlance` / `layoutPetGroup`）**：体表笔触/贴纸投影至骨架球面坐标系并通过 `face-mask` 裁切（同时自动进入 WebGL2 表面材质着色）；`lookAtClientPoint` / `getMountClientPoint` / `setContacts` 与纯数学无 DOM 的 `stepIdleGlance` / `stepPetGroup` / `layoutPetGroup` 支持单宠与多宠闲暇时自主自由张望、两宠视线恰好相交时的对视事件（`eyeContacts`，宿主可触发冒星星等反应）、多侧三明治软体挤压与链式弹性碰撞。
- **纯 JSON 声明式创造协议（AI 生成友好，零代码执行）**：
  - **自定义基础轮廓（`BloubContourSpec` / `compileBloubContour`）**：皮肤可通过 `Skin.design.shapeSpec` 声明基础轮廓（`circle` / `squircle` / `oval` / `pear` / `bean` / `cloud` / `onigiri` / `toast` / `ghost` / `star`）、方圆度、锥度、平底、花瓣波浪、镜像高斯特征（耳朵/小角/毛簇）与低频谐波，自动编译为平滑 64 点轮廓并继承全部姿态、物理与材质，且无需手写 19 组表情。
  - **纯数据饰品与互动道具（`DeclarativeAttachmentData` / `defineDeclarativeAttachment` / `PetRegistry.registerAttachmentData` / `resolveBundle`）**：`SceneValue` 支持绑定运行时只读信号（`prop.energy` / `prop.phase` / `prop.intensity` / `input.typing` / `audio.level` 等）与 `{ propState }` 权重，搭配声明式 `handGuide`、`states` 与 `hitArea`，即可用 100% 纯 JSON 安全定义并动态注册全新的饰品与互动道具（`CreatureBundle` 原子校验、失败不污染注册表）。
  - **自定义眼睛与局部裁切（`face.eyes` / `FaceTelemetry` / `clipTo` / `replacesEyes`）**：Rig 每帧输出标准化面部遥测 `Frame.face`（左右独立开合、微笑、爱心、倾角、视线偏移、瞳孔缩放及 13 种离散 `FaceMood`）与 `Frame.nativeEyes` 引用；挂在 `face.eyes` 的纯 JSON 或 TS 挂件自动接管原生眼（并兼容 WebGL2 材质与眼镜叠戴），支持 `member: "both"`（含 `mirrorX: false` 定向高光）、实例隔离的 `<clipPath>` 局部裁切 `clipTo`、三种眨眼模式（`squash` / `clip` 拉帘 / `none`）、节点级 `role` 与 `moods` 条件切换，以及无解剖学假设的任意多色/独眼/一体屏幕造型。
  - **体表多色渐层与材质参数化（`Skin.surface` / `SurfaceGradient` / `SurfaceParams`）**：皮肤可通过纯 JSON 声明 2–4 色标线性/径向体表渐层（在哑光 SVG、Canvas2D 与 WebGL2 3D 材质中均随躯干与头部旋转自然贴合），并可调节 `detail`（纹理细节）、`fluff`（毛绒/羊毛毡边缘蓬松度）、`sheen`（丝绒/磨砂高光与边缘柔光）、`shading`（3D 立体阴影深度）以及 `outlineWidth` / `outlineColor`（图形描边轮廓）。
  - **无 DOM Canvas2D / OffscreenCanvas 渲染器（`@mofli/core/canvas`）**：零 `document` / `window` 依赖，直接消费 `Frame` 协议（含线性/径向渐变、图案、`clipPath`、SVG 亮度 `mask` 批处理合成与轻量 2D 立体着光），提供 `renderFrameToCanvas`（适合单画布 60fps 同屏多宠/游戏循环）、`createCanvasRenderer`（支持 `<canvas>` 与 Worker `OffscreenCanvas`）及 `renderSpriteSheet`（多帧精灵表生成）。
  - **AI Schema、安全护栏与多轮增量微调协议（`MOFLI_JSON_SCHEMAS` / `sanitizeCreatureBundle` / `describeCreature` / `applyBundlePatch` / `buildAiAuthoringPrompt` / `buildAiPatchPrompt`）**：导出标准 JSON Schema Draft 2020-12 供 LLM Structured Output 使用；提供状态摘要（`describeCreature`）与非破坏性原子增量补丁（`applyBundlePatch`），支持多轮对话只修改局部字段（渐层、材质参数、涂鸦、饰品增删改与自定义挂件），自动保留未修改内容并做确定性清洗校验。
  - **共享 WebGL2 子视口池、低功耗调度与零闪烁热更新（`surface-gl` / `createPet` / `createReactPet` / `<mofli-pet>`）**：所有毛绒/丝绒/软陶等 GPU 材质实例共享单个高水位 WebGL2 上下文并通过子视口 `scissor` + `drawImage` 零重分配复用显存（提供 `getSharedGlStats`、`disposeSharedGlEngine`、`setGlCanvasFactory` 与无 DOM Web Worker 可用的 `OffscreenCanvas` / `renderSurfaceToOffscreen` 路径及上下文丢失自动重建）；浏览器运行时支持 `maxFps` / `idleFps` 帧率上限、`pauseWhenOffscreen`（`IntersectionObserver` 离屏停帧）与 `pauseWhenHidden`（后台真正取消 rAF 并在恢复时归零 `dt` 防跳变），并发出 `lifecycle.sleep` 事件；`PetController` 提供 `setCharacter` / `setConfig` / `setSurface`，使 React `<MofliPet />` 与 `<mofli-pet>` 在换色、调渐变、调材质参数、改造型和换装时全部原地热更新而无需销毁重建 DOM。
  - **核心表达与渲染管线扩展（纯引擎 SDK 能力）**：
    - **自定义信号、缓动算子与线性色混合（`setSignal` / `SceneValue` / `mixColor`）**：宿主可通过 `engine.setSignal(name, value)` 注入任意有界数值通道并在纯 JSON 场景中通过 `{ signal: "custom.<name>" }` 消费；表达式新增 `lerp` / `smoothstep` / `step` 算子与线性 RGB 颜色插值 `{ mixColor: { from, to, t } }`。
    - **声明式多段柔性骨骼链与节点级矢量原语（`chain` / `node.gradient` / `fill-rule` / `stroke-dasharray`）**：`geometry: { kind: "chain" }` 提供 2–8 段渐变宽度柔体骨骼带（`solveBoneChainRibbon`），自动耦合 `SecondaryMotionSolver` 惯性拖尾、波浪相位传递、卷曲与重力（适用于尾巴、飘带、触角、围巾等纯 JSON 动态部位）；节点同时支持实例隔离的局部线性/径向渐变 `node.gradient`、`fill-rule` 与挂载尺度自适应的虚线描边 `stroke-dasharray` / `stroke-dashoffset`。
    - **多轨混合关键帧系统（`Behavior` / `BehaviorMixer`）**：关键帧支持 `smoothstep` / `linear` / `easeIn` / `easeOut` / `easeInOut` / `step` 与自定义三次贝塞尔 `[x1, y1, x2, y2]` 曲线；`BehaviorMixer`（及 `engine.playLayer` / `stopLayer` / `setLayerWeight`）支持多条命名轨道并行循环（`loop: true | "pingpong"`）、平滑淡入淡出（`fadeIn` / `fadeOut`）、权重过渡与 `override` / `additive` 混合模式。
    - **统一可插拔 `FrameRenderer` 协议与 SVG 属性差量缓存**：`createPet({ renderer?: "svg" | "canvas" | FrameRenderer | factory })` 统一支持内置 SVG+WebGL2、Canvas2D（含无 DOM 几何命中 `hitTestFrame` / `hitTestFrameAttachment` 与 `getFrameMountPoint`）以及第三方自定义渲染器；SVG 渲染器引入基于 `WeakMap` 的属性差量缓存，跳过未变化属性的 DOM 读写。
    - **运行时状态快照、确定性时间轴采样与精灵图集（`snapshot` / `restore` / `sampleTimeline` / `SpriteSheetAtlas`）**：`engine.snapshot()` / `engine.restore()` 支持纯 JSON 序列化与 100% 确定性还原；`sampleTimeline(engine, options)` 非破坏性地按指定帧率离线烘焙帧序列；`renderSpriteSheet` 同步输出包含每帧坐标、时长与挂载点像素坐标的引擎无关 `atlas` JSON。

## 验证与安全

注册表校验资源 ID、协议版本和皮肤绑定；组装时校验饰品挂载、插槽、数值范围与占用冲突。资源包与骨架是可信可执行代码；可序列化场景不代表 npm 模块被沙箱隔离。

每个包通过公共 exports 消费其他包，并独立构建。测试覆盖协议、几何范围、动画过渡、输入交互、Studio 操作和隔离安装流程。

## 分区点击

Rig 通过 `Frame.hitArea` 指定用于命中的轮廓图元和子区域。浏览器渲染器使用实际 SVG 填充轮廓检测本体，处理屏幕缩放和坐标变换后，返回区域 ID 与归一化位置；轮廓外返回 `outside`。子区域按声明顺序匹配，坐标相对于该轮廓局部包围盒，未匹配的本体位置为 `body`。

`tap` 事件可携带 `hit`、单调递增的事件时间 `at`（秒）和 `[0,1)` 的选择值 `choice`。Core 记录连续点击、选择不连续重复的变体，并对高频反应设置冷却；随机值在输入时生成，不在帧采样中生成。宿主不提供 choice 时使用可重复的伪随机序列。

Grove 的头部骨架定义头顶、左右侧、脸部与下缘区域，并将点击结果转换为短暂的朝向、伸缩和眼睛变化。周围点击引导注意；1.2 秒内本体点击达到 4 次时触发加强反应，随后冷却 1.4 秒。本体单击与轻连点均等待最后一次点击后 250ms 确认：窗口内再次点击替换待播放反应，并重新计时；停在 1 次播放单击，停在 2–3 次播放轻连点。第 4 次直接播放加强反应，不再等待，也不先播放中间档位。确认窗口只延后反应起点，不使用定时器或在采样时修改状态。普通反应播放的 0.8 秒内继续计数，但不会被后续单击重启；达到连点阈值时从当前动作平滑升级，冷却期间不再重播。周围点击不会抢占本体反应。皮肤无需重复实现这些规则。点击反应不写入宠物配置，不覆盖已选择的表情与动作。减弱动态模式抑制这些瞬态动作。

Studio 与浏览器运行包调用同一个命中接口，因此导出不依赖工作台的事件实现。
