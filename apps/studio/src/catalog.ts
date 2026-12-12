import { resourcesFor } from "../resources.js";
import projectDefinition, { projectMode, projectKey } from "../project.js";
import type { StudioProject } from "../project-types.js";
import { PetRegistry, type Attachment, type Rig } from "@mofli/core";
import {
  bloubRig,
  bloubStates,
  expressionOptions as sourceExpressions,
  shapeOptions as sourceShapes,
  bloubDuration,
  bloubPosition,
  validateBloubDesign,
  type BloubContourSpec,
} from "@mofli/grove/rigs/bloub";
import { doughSkin } from "@mofli/grove/skins/mofli-dough";
import {
  characterPresets,
  createCharacterPetConfig,
  generateCharacterPetConfig,
  monochromePresets,
  createMonochromePetConfig,
  generateMonochromeAttachments,
  generateMonochromePetConfig,
  type CharacterPreset,
  type MonochromePreset,
} from "@mofli/grove";
export {
  characterPresets,
  createCharacterPetConfig,
  generateCharacterPetConfig,
  monochromePresets,
  createMonochromePetConfig,
  generateMonochromeAttachments,
  generateMonochromePetConfig,
  type CharacterPreset,
  type MonochromePreset,
};
export const accessoryNames: Record<string, string> = {
  "belly-patch": "肚皮",
  "calico-coat": "三花",
  "panda-face": "熊猫",
  "tabby-stripes": "虎斑",
  "ombre-coat": "渐层",
  hat: "礼帽",
  beret: "贝雷帽",
  crown: "小皇冠",
  halo: "极简光环",
  sprout: "极简小芽",
  "witch-hat": "巫师帽",
  beanie: "针织帽",
  cap: "棒球帽",
  "chef-hat": "厨师帽",
  "straw-hat": "草帽",
  "headband-bow": "蝴蝶结发饰",
  antenna: "天线呆毛",
  "cat-ears": "猫耳",
  "bunny-ears": "兔耳",
  "bear-ears": "圆耳",
  "floppy-ears": "垂耳",
  "fox-ears": "狐狸耳",
  "devil-horns": "小恶魔角",
  "angel-wings": "小翅膀",
  headphones: "头戴耳机",
  "forehead-star": "额头星印",
  "forehead-crescent": "额头月牙",
  "sleep-mask": "睡眠眼罩",
  headband: "运动头带",
  "square-glasses": "方框眼镜",
  "round-glasses": "圆框眼镜",
  sunglasses: "墨镜",
  monocle: "单片眼镜",
  "star-glasses": "星星墨镜",
  "heart-glasses": "爱心眼镜",
  "eye-patch": "海盗眼罩",
  "cheek-blush": "害羞腮红",
  "soft-blush": "软萌颊晕",
  "band-aid": "创可贴",
  whiskers: "猫咪胡须",
  mustache: "小胡子",
  pacifier: "奶嘴",
  "leaf-whistle": "叼草小枝",
  "face-mask": "极简口罩",
  bow: "领结",
  necktie: "领带",
  scarf: "极简围巾",
  "bell-collar": "铃铛项圈",
  "cape-collar": "小披风领",
  "pearl-necklace": "珍珠项链",
  "orbit-stars": "星光环绕",
  "music-notes": "飘浮音符",
  "orbit-hearts": "爱心环绕",
  "desk-workstation": "机械键鼠",
  "desk-laptop": "迷你笔记本",
  "desk-tablet": "数位手绘板",
  "prop-guitar": "原声吉他",
  "prop-gamepad": "复古手柄",
  "prop-synth": "迷你电子琴",
  "prop-book": "精装书",
  "prop-mug": "温热马克杯",
  "prop-mic": "桌面电容麦",
  "prop-muyu": "电子木鱼",
  "prop-camera": "复古小相机",
  "star-halo": "星芒光环",
  "kitsune-tail": "渐变小狐尾",
  "flowing-ribbon": "飘逸双丝带",
  "signal-antenna": "感应光球触角",
  "prop-boba": "珍珠奶茶",
  "prop-magic-wand": "星光魔法棒",
  "eyes-sparkle": "星光卡通眼",
  "eyes-cat": "软萌猫眼",
  "eyes-button": "纽扣缝线眼",
  "eyes-star": "闪耀星眼",
  "eyes-visor": "赛博面罩眼",
  "eyes-kaomoji": "颜文字线眼",
};
export const presetNames: Record<string, string> = {
  "cloud-boba": "云朵奶茶",
  onigiri: "海苔饭团",
  "cozy-toast": "奶油吐司",
  "little-ghost": "波浪小幽灵",
  "cat-mochi": "猫耳麻薯",
  "plush-star": "毛绒星星",
  gentleman: "绅士",
  scholar: "学者",
  artist: "画家",
  cool: "酷盖",
  royal: "小国王",
  sprout: "萌芽",
  angel: "光环",
  "dapper-cat": "绅士猫",
  bunny: "萌兔",
  puppy: "乖乖狗",
  wizard: "小巫师",
  dj: "音乐家",
  imp: "小恶魔",
  cherub: "小天使",
  pirate: "小海盗",
  chef: "小厨师",
  baby: "奶团子",
  kitsune: "小狐仙",
};
export const accessoryLabel = (id: string, fallback: string) =>
  accessoryNames[id] ?? fallback;
export const propStateNames: Record<string, string> = {
  slow: "低速敲击",
  rapid: "高速连打",
  browse: "滑鼠浏览",
  sketch: "自由速写",
  detail: "精细勾线",
  gentle: "轻柔拨弦",
  solo: "热情独奏",
  casual: "休闲游玩",
  combo: "高速连招",
  melody: "轻柔旋律",
  arpeggio: "疾走琶音",
  read: "安静阅读",
  skim: "疯狂翻书",
  warm: "暖手静享",
  sip: "举杯轻啜",
  standby: "静候收音",
  talking: "正在播报",
  calm: "静心轻敲",
  frenzy: "功德暴击",
  aim: "举机取景",
  burst: "高速连拍",
  shake: "摇匀珍珠",
  swish: "轻挥魔杖",
  cast: "释放星光",
};
export const propStateLabel = (id: string, fallback: string) =>
  propStateNames[id] ?? fallback;
const expressionNames = [
  "平静",
  "专注",
  "惊讶",
  "兴奋",
  "开心",
  "大笑",
  "生气",
  "伤心",
  "害怕",
  "怀疑",
  "困惑",
  "好奇",
  "得意",
  "害羞",
  "无聊",
  "困倦",
  "不耐烦",
  "喜欢",
];
const shapeNames = [
  "圆形",
  "鹅卵石",
  "圆角方形",
  "胶囊形",
  "三角形",
  "六边形",
  "经典云朵",
  "水滴",
  "棉团原形",
  "豆豆原形",
  "卵石原形",
];
const curatedExpressionOrder = [4, 17, 3, 12, 2, 6, 7, 10, 13, 14, 15];
const expressionOptions = curatedExpressionOrder
  .map((index) => sourceExpressions.find((s) => s.index === index))
  .filter((s): s is NonNullable<typeof s> => Boolean(s))
  .map((s) => ({
    ...s,
    name: expressionNames[s.index] ?? s.name,
  }));
const shapeOptions = sourceShapes.map((s) => ({
  ...s,
  name: shapeNames[s.index] ?? s.name,
}));
export const expressionsFor = (_rig: Rig) => expressionOptions;
export interface DeclarativeShapeOption {
  id: string;
  name: string;
  shapeSpec: BloubContourSpec;
}
export const declarativeShapeOptions: readonly DeclarativeShapeOption[] = [
  { id: "spec:cloud", name: "蓬松云朵", shapeSpec: { base: "cloud" } },
  { id: "spec:onigiri", name: "饭团", shapeSpec: { base: "onigiri" } },
  { id: "spec:toast", name: "吐司", shapeSpec: { base: "toast" } },
  { id: "spec:ghost", name: "波浪幽灵", shapeSpec: { base: "ghost" } },
  {
    id: "spec:cat-mochi",
    name: "猫耳麻薯",
    shapeSpec: {
      base: "oval",
      flatBottom: 0.14,
      smooth: 0,
      features: [{ angle: -54, height: 0.44, width: 10, mirror: true }],
    },
  },
  { id: "spec:star", name: "毛绒星星", shapeSpec: { base: "star" } },
];
export {
  projectMode,
  projectKey,
  shapeOptions,
  expressionOptions,
  bloubDuration,
  bloubPosition,
  validateBloubDesign,
  type BloubContourSpec,
};
export const project = projectDefinition as StudioProject;
const resources = resourcesFor(project);
export const catalog = resources.rigs
  .map((rig) => ({
    rig,
    name: rig.id === bloubRig.id ? "Mofli 2D" : rig.name,
    skins: resources.skins.filter((s) => s.rig === rig.id),
  }))
  .filter((e) => e.skins.length);
export const sourceSkinIds = new Set(resources.skins.map((s) => s.id));
export const parts = [...resources.attachments];
export function upsertDynamicPart(name: string, attachment: Attachment) {
  const idx = parts.findIndex((p) => p.attachment.id === attachment.id);
  const entry = { name, attachment };
  if (idx >= 0) parts[idx] = entry;
  else parts.push(entry);
}
export const registry = new PetRegistry().registerPacks({
  id: "studio",
  version: 1,
  ...resources,
});
const curatedStudioActions: readonly {
  id: string;
  name: string;
  scene: "cue" | "body" | "effect";
}[] = [
  { id: "idle", name: "待机", scene: "body" },
  { id: "notify", name: "消息提醒", scene: "cue" },
  { id: "focus-pulse", name: "正在思考", scene: "cue" },
  { id: "work-pump", name: "忙碌运转", scene: "cue" },
  { id: "victory-hop", name: "任务完成", scene: "cue" },
  { id: "startled-recoil", name: "异常警告", scene: "cue" },
  { id: "idea-rise", name: "灵光一闪", scene: "cue" },
  { id: "question-peek", name: "疑惑问号", scene: "cue" },
  { id: "doze-nod", name: "睡觉打盹", scene: "cue" },
  { id: "cuddle-lean", name: "开心冒心", scene: "cue" },
  { id: "happy-dance", name: "听歌晃动", scene: "cue" },
  { id: "wake-shake", name: "气鼓鼓", scene: "cue" },
  { id: "sorry-bow", name: "冒冷汗", scene: "cue" },
  { id: "look-around", name: "环顾四周", scene: "body" },
  { id: "talk-nod", name: "说话点头", scene: "body" },
  { id: "key-tap", name: "敲敲键盘", scene: "body" },
  { id: "jelly-wobble", name: "果冻抖抖", scene: "body" },
  { id: "tiny-somersault", name: "小小翻滚", scene: "body" },
  { id: "shy-tuck", name: "害羞缩缩", scene: "body" },
  { id: "long-stretch", name: "伸个懒腰", scene: "body" },
  { id: "orbit-warmup", name: "光环旋转", scene: "effect" },
  { id: "joy-twirl", name: "流光彩带", scene: "effect" },
  { id: "boot-pulse", name: "星光绽放", scene: "effect" },
  { id: "dream-float", name: "彗星拖尾", scene: "effect" },
];
const bloubStateById = new Map<string, (typeof bloubStates)[number]>(
  bloubStates.map((s) => [s.id, s]),
);
export const statesFor = (rig: Rig) => {
  if (rig.id === bloubRig.id) {
    return curatedStudioActions
      .map((item) => {
        const base = bloubStateById.get(item.id);
        return base
          ? {
              ...base,
              name: item.name,
              scene: item.scene,
            }
          : null;
      })
      .filter((s): s is NonNullable<typeof s> => s !== null);
  }
  return [
    {
      index: rig.poseParameters?.state?.default ?? 0,
      id: "default",
      name: "自然",
      scene: "body",
      supportsExpression: true,
      duration: 3,
      posterTime: 1,
    },
  ];
};
export const initialSkin =
  catalog.flatMap((e) => e.skins).find((s) => s.id === project.defaultSkin) ??
  doughSkin;
