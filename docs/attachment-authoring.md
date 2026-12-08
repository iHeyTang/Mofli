# 编写饰品

饰品定义「长什么样、挂在哪里、如何运动」。骨架负责挂载的形变与朝向，core 负责投影、表面绑定、几何采样和支持的运动、深度排列。饰品包只依赖 `@mofli/core`，无需依赖 Studio。

## 创建项目

运行 `npx @mofli/studio init my-decoration --type attachment` 创建饰品项目。

CLI 生成 `defineAttachment` 声明式模板。进入项目后运行 `npm run dev`，在 Studio 搭配、保存宠物 JSON；使用 CLI `export` 生成接入项目的运行时。导出与 Studio 使用同一 core 渲染器。

## 简单饰品：只写形状和绑定

```ts
import {defineAttachment} from '@mofli/core';

export const attachment = defineAttachment({
  id: 'soft-gem',
  mount: 'head.forehead',
  slot: 'head.overlay',
  parameters: {size: {min: .6, max: 1.4, default: 1}},
  scaleParameter: 'size',
  scene: {
    version: 1,
    nodes: [{
      id: 'gem',
      geometry: {kind: 'ellipse', cx: 0, cy: 0, rx: .15, ry: .18},
      attrs: {fill: '#dfcdab'},
      surface: true,
    }],
  },
});
```

这份 scene 是可序列化的数据。局部单位是头部半径；`scaleParameter`（如 `size`）先缩放局部几何，`liftParameter`（如 `hoverHeight`）再沿头顶法向（`-down`）抬升悬空高度，然后由骨架挂载投影。没有 `project()`、屏幕坐标、DOM 或相机计算。

- `member: 'left'` / `'right'` 选择成对挂载中的成员，一个饰品可同时声明两侧。
- `surface: true` 将局部路径采样到骨架声明的曲面区域，用于胡须、花纹等面部贴合装饰。
- 默认使用挂载局部空间进行投影。普通平面饰品可以选择 `space: 'flat'`，保留原生 SVG path / ellipse / rect，并由挂载矩阵变换；flat 不支持成员、曲面、mesh 或运动。
- `attrs` 接受 `fill`、`stroke`、`stroke-width`、`stroke-linecap`、`stroke-linejoin` 和可选 `opacity`，并支持 `"ink"` / `"paper"` 语义色（自动跟随当前皮肤的墨色与纸色，默认 `#181a17` / `#f9f9f6`）。不是任意 SVG 文档导入器。

### 路径

`geometry: {kind: 'path', d: 'M ... C ... Z'}` 支持显式的绝对 `M/L/Q/C/Z`；带 `Z` 表示闭合轮廓，省略 `Z` 表示开放线条（用于镜框、挂链、折痕等描边路径）。多个轮廓使用多个节点。投影模式不接受弧线 A、相对命令、隐式重复参数及复合子路径，遇到这些输入明确报错；不要默默当成另一条路径。

也可使用 `ellipse`（支持 `plane: 'xz'`、`tiltX`、`tiltZ` 以及 `arc: 'front' | 'back'` 拆出水平三维环的前后遮挡半弧）、`ellipsoid`（解析 3D 椭球，任意角度正交投影恒为光滑椭圆）、`sphereHull`（多球体 3D 凸包软体，任意旋转保持 `C¹` 切线连续、绝无锯齿台阶）、`tube`（3D 变径球扫掠软管，适合茎干与围巾领）、`sculpt`（3D 脊线椭截面软雕塑曲面，通过法向零等值线提取任意视角的光滑三维剪影，支持 `baseCap` / `tipCap` 与 `part: 'silhouette' | 'innerEdge' | 'outerEdge'` 精确提取局部内缘分隔线，适合各类 Q 弹有机动物耳饰）、`cylinder`（平滑解析三维圆柱/帽冠/波浪镂空皇冠/圆顶贝雷帽，支持 `part: 'silhouette' | 'frontBand' | 'backWall' | 'frontWall' | 'topRim' | 'frontRim' | 'backRim'`、`wave`、`dome`、`bulge`、`round`）、圆角 `rect`、`polygon`、`roundedPolygon`、`polyline`、`bridge`（在两个挂载成员点间生成自适应鼻梁/连线）或结构化 `cubic`；节点还可附加 `z`、`curveZ`、`rotateY`、`slot`、`behindDepth`（按视角深度自动切入 `head.behind` 真实遮挡）与 `fadeDepth`（随深度平滑淡入结构分界线）。采样在 core 中完成。flat 模式保留原生路径字符串，可使用浏览器支持的 SVG path 语法，但它只能作为平面投影。

## 声明运动

挂坠节点增加：

```ts
motion: {kind: 'sway', amplitude: .14, frequency: 2.15, lag: .2, pivot: [0.24, 0.055]}
motion: {kind: 'bounce', amplitude: .035, frequency: 1.45, bend: .1, pivot: [0, 0.05]}
```

core 围绕局部原点（或显式声明的 `pivot`）驱动确定性运动，补偿头部倾斜并默认错开左右成员相位：`sway` 适合领带/挂链/围巾尾等轻摆挂坠；`bounce` 支持上下双向平滑末梢弯曲（`bend`）及可选体积守恒挤压（`squash`）与周期轻抖（`twitch`，默认关闭）。可配置 phase。它们是确定性动画，不是真实惯性物理模拟。关闭动态时，宿主运行时传入固定时间，饰品运动随之冻结。

静态轮廓及 motion 可以直接存成数据。需要程序生成布局或特殊轨迹时，scene 也可写成 `({time, parameters}) => ({version: 1, nodes: [...]})`。该函数拿不到挂载投影器，输出仍然是局部场景数据。`attachmentSceneBuilder` 是可选的数据编排助手，不执行渲染。内置 46 款黑白极简饰品全部使用 JSON。

## 有体积的饰品

二维轮廓不能推断背面。帽子等额外声明支持的体积结构：

- `lathe`：半径 / 高度截面与各段颜色。
- `torus`：主半径、管宽、管高与各段颜色。
- `disc`：半径、颜色。
- 高级作者可提供局部三维顶点构成的 faces。

这些结构置于 `{kind:'mesh', id:'surface-', faces:[...]}` 中，可选 `cull:'negative'` / `'positive'` 约定正面投影绕序。core 统一生成网格、投影、在同一个 mesh 内按平均深度排列面。需要互相排序的部件放入同一个 mesh。

核心同时支持多边形体积网格与平滑解析三维矢量原语（`cylinder`、`sculpt`、`ellipsoid`、`sphereHull`、`tube`、`plane: 'xz'` 椭圆及 `z`/`curveZ`/`rotateY`）；Grove 内置的 46 款 2D 黑白极简饰品均采用平滑解析三维矢量，兼具真实 3D 转向/俯仰透视与无锯齿轮廓。

这仍是受约束的 2.5D 系统。平均深度排序不解决任意相交面、角色与饰品间的通用遮挡，也不会自动规避其他饰品。优先用前景平面或主动悬空造型。

## 扩展边界

`Attachment.sample(context, parameters)` 是高级入口。内置 20 款饰品和新 CLI 模板均使用 `defineAttachment`。新作者应优先使用声明式接口；新增通用投影能力应在 core 扩展，挂载形变能力在骨架扩展，而不是复制到饰品中。

静态 scene 可序列化不等于整个 npm 插件安全：包仍可执行任意受信任代码，Mofli 不提供不可信插件沙箱。

## 纯数据数值通道

scene 可声明 variables 和 channels。通道将计算结果写入 nodes 中已有的数值属性，引用 time、parameter 或 variable；支持 add/sub/mul/div/mod/sin/cos/pow/min/max。这是有限的表达式数据，不接受代码字符串，不使用 eval。未知参数、循环变量、非法路径和非有限结果会报错。

```ts
channels: [{
  path: ['nodes', 0, 'geometry', 'cx'],
  value: {op: 'mul', args: [.1, {op: 'sin', args: [{time: true}]}]}
}]
```

localTransform 声明局部二维变换，通道可驱动平移和旋转。静态形状无需通道。包的组织与数据协议独立，详见 [资源包指南](resource-packs.md)。

## Grove 挂载接口

统一 2D 头部骨架提供以下接口；每个接口在 Studio 中是一个独立分组，同一排他接口同时佩戴一款饰品。

| 接口 | 空间 | Grove 2D 黑白饰品 |
| --- | --- | --- |
| `head.crown` | 头顶局部坐标系 | Top Hat (礼帽), Beret (贝雷帽), Mini Crown (小皇冠), Halo (极简光环), Sprout (极简小芽), Witch Hat (巫师帽), Beanie (针织帽), Baseball Cap (棒球帽), Chef Hat (厨师帽), Straw Hat (草帽), Headband Bow (蝴蝶结发饰), Antenna (天线呆毛) |
| `head.sides` | 头部左右独立切平面（含 `left` / `right` 成员） | Cat Ears (猫耳), Bunny Ears (兔耳), Bear Ears (圆耳), Floppy Ears (垂耳), Fox Ears (狐狸耳), Devil Horns (小恶魔角), Angel Wings (小翅膀), Headphones (头戴耳机) |
| `head.forehead` | 额头曲面区域 | Forehead Star (额头星印), Sleep Mask (睡眠眼罩), Headband (运动头带) |
| `head.eyes` | 眼部球面切平面（含 `left` / `right` 成员） | Square Glasses (方框眼镜), Round Glasses (圆框眼镜), Sunglasses (墨镜), Monocle (单片眼镜), Star Glasses (星星墨镜), Heart Glasses (爱心眼镜), Eye Patch (海盗眼罩) |
| `head.cheeks` | 双颊曲面区域（含 `left` / `right` 成员） | Cheek Blush (害羞腮红), Band-Aid (创可贴), Whiskers (猫咪胡须) |
| `head.mouth` | 面部下方曲面区域 | Mustache (小胡子), Pacifier (奶嘴), Grass Stem (叼草小枝), Face Mask (极简口罩) |
| `head.lower.front` | 下缘前侧局部坐标系 | Bow Tie (领结), Necktie (领带), Scarf (极简围巾), Bell Collar (铃铛项圈), Cape Collar (小披风领), Pearl Necklace (珍珠项链) |
| `character.orbit` | 角色中心 3D 环绕空间 | Orbit Stars (星光环绕), Music Notes (飘浮音符), Orbit Hearts (爱心环绕) |
| `head.lower.sides` | 通用扩展挂载接口 | 保留给自定义资源包与扩展饰品 |

挂载由骨架逐帧输出朝向、尺度与可见性。符号状态可隐藏头部与耳饰挂载；其他骨架只有声明兼容的接口才能使用相应饰品。

## 在 Grove 中组织数据

每件内置饰品只维护 `packages/grove/src/accessories/<id>.json`，包含名称、挂载、参数和场景；`index.ts` 统一加载并调用 Core 驱动，没有逐件 TS 包装。新增 JSON 后在集合入口登记即可。

```ts
import { sprout } from '@mofli/grove/accessories';
```

原始数据也通过 `@mofli/grove/accessories/sprout.json` 导出。需要函数生成场景的高级饰品可独立使用 TS 文件，再加入同一资源集合。

## 挂载调试

Studio 的“挂载调试”显示当前 Frame 中的挂载位置、局部 X/Y/Z 方向和左右成员，随姿态与可见性变化。短标签对应挂载 ID；调试层不进入导出的宠物数据。

表面虚线是局部采样示意，环绕虚线是角色局部单位范围；当前挂载协议未声明表面边界，虚线不代表可安装区域的硬边界，也不是碰撞范围。
