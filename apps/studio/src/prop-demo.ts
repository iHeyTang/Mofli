import type { PetEvent } from "@mofli/core";

export interface PropStageAction {
  id: string;
  label: string;
  title: string;
  duration: number;
}

export interface PropInteractionSpec {
  id: string;
  label: string;
  loopDuration: number;
  actions: readonly PropStageAction[];
  stepDemo: (
    prevT: number,
    nextT: number,
    emit: (event: PetEvent, at: number) => void,
    engineTime: number,
  ) => void;
  stepAction: (
    actionId: string,
    prevT: number,
    nextT: number,
    emit: (event: PetEvent, at: number) => void,
    engineTime: number,
  ) => void;
}

interface CueEvent {
  at: number;
  event: PetEvent;
}

function fireCues(
  cues: readonly CueEvent[],
  prevT: number,
  nextT: number,
  loop: number | null,
  emit: (event: PetEvent, at: number) => void,
  engineTime: number,
) {
  if (nextT <= prevT) return;
  if (loop === null) {
    for (const cue of cues) {
      if (cue.at > prevT && cue.at <= nextT) {
        emit(cue.event, engineTime);
      }
    }
    return;
  }
  const p0 = ((prevT % loop) + loop) % loop;
  const p1 = ((nextT % loop) + loop) % loop;
  const wrapped = nextT - prevT >= loop || p1 < p0;
  for (const cue of cues) {
    const hit = wrapped
      ? cue.at > p0 || cue.at <= p1
      : cue.at > p0 && cue.at <= p1;
    if (hit) emit(cue.event, engineTime);
  }
}

const WORKSTATION_TYPING_CUES: readonly CueEvent[] = [
  // Natural alternating left/right human typing cadence
  { at: 0.06, event: { type: "input.key", hand: "right", pos: { x: 0.26, y: 0.5 }, label: "M" } },
  { at: 0.2, event: { type: "input.key", hand: "left", pos: { x: -0.7, y: 0.1 }, label: "A" } },
  { at: 0.35, event: { type: "input.key", hand: "right", pos: { x: 0.49, y: -0.32 }, label: "O" } },
  { at: 0.49, event: { type: "input.key", hand: "left", pos: { x: -0.25, y: 0.1 }, label: "F" } },
  { at: 0.65, event: { type: "input.key", hand: "right", pos: { x: 0.51, y: 0.1 }, label: "L" } },
  { at: 0.8, event: { type: "input.key", hand: "left", pos: { x: -0.43, y: -0.32 }, label: "E" } },
  { at: 0.95, event: { type: "input.key", hand: "right", pos: { x: 0.34, y: -0.32 }, label: "I" } },
  { at: 1.13, event: { type: "input.key", hand: "both", pos: { x: 0, y: 0.82 }, accent: "space", label: "␣" } },
  { at: 1.33, event: { type: "input.key", hand: "left", pos: { x: -0.55, y: 0.1 }, label: "S" } },
  { at: 1.48, event: { type: "input.key", hand: "right", pos: { x: 0.36, y: 0.1 }, label: "K" } },
  { at: 1.62, event: { type: "input.key", hand: "left", pos: { x: -0.4, y: 0.1 }, label: "D" } },
  { at: 1.78, event: { type: "input.key", hand: "right", pos: { x: 0.9, y: 0.1 }, accent: "confirm", label: "↵" } },
];

// Single continuous smooth figure-8 curve for mouse glide; clicks/scrolls share exact curve coordinates (zero teleport!)
function workstationMousePoint(u: number) {
  return {
    x: Math.sin(u * Math.PI * 2) * 0.68,
    y: Math.sin(u * Math.PI * 4) * 0.36,
  };
}

const WORKSTATION_MOUSE_DUR = 1.85;
const WORKSTATION_MOUSE_EVENTS: readonly {
  u: number;
  button?: "left" | "right";
  pressed?: boolean;
  scroll?: number;
}[] = [
  { u: 0.22, button: "left", pressed: true },
  { u: 0.32, button: "left", pressed: false },
  { u: 0.5, scroll: 0.85 },
  { u: 0.64, scroll: -0.8 },
  { u: 0.78, button: "right", pressed: true },
  { u: 0.88, button: "right", pressed: false },
];

const WORKSTATION_MOUSE_CUES: readonly CueEvent[] = WORKSTATION_MOUSE_EVENTS.map((e) => ({
  at: e.u * WORKSTATION_MOUSE_DUR,
  event: {
    type: "input.pointer",
    point: workstationMousePoint(e.u),
    ...(e.button ? { button: e.button } : {}),
    ...(e.pressed !== undefined ? { pressed: e.pressed } : {}),
    ...(e.scroll !== undefined ? { scroll: e.scroll } : {}),
  },
}));

const LAPTOP_CUES: readonly CueEvent[] = [
  { at: 0.08, event: { type: "input.key", hand: "left", pos: { x: -0.35, y: 0.5 }, label: "C" } },
  { at: 0.25, event: { type: "input.key", hand: "right", pos: { x: 0.49, y: -0.32 }, label: "O" } },
  { at: 0.42, event: { type: "input.key", hand: "left", pos: { x: -0.4, y: 0.1 }, label: "D" } },
  { at: 0.59, event: { type: "input.key", hand: "left", pos: { x: -0.43, y: -0.32 }, label: "E" } },
  { at: 0.8, event: { type: "input.key", hand: "both", pos: { x: 0, y: 0.82 }, accent: "space", label: "␣" } },
  { at: 1.04, event: { type: "input.key", hand: "left", pos: { x: -0.28, y: -0.32 }, label: "R" } },
  { at: 1.2, event: { type: "input.key", hand: "right", pos: { x: 0.19, y: -0.32 }, label: "U" } },
  { at: 1.36, event: { type: "input.key", hand: "right", pos: { x: 0.11, y: 0.5 }, label: "N" } },
  { at: 1.54, event: { type: "input.key", hand: "right", pos: { x: 0.9, y: 0.1 }, accent: "confirm", label: "↵" } },
];

const GUITAR_LOOP_CUES: readonly CueEvent[] = [
  // Chord 1 (upper neck) + Down - Down - Up - Down groove
  { at: 0.06, event: { type: "input.key", hand: "left", pos: { x: -0.82, y: -0.5 } } },
  { at: 0.12, event: { type: "input.key", hand: "right", pos: { x: 0.2, y: 0.2 } } },
  { at: 0.56, event: { type: "input.key", hand: "right", pos: { x: 0.25, y: 0.3 } } },
  { at: 0.84, event: { type: "input.key", hand: "right", pos: { x: 0.15, y: -0.25 } } },
  { at: 1.12, event: { type: "input.key", hand: "right", pos: { x: 0.3, y: 0.35 }, accent: "confirm" } },
  // Chord 2 (mid neck)
  { at: 1.54, event: { type: "input.key", hand: "left", pos: { x: -0.1, y: 0.0 } } },
  { at: 1.62, event: { type: "input.key", hand: "right", pos: { x: 0.2, y: 0.25 } } },
  { at: 2.04, event: { type: "input.key", hand: "right", pos: { x: 0.25, y: 0.3 } } },
  { at: 2.34, event: { type: "input.key", hand: "right", pos: { x: 0.15, y: -0.2 } } },
  { at: 2.64, event: { type: "input.key", hand: "right", pos: { x: 0.32, y: 0.35 }, accent: "space" } },
  // Chord 3 (lower neck)
  { at: 3.06, event: { type: "input.key", hand: "left", pos: { x: 0.72, y: 0.45 } } },
  { at: 3.14, event: { type: "input.key", hand: "right", pos: { x: 0.2, y: 0.25 } } },
  { at: 3.52, event: { type: "input.key", hand: "right", pos: { x: 0.28, y: 0.32 } } },
  { at: 3.84, event: { type: "input.key", hand: "right", pos: { x: 0.34, y: 0.4 }, accent: "confirm" } },
];

const GUITAR_STRUM_BURST: readonly CueEvent[] = [
  { at: 0.04, event: { type: "input.key", hand: "right", pos: { x: 0.22, y: 0.25 } } },
  { at: 0.36, event: { type: "input.key", hand: "right", pos: { x: 0.26, y: 0.32 } } },
  { at: 0.62, event: { type: "input.key", hand: "right", pos: { x: 0.15, y: -0.25 } } },
  { at: 0.88, event: { type: "input.key", hand: "right", pos: { x: 0.32, y: 0.4 }, accent: "confirm" } },
  { at: 1.24, event: { type: "input.key", hand: "right", pos: { x: 0.24, y: 0.3 } } },
];

let chordIndex = 0;
const CHORD_POSITIONS = [
  { x: -0.82, y: -0.5 },
  { x: -0.1, y: 0.0 },
  { x: 0.72, y: 0.45 },
] as const;

const WORKSTATION_SPEC: PropInteractionSpec = {
  id: "desk-workstation",
  label: "机械键鼠",
  loopDuration: 4.15,
  actions: [
    { id: "type", label: "敲敲键盘", title: "演示左右手交替敲击机械键盘与键帽高亮", duration: 1.95 },
    { id: "mouse", label: "滑动点击", title: "演示右手移至无线鼠标滑动、点击与滚轮", duration: WORKSTATION_MOUSE_DUR },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    const loop = this.loopDuration;
    fireCues(WORKSTATION_TYPING_CUES, prevT, nextT, loop, emit, engineTime);
    const phase = ((nextT % loop) + loop) % loop;
    const mouseStart = 2.02;
    const mouseEnd = mouseStart + WORKSTATION_MOUSE_DUR;
    if (phase >= mouseStart && phase <= mouseEnd) {
      const u = (phase - mouseStart) / WORKSTATION_MOUSE_DUR;
      emit({ type: "input.pointer", point: workstationMousePoint(u) }, engineTime);
      const shifted: CueEvent[] = WORKSTATION_MOUSE_CUES.map((c) => ({
        at: mouseStart + c.at,
        event: c.event,
      }));
      fireCues(shifted, prevT, nextT, loop, emit, engineTime);
    }
  },
  stepAction(actionId, prevT, nextT, emit, engineTime) {
    if (actionId === "type") {
      fireCues(WORKSTATION_TYPING_CUES, prevT, nextT, null, emit, engineTime);
      return;
    }
    if (actionId === "mouse") {
      const u = Math.min(1, Math.max(0, nextT / WORKSTATION_MOUSE_DUR));
      emit({ type: "input.pointer", point: workstationMousePoint(u) }, engineTime);
      fireCues(WORKSTATION_MOUSE_CUES, prevT, nextT, null, emit, engineTime);
    }
  },
};

const LAPTOP_SPEC: PropInteractionSpec = {
  id: "desk-laptop",
  label: "迷你笔记本",
  loopDuration: 3.4,
  actions: [
    { id: "type", label: "敲击打字", title: "演示屏幕后方双手敲击与机身轻震脉冲", duration: 1.6 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    const loop = this.loopDuration;
    fireCues(LAPTOP_CUES, prevT, nextT, loop, emit, engineTime);
    const secondBurst = LAPTOP_CUES.slice(0, 5).map((c) => ({
      at: 1.9 + c.at,
      event: c.event,
    }));
    fireCues(secondBurst, prevT, nextT, loop, emit, engineTime);
  },
  stepAction(_actionId, prevT, nextT, emit, engineTime) {
    fireCues(LAPTOP_CUES, prevT, nextT, null, emit, engineTime);
  },
};

const TABLET_SPEC: PropInteractionSpec = {
  id: "desk-tablet",
  label: "数位手绘板",
  loopDuration: 4.4,
  actions: [
    { id: "draw", label: "提笔画线", title: "演示右手执压感笔在手绘板上实时描线", duration: 1.8 },
    { id: "shortcut", label: "按快捷键", title: "演示左手点按左侧快捷旋钮与按键", duration: 0.9 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    const loop = this.loopDuration;
    const shortcutCues: CueEvent[] = [
      { at: 0.12, event: { type: "input.key", hand: "left", pos: { x: -0.8, y: -0.3 } } },
      { at: 2.35, event: { type: "input.key", hand: "left", pos: { x: -0.8, y: 0.25 } } },
    ];
    fireCues(shortcutCues, prevT, nextT, loop, emit, engineTime);
    const phase = ((nextT % loop) + loop) % loop;
    // Two distinct graceful figure-8 / wave strokes with pen-down pressure
    if (phase >= 0.3 && phase <= 2.1) {
      const u = (phase - 0.3) / 1.8;
      const x = -0.65 + u * 1.35;
      const y = Math.sin(u * Math.PI * 2.5) * 0.65;
      emit(
        {
          type: "input.pointer",
          point: { x, y },
          button: "left",
          pressed: u < 0.92,
        },
        engineTime,
      );
    } else if (phase >= 2.55 && phase <= 4.15) {
      const u = (phase - 2.55) / 1.6;
      const x = Math.cos(u * Math.PI * 2) * 0.68;
      const y = Math.sin(u * Math.PI * 4) * 0.55;
      emit(
        {
          type: "input.pointer",
          point: { x, y },
          button: "left",
          pressed: u < 0.92,
        },
        engineTime,
      );
    }
  },
  stepAction(actionId, prevT, nextT, emit, engineTime) {
    if (actionId === "shortcut") {
      const cues: CueEvent[] = [
        { at: 0.04, event: { type: "input.key", hand: "left", pos: { x: -0.8, y: -0.3 } } },
        { at: 0.36, event: { type: "input.key", hand: "left", pos: { x: -0.8, y: 0.2 } } },
      ];
      fireCues(cues, prevT, nextT, null, emit, engineTime);
      return;
    }
    const u = Math.min(1, Math.max(0, nextT / 1.8));
    const x = -0.7 + u * 1.45;
    const y = Math.sin(u * Math.PI * 3) * 0.68;
    emit(
      {
        type: "input.pointer",
        point: { x, y },
        button: "left",
        pressed: u < 0.92,
      },
      engineTime,
    );
  },
};

const GUITAR_SPEC: PropInteractionSpec = {
  id: "prop-guitar",
  label: "原声吉他",
  loopDuration: 4.4,
  actions: [
    { id: "strum", label: "扫弦弹奏", title: "演示右手节奏扫弦、琴弦震动与音孔声波", duration: 1.5 },
    { id: "chord", label: "切换和弦", title: "演示左手沿指板滑动按弦并拨响和弦", duration: 0.85 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    fireCues(GUITAR_LOOP_CUES, prevT, nextT, this.loopDuration, emit, engineTime);
  },
  stepAction(actionId, prevT, nextT, emit, engineTime) {
    if (actionId === "chord") {
      if (prevT <= 0.02 && nextT > 0.02) {
        const pos = CHORD_POSITIONS[chordIndex % CHORD_POSITIONS.length]!;
        chordIndex++;
        emit({ type: "input.key", hand: "left", pos }, engineTime);
      }
      if (prevT <= 0.16 && nextT > 0.16) {
        emit(
          { type: "input.key", hand: "right", pos: { x: 0.3, y: 0.35 }, accent: "confirm" },
          engineTime,
        );
      }
      return;
    }
    fireCues(GUITAR_STRUM_BURST, prevT, nextT, null, emit, engineTime);
  },
};

const FALLBACK_SPEC: PropInteractionSpec = {
  id: "custom-prop",
  label: "互动道具",
  loopDuration: 3.2,
  actions: [
    { id: "trigger", label: "触发互动", title: "向当前互动道具发送一次交互脉冲", duration: 1.2 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    fireCues(LAPTOP_CUES.slice(0, 6), prevT, nextT, this.loopDuration, emit, engineTime);
  },
  stepAction(_actionId, prevT, nextT, emit, engineTime) {
    fireCues(LAPTOP_CUES.slice(0, 5), prevT, nextT, null, emit, engineTime);
  },
};

const GAMEPAD_CUES: readonly CueEvent[] = [
  { at: 0.06, event: { type: "input.key", hand: "left", pos: { x: -0.6, y: -0.5 }, label: "↑" } },
  { at: 0.24, event: { type: "input.key", hand: "right", pos: { x: 0.6, y: 0.2 }, label: "A" } },
  { at: 0.42, event: { type: "input.key", hand: "left", pos: { x: -0.4, y: 0.2 }, label: "→" } },
  { at: 0.6, event: { type: "input.key", hand: "right", pos: { x: 0.2, y: 0.3 }, label: "B" } },
  { at: 0.78, event: { type: "input.key", hand: "right", pos: { x: 0.65, y: -0.2 }, label: "A" } },
  { at: 1.0, event: { type: "input.key", hand: "both", pos: { x: 0.5, y: 0 }, accent: "confirm", label: "★" } },
  { at: 1.45, event: { type: "input.key", hand: "left", pos: { x: -0.7, y: 0.1 }, label: "←" } },
  { at: 1.65, event: { type: "input.key", hand: "right", pos: { x: 0.6, y: 0.1 }, label: "A" } },
  { at: 1.85, event: { type: "input.key", hand: "right", pos: { x: 0.25, y: 0.3 }, label: "B" } },
];

const GAMEPAD_SPEC: PropInteractionSpec = {
  id: "prop-gamepad",
  label: "复古手柄",
  loopDuration: 2.5,
  actions: [
    { id: "combo", label: "搓招连按", title: "演示十字键与 AB 键快速连按并弹出按键徽标", duration: 1.2 },
    { id: "ultimate", label: "必杀重击", title: "双手齐按释放星标必杀", duration: 0.85 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    fireCues(GAMEPAD_CUES, prevT, nextT, this.loopDuration, emit, engineTime);
  },
  stepAction(actionId, prevT, nextT, emit, engineTime) {
    if (actionId === "ultimate") {
      fireCues(
        [
          { at: 0.04, event: { type: "input.key", hand: "left", pos: { x: -0.5, y: 0.3 }, label: "↓" } },
          { at: 0.18, event: { type: "input.key", hand: "left", pos: { x: -0.2, y: 0.1 }, label: "→" } },
          { at: 0.34, event: { type: "input.key", hand: "both", pos: { x: 0.5, y: 0 }, accent: "confirm", label: "★" } },
        ],
        prevT,
        nextT,
        null,
        emit,
        engineTime,
      );
      return;
    }
    fireCues(GAMEPAD_CUES.slice(0, 6), prevT, nextT, null, emit, engineTime);
  },
};

const SYNTH_CUES: readonly CueEvent[] = [
  { at: 0.08, event: { type: "input.key", hand: "left", pos: { x: -0.78, y: 0.1 }, label: "♪" } },
  { at: 0.3, event: { type: "input.key", hand: "left", pos: { x: -0.45, y: 0.1 }, label: "♫" } },
  { at: 0.52, event: { type: "input.key", hand: "right", pos: { x: 0.05, y: 0.1 }, label: "♪" } },
  { at: 0.76, event: { type: "input.key", hand: "right", pos: { x: 0.45, y: 0.1 }, label: "♫" } },
  { at: 1.0, event: { type: "input.key", hand: "right", pos: { x: 0.78, y: 0.1 }, accent: "confirm", label: "♪" } },
  { at: 1.32, event: { type: "input.key", hand: "left", pos: { x: -0.6, y: 0.1 }, label: "♫" } },
  { at: 1.56, event: { type: "input.key", hand: "right", pos: { x: 0.25, y: 0.1 }, label: "♪" } },
  { at: 1.82, event: { type: "input.key", hand: "both", pos: { x: 0.1, y: 0.1 }, accent: "space", label: "♫" } },
];

const SYNTH_SPEC: PropInteractionSpec = {
  id: "prop-synth",
  label: "迷你电子琴",
  loopDuration: 2.6,
  actions: [
    { id: "melody", label: "弹奏旋律", title: "演示左右手在黑白琴键上弹奏并飘出音符", duration: 1.9 },
    { id: "arpeggio", label: "和弦琶音", title: "快速从低音扫向高音弹出连续音符", duration: 1.1 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    fireCues(SYNTH_CUES, prevT, nextT, this.loopDuration, emit, engineTime);
  },
  stepAction(actionId, prevT, nextT, emit, engineTime) {
    if (actionId === "arpeggio") {
      fireCues(
        [
          { at: 0.04, event: { type: "input.key", hand: "left", pos: { x: -0.82, y: 0.1 }, label: "♪" } },
          { at: 0.18, event: { type: "input.key", hand: "left", pos: { x: -0.35, y: 0.1 }, label: "♫" } },
          { at: 0.32, event: { type: "input.key", hand: "right", pos: { x: 0.12, y: 0.1 }, label: "♪" } },
          { at: 0.46, event: { type: "input.key", hand: "right", pos: { x: 0.55, y: 0.1 }, label: "♫" } },
          { at: 0.62, event: { type: "input.key", hand: "right", pos: { x: 0.86, y: 0.1 }, accent: "confirm", label: "♪" } },
        ],
        prevT,
        nextT,
        null,
        emit,
        engineTime,
      );
      return;
    }
    fireCues(SYNTH_CUES, prevT, nextT, null, emit, engineTime);
  },
};

const BOOK_SPEC: PropInteractionSpec = {
  id: "prop-book",
  label: "精装书",
  loopDuration: 3.2,
  actions: [
    { id: "flip", label: "翻一页", title: "右手轻拂书角顺滑翻过一页", duration: 0.7 },
    { id: "browse", label: "疯狂翻书", title: "不断加速连续翻页查资料", duration: 1.7 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    fireCues(
      [
        { at: 0.2, event: { type: "input.key", hand: "right", pos: { x: 0.55, y: -0.1 } } },
        { at: 1.35, event: { type: "input.key", hand: "right", pos: { x: 0.55, y: -0.1 } } },
        { at: 1.62, event: { type: "input.key", hand: "right", pos: { x: 0.52, y: -0.08 } } },
        { at: 1.84, event: { type: "input.key", hand: "right", pos: { x: 0.5, y: -0.06 } } },
        { at: 2.02, event: { type: "input.key", hand: "right", pos: { x: 0.48, y: -0.08 } } },
        { at: 2.18, event: { type: "input.key", hand: "right", pos: { x: 0.52, y: -0.1 } } },
      ],
      prevT,
      nextT,
      this.loopDuration,
      emit,
      engineTime,
    );
  },
  stepAction(actionId, prevT, nextT, emit, engineTime) {
    if (actionId === "browse") {
      fireCues(
        [
          { at: 0.04, event: { type: "input.key", hand: "right", pos: { x: 0.55, y: -0.1 } } },
          { at: 0.24, event: { type: "input.key", hand: "right", pos: { x: 0.54, y: -0.08 } } },
          { at: 0.4, event: { type: "input.key", hand: "right", pos: { x: 0.52, y: -0.06 } } },
          { at: 0.53, event: { type: "input.key", hand: "right", pos: { x: 0.5, y: -0.08 } } },
          { at: 0.64, event: { type: "input.key", hand: "right", pos: { x: 0.48, y: -0.06 } } },
          { at: 0.73, event: { type: "input.key", hand: "right", pos: { x: 0.52, y: -0.08 } } },
          { at: 0.81, event: { type: "input.key", hand: "right", pos: { x: 0.5, y: -0.1 } } },
          { at: 0.89, event: { type: "input.key", hand: "right", pos: { x: 0.54, y: -0.08 } } },
          { at: 0.97, event: { type: "input.key", hand: "right", pos: { x: 0.5, y: -0.06 } } },
          { at: 1.05, event: { type: "input.key", hand: "right", pos: { x: 0.52, y: -0.08 } } },
          { at: 1.13, event: { type: "input.key", hand: "right", pos: { x: 0.54, y: -0.1 } } },
        ],
        prevT,
        nextT,
        null,
        emit,
        engineTime,
      );
      return;
    }
    fireCues(
      [{ at: 0.04, event: { type: "input.key", hand: "right", pos: { x: 0.55, y: -0.1 } } }],
      prevT,
      nextT,
      null,
      emit,
      engineTime,
    );
  },
};

const MUG_SPEC: PropInteractionSpec = {
  id: "prop-mug",
  label: "温热马克杯",
  loopDuration: 3.2,
  actions: [
    { id: "sip", label: "小啜一口", title: "双手轻捧暖杯微微上提抿一口", duration: 1.25 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    fireCues(
      [
        { at: 0.4, event: { type: "input.key", hand: "both", pos: { x: 0, y: -0.1 }, accent: "space" } },
      ],
      prevT,
      nextT,
      this.loopDuration,
      emit,
      engineTime,
    );
  },
  stepAction(_actionId, prevT, nextT, emit, engineTime) {
    fireCues(
      [{ at: 0.04, event: { type: "input.key", hand: "both", pos: { x: 0, y: -0.1 }, accent: "space" } }],
      prevT,
      nextT,
      null,
      emit,
      engineTime,
    );
  },
};

const MIC_SPEC: PropInteractionSpec = {
  id: "prop-mic",
  label: "桌面电容麦",
  loopDuration: 2.6,
  actions: [
    { id: "talk", label: "试音说话", title: "向桌面电容麦发出一段清晰声波脉冲", duration: 1.4 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    fireCues(
      [
        { at: 0.12, event: { type: "input.key", hand: "right", pos: { x: 0.4, y: -0.1 } } },
        { at: 0.78, event: { type: "input.key", hand: "right", pos: { x: 0.42, y: -0.15 } } },
        { at: 1.48, event: { type: "input.key", hand: "right", pos: { x: 0.38, y: -0.1 } } },
      ],
      prevT,
      nextT,
      this.loopDuration,
      emit,
      engineTime,
    );
  },
  stepAction(_actionId, prevT, nextT, emit, engineTime) {
    fireCues(
      [
        { at: 0.04, event: { type: "input.key", hand: "right", pos: { x: 0.4, y: -0.1 } } },
        { at: 0.56, event: { type: "input.key", hand: "right", pos: { x: 0.42, y: -0.15 } } },
      ],
      prevT,
      nextT,
      null,
      emit,
      engineTime,
    );
  },
};

const MUYU_SPEC: PropInteractionSpec = {
  id: "prop-muyu",
  label: "电子木鱼",
  loopDuration: 2.8,
  actions: [
    { id: "knock", label: "敲一下 +1", title: "右手挥槌轻敲木鱼，功德 +1", duration: 0.75 },
    { id: "rapid", label: "连敲功德", title: "不断加速连续敲击攒满 +1", duration: 1.7 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    fireCues(
      [
        { at: 0.16, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } },
        { at: 0.88, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } },
        { at: 1.38, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } },
        { at: 1.66, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } },
        { at: 1.88, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } },
        { at: 2.06, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, accent: "confirm", label: "+1" } },
      ],
      prevT,
      nextT,
      this.loopDuration,
      emit,
      engineTime,
    );
  },
  stepAction(actionId, prevT, nextT, emit, engineTime) {
    if (actionId === "rapid") {
      fireCues(
        [
          { at: 0.04, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } },
          { at: 0.28, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } },
          { at: 0.48, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } },
          { at: 0.64, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } },
          { at: 0.78, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } },
          { at: 0.9, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } },
          { at: 1.01, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } },
          { at: 1.12, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, accent: "confirm", label: "+1" } },
        ],
        prevT,
        nextT,
        null,
        emit,
        engineTime,
      );
      return;
    }
    fireCues(
      [{ at: 0.04, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 }, label: "+1" } }],
      prevT,
      nextT,
      null,
      emit,
      engineTime,
    );
  },
};

const CAMERA_SPEC: PropInteractionSpec = {
  id: "prop-camera",
  label: "复古小相机",
  loopDuration: 3.4,
  actions: [
    { id: "snap", label: "按下快门", title: "举起相机到眼前按下快门并闪光", duration: 1.25 },
    { id: "burst", label: "连拍三张", title: "举起相机连续咔嚓三张闪光", duration: 1.85 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    fireCues(
      [
        { at: 0.3, event: { type: "input.key", hand: "right", pos: { x: 0.45, y: -0.1 }, accent: "confirm" } },
        { at: 1.9, event: { type: "input.key", hand: "right", pos: { x: 0.45, y: -0.1 }, accent: "confirm" } },
        { at: 2.22, event: { type: "input.key", hand: "right", pos: { x: 0.45, y: -0.1 }, accent: "confirm" } },
      ],
      prevT,
      nextT,
      this.loopDuration,
      emit,
      engineTime,
    );
  },
  stepAction(actionId, prevT, nextT, emit, engineTime) {
    if (actionId === "burst") {
      fireCues(
        [
          { at: 0.04, event: { type: "input.key", hand: "right", pos: { x: 0.45, y: -0.1 }, accent: "confirm" } },
          { at: 0.34, event: { type: "input.key", hand: "right", pos: { x: 0.45, y: -0.1 }, accent: "confirm" } },
          { at: 0.64, event: { type: "input.key", hand: "right", pos: { x: 0.45, y: -0.1 }, accent: "confirm" } },
        ],
        prevT,
        nextT,
        null,
        emit,
        engineTime,
      );
      return;
    }
    fireCues(
      [{ at: 0.04, event: { type: "input.key", hand: "right", pos: { x: 0.45, y: -0.1 }, accent: "confirm" } }],
      prevT,
      nextT,
      null,
      emit,
      engineTime,
    );
  },
};

const BOBA_SPEC: PropInteractionSpec = {
  id: "prop-boba",
  label: "珍珠奶茶",
  loopDuration: 3.2,
  actions: [
    { id: "sip", label: "轻啜一口", title: "托起吸管悠闲喝一口珍珠奶茶", duration: 1.35 },
    { id: "shake", label: "摇匀珍珠", title: "双手轻摇奶茶让杯底珍珠跳动起来", duration: 1.65 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    fireCues(
      [
        { at: 0.2, event: { type: "input.key", hand: "left", pos: { x: -0.35, y: 0.1 } } },
        { at: 0.42, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 } } },
        { at: 0.64, event: { type: "input.key", hand: "left", pos: { x: -0.35, y: -0.1 } } },
        { at: 0.86, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: -0.1 } } },
        { at: 1.6, event: { type: "input.pointer", point: { x: 0, y: -0.35 }, button: "left", pressed: true } },
        { at: 2.3, event: { type: "input.pointer", point: { x: 0, y: 0.1 }, button: "left", pressed: false } },
      ],
      prevT,
      nextT,
      this.loopDuration,
      emit,
      engineTime,
    );
  },
  stepAction(actionId, prevT, nextT, emit, engineTime) {
    if (actionId === "shake") {
      fireCues(
        [
          { at: 0.04, event: { type: "input.key", hand: "left", pos: { x: -0.4, y: -0.2 } } },
          { at: 0.24, event: { type: "input.key", hand: "right", pos: { x: 0.4, y: 0.2 } } },
          { at: 0.44, event: { type: "input.key", hand: "left", pos: { x: -0.4, y: 0.2 } } },
          { at: 0.64, event: { type: "input.key", hand: "right", pos: { x: 0.4, y: -0.2 } } },
          { at: 0.84, event: { type: "input.key", hand: "left", pos: { x: -0.35, y: -0.1 } } },
          { at: 1.04, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: 0.1 } } },
        ],
        prevT,
        nextT,
        null,
        emit,
        engineTime,
      );
      return;
    }
    fireCues(
      [
        { at: 0.04, event: { type: "input.pointer", point: { x: 0, y: -0.4 }, button: "left", pressed: true } },
        { at: 0.9, event: { type: "input.pointer", point: { x: 0, y: 0.1 }, button: "left", pressed: false } },
      ],
      prevT,
      nextT,
      null,
      emit,
      engineTime,
    );
  },
};

const MAGIC_WAND_SPEC: PropInteractionSpec = {
  id: "prop-magic-wand",
  label: "星光魔法棒",
  loopDuration: 3.4,
  actions: [
    { id: "swish", label: "轻挥魔杖", title: "右手柔和画弧挥舞星光魔法棒", duration: 1.5 },
    { id: "cast", label: "释放星光", title: "高举魔杖激发明亮星芒光环", duration: 1.6 },
  ],
  stepDemo(prevT, nextT, emit, engineTime) {
    const loop = this.loopDuration;
    const phase = ((nextT % loop) + loop) % loop;
    if (phase >= 0.2 && phase <= 1.7) {
      const u = (phase - 0.2) / 1.5;
      emit(
        {
          type: "input.pointer",
          point: {
            x: Math.sin(u * Math.PI * 2) * 0.6,
            y: Math.sin(u * Math.PI * 4) * 0.4,
          },
        },
        engineTime,
      );
    }
    fireCues(
      [
        { at: 2.0, event: { type: "input.key", hand: "right", pos: { x: 0.5, y: -0.35 }, accent: "confirm" } },
        { at: 2.35, event: { type: "input.key", hand: "right", pos: { x: 0.65, y: -0.15 }, accent: "confirm" } },
        { at: 2.7, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: -0.4 }, accent: "confirm" } },
      ],
      prevT,
      nextT,
      loop,
      emit,
      engineTime,
    );
  },
  stepAction(actionId, prevT, nextT, emit, engineTime) {
    if (actionId === "cast") {
      fireCues(
        [
          { at: 0.04, event: { type: "input.key", hand: "right", pos: { x: 0.5, y: -0.35 }, accent: "confirm" } },
          { at: 0.32, event: { type: "input.key", hand: "right", pos: { x: 0.65, y: -0.15 }, accent: "confirm" } },
          { at: 0.62, event: { type: "input.key", hand: "right", pos: { x: 0.35, y: -0.45 }, accent: "confirm" } },
          { at: 0.94, event: { type: "input.key", hand: "right", pos: { x: 0.55, y: -0.25 }, accent: "confirm" } },
        ],
        prevT,
        nextT,
        null,
        emit,
        engineTime,
      );
      return;
    }
    const u = Math.min(1, Math.max(0, nextT / 1.5));
    emit(
      {
        type: "input.pointer",
        point: {
          x: Math.sin(u * Math.PI * 2) * 0.65,
          y: Math.sin(u * Math.PI * 4) * 0.42,
        },
      },
      engineTime,
    );
  },
};

const SPECS: Record<string, PropInteractionSpec> = {
  "desk-workstation": WORKSTATION_SPEC,
  "desk-laptop": LAPTOP_SPEC,
  "desk-tablet": TABLET_SPEC,
  "prop-guitar": GUITAR_SPEC,
  "prop-gamepad": GAMEPAD_SPEC,
  "prop-synth": SYNTH_SPEC,
  "prop-book": BOOK_SPEC,
  "prop-mug": MUG_SPEC,
  "prop-mic": MIC_SPEC,
  "prop-muyu": MUYU_SPEC,
  "prop-camera": CAMERA_SPEC,
  "prop-boba": BOBA_SPEC,
  "prop-magic-wand": MAGIC_WAND_SPEC,
};

export function getPropInteractionSpec(propId: string): PropInteractionSpec {
  return SPECS[propId] ?? FALLBACK_SPEC;
}
