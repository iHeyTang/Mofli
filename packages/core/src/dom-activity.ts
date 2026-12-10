import {
  clamp,
  type InputHandSide,
  type KeyAccent,
  type PetEvent,
  type Point,
  type PointerButton,
} from "./index.js";

export interface DomActivityTarget {
  handle(event: PetEvent, time: number): void;
}

export interface DomActivityOptions {
  /** Event target for DOM listeners (defaults to window). */
  target?: Window | HTMLElement | Document;
  /** Optional monotonic clock in seconds (defaults to elapsed seconds since binding). */
  getTime?: () => number;
  /** Forward privacy-safe keyboard hand/zone pulses (default true). */
  keyboard?: boolean;
  /** Forward normalized pointer movement/click/scroll telemetry (default true). */
  pointer?: boolean;
  /** Automatically trigger privacy shield on password / sensitive fields (default true). */
  passwordPrivacy?: boolean;
  /** Attach physical keycap legend from KeyboardEvent.code for floating keycap popups (default true). */
  keyLabels?: boolean;
  /** Optional hook called after each forwarded event (e.g. to trigger immediate render). */
  onEvent?: (event: PetEvent) => void;
}

export interface DomActivityController {
  /** Explicitly toggle privacy shield (OR'd with automatic password-field detection). */
  setPrivacy(active: boolean): void;
  /** Detach all DOM listeners and clear active privacy state if set by this binder. */
  destroy(): void;
}

interface KeyZone {
  hand: InputHandSide;
  pos: Point;
  accent: KeyAccent;
  label?: string;
}

// Physical KeyboardEvent.code -> short physical keycap legend (never reads KeyboardEvent.key / IME text).
const CODE_LABELS: Record<string, string> = {
  Escape: "ESC",
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  Backspace: "⌫",
  Tab: "⇥",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  CapsLock: "⇪",
  Semicolon: ";",
  Quote: "'",
  Enter: "↵",
  NumpadEnter: "↵",
  ShiftLeft: "⇧",
  ShiftRight: "⇧",
  Comma: ",",
  Period: ".",
  Slash: "/",
  ControlLeft: "^",
  ControlRight: "^",
  AltLeft: "⌥",
  AltRight: "⌥",
  MetaLeft: "⌘",
  MetaRight: "⌘",
  Space: "␣",
  ArrowLeft: "←",
  ArrowDown: "↓",
  ArrowUp: "↑",
  ArrowRight: "→",
};

function labelForKeyboardCode(code: string): string | undefined {
  const direct = CODE_LABELS[code];
  if (direct) return direct;
  if (/^Key([A-Z])$/.test(code)) return code.slice(3);
  if (/^Digit([0-9])$/.test(code)) return code.slice(5);
  if (/^Numpad([0-9])$/.test(code)) return code.slice(6);
  if (/^F([1-9]|1[0-2])$/.test(code)) return code;
  return undefined;
}

// Physical KeyboardEvent.code -> normalized desk zone ([-1, 1] x [-1, 1]).
// Uses physical slot codes only — never reads or transmits typed characters.
const CODE_ZONES: Record<string, KeyZone> = {
  // Row 0 (top / numbers)
  Escape: { hand: "left", pos: { x: -0.92, y: -0.82 }, accent: "esc" },
  Backquote: { hand: "left", pos: { x: -0.88, y: -0.74 }, accent: "normal" },
  Digit1: { hand: "left", pos: { x: -0.78, y: -0.74 }, accent: "normal" },
  Digit2: { hand: "left", pos: { x: -0.64, y: -0.74 }, accent: "normal" },
  Digit3: { hand: "left", pos: { x: -0.49, y: -0.74 }, accent: "normal" },
  Digit4: { hand: "left", pos: { x: -0.34, y: -0.74 }, accent: "normal" },
  Digit5: { hand: "left", pos: { x: -0.19, y: -0.74 }, accent: "normal" },
  Digit6: { hand: "right", pos: { x: -0.04, y: -0.74 }, accent: "normal" },
  Digit7: { hand: "right", pos: { x: 0.11, y: -0.74 }, accent: "normal" },
  Digit8: { hand: "right", pos: { x: 0.26, y: -0.74 }, accent: "normal" },
  Digit9: { hand: "right", pos: { x: 0.41, y: -0.74 }, accent: "normal" },
  Digit0: { hand: "right", pos: { x: 0.56, y: -0.74 }, accent: "normal" },
  Minus: { hand: "right", pos: { x: 0.7, y: -0.74 }, accent: "normal" },
  Equal: { hand: "right", pos: { x: 0.82, y: -0.74 }, accent: "normal" },
  Backspace: { hand: "right", pos: { x: 0.92, y: -0.74 }, accent: "normal" },

  // Row 1 (QWERTY)
  Tab: { hand: "left", pos: { x: -0.88, y: -0.32 }, accent: "normal" },
  KeyQ: { hand: "left", pos: { x: -0.74, y: -0.32 }, accent: "normal" },
  KeyW: { hand: "left", pos: { x: -0.58, y: -0.32 }, accent: "normal" },
  KeyE: { hand: "left", pos: { x: -0.43, y: -0.32 }, accent: "normal" },
  KeyR: { hand: "left", pos: { x: -0.28, y: -0.32 }, accent: "normal" },
  KeyT: { hand: "left", pos: { x: -0.12, y: -0.32 }, accent: "normal" },
  KeyY: { hand: "right", pos: { x: 0.04, y: -0.32 }, accent: "normal" },
  KeyU: { hand: "right", pos: { x: 0.19, y: -0.32 }, accent: "normal" },
  KeyI: { hand: "right", pos: { x: 0.34, y: -0.32 }, accent: "normal" },
  KeyO: { hand: "right", pos: { x: 0.49, y: -0.32 }, accent: "normal" },
  KeyP: { hand: "right", pos: { x: 0.64, y: -0.32 }, accent: "normal" },
  BracketLeft: { hand: "right", pos: { x: 0.77, y: -0.32 }, accent: "normal" },
  BracketRight: { hand: "right", pos: { x: 0.88, y: -0.32 }, accent: "normal" },
  Backslash: { hand: "right", pos: { x: 0.94, y: -0.32 }, accent: "normal" },

  // Row 2 (ASDF)
  CapsLock: { hand: "left", pos: { x: -0.88, y: 0.1 }, accent: "normal" },
  KeyA: { hand: "left", pos: { x: -0.7, y: 0.1 }, accent: "normal" },
  KeyS: { hand: "left", pos: { x: -0.55, y: 0.1 }, accent: "normal" },
  KeyD: { hand: "left", pos: { x: -0.4, y: 0.1 }, accent: "normal" },
  KeyF: { hand: "left", pos: { x: -0.25, y: 0.1 }, accent: "normal" },
  KeyG: { hand: "left", pos: { x: -0.1, y: 0.1 }, accent: "normal" },
  KeyH: { hand: "right", pos: { x: 0.06, y: 0.1 }, accent: "normal" },
  KeyJ: { hand: "right", pos: { x: 0.21, y: 0.1 }, accent: "normal" },
  KeyK: { hand: "right", pos: { x: 0.36, y: 0.1 }, accent: "normal" },
  KeyL: { hand: "right", pos: { x: 0.51, y: 0.1 }, accent: "normal" },
  Semicolon: { hand: "right", pos: { x: 0.66, y: 0.1 }, accent: "normal" },
  Quote: { hand: "right", pos: { x: 0.78, y: 0.1 }, accent: "normal" },
  Enter: { hand: "right", pos: { x: 0.9, y: 0.1 }, accent: "confirm" },
  NumpadEnter: { hand: "right", pos: { x: 0.9, y: 0.1 }, accent: "confirm" },

  // Row 3 (ZXCV)
  ShiftLeft: { hand: "left", pos: { x: -0.86, y: 0.5 }, accent: "normal" },
  KeyZ: { hand: "left", pos: { x: -0.66, y: 0.5 }, accent: "normal" },
  KeyX: { hand: "left", pos: { x: -0.5, y: 0.5 }, accent: "normal" },
  KeyC: { hand: "left", pos: { x: -0.35, y: 0.5 }, accent: "normal" },
  KeyV: { hand: "left", pos: { x: -0.2, y: 0.5 }, accent: "normal" },
  KeyB: { hand: "left", pos: { x: -0.05, y: 0.5 }, accent: "normal" },
  KeyN: { hand: "right", pos: { x: 0.11, y: 0.5 }, accent: "normal" },
  KeyM: { hand: "right", pos: { x: 0.26, y: 0.5 }, accent: "normal" },
  Comma: { hand: "right", pos: { x: 0.42, y: 0.5 }, accent: "normal" },
  Period: { hand: "right", pos: { x: 0.57, y: 0.5 }, accent: "normal" },
  Slash: { hand: "right", pos: { x: 0.72, y: 0.5 }, accent: "normal" },
  ShiftRight: { hand: "right", pos: { x: 0.88, y: 0.5 }, accent: "normal" },

  // Row 4 (Space / modifiers / arrows)
  ControlLeft: { hand: "left", pos: { x: -0.88, y: 0.82 }, accent: "normal" },
  AltLeft: { hand: "left", pos: { x: -0.68, y: 0.82 }, accent: "normal" },
  MetaLeft: { hand: "left", pos: { x: -0.5, y: 0.82 }, accent: "normal" },
  Space: { hand: "both", pos: { x: 0, y: 0.82 }, accent: "space" },
  MetaRight: { hand: "right", pos: { x: 0.5, y: 0.82 }, accent: "normal" },
  AltRight: { hand: "right", pos: { x: 0.68, y: 0.82 }, accent: "normal" },
  ControlRight: { hand: "right", pos: { x: 0.88, y: 0.82 }, accent: "normal" },
  ArrowLeft: { hand: "right", pos: { x: 0.76, y: 0.82 }, accent: "normal" },
  ArrowDown: { hand: "right", pos: { x: 0.84, y: 0.84 }, accent: "normal" },
  ArrowUp: { hand: "right", pos: { x: 0.84, y: 0.68 }, accent: "normal" },
  ArrowRight: { hand: "right", pos: { x: 0.92, y: 0.82 }, accent: "normal" },
};

/**
 * Privacy-safe mapper from physical KeyboardEvent.code to hand side, normalized zone, and accent.
 * Never reads or returns typed characters.
 */
export function classifyKeyboardCode(code: string): KeyZone {
  const label = labelForKeyboardCode(code);
  const direct = CODE_ZONES[code];
  if (direct) {
    return {
      hand: direct.hand,
      pos: { ...direct.pos },
      accent: direct.accent,
      ...(label ? { label } : {}),
    };
  }
  if (/^F([1-6])$/.test(code)) {
    const n = Number(code.slice(1));
    return {
      hand: "left",
      pos: { x: -0.86 + (n - 1) * 0.14, y: -0.86 },
      accent: "normal",
      ...(label ? { label } : {}),
    };
  }
  if (/^F([7-9]|1[0-2])$/.test(code)) {
    const n = Number(code.slice(1));
    return {
      hand: "right",
      pos: { x: 0.04 + (n - 7) * 0.15, y: -0.86 },
      accent: "normal",
      ...(label ? { label } : {}),
    };
  }
  if (code.startsWith("Numpad")) {
    return {
      hand: "right",
      pos: { x: 0.86, y: 0.1 },
      accent: "normal",
      ...(label ? { label } : {}),
    };
  }
  return {
    hand: "right",
    pos: { x: 0.32, y: 0.1 },
    accent: "normal",
    ...(label ? { label } : {}),
  };
}

function isSensitiveField(node: EventTarget | null): boolean {
  if (!node || typeof Element === "undefined" || !(node instanceof Element)) {
    return false;
  }
  if (node.closest("[data-mofli-privacy]")) return true;
  if (typeof HTMLInputElement !== "undefined" && node instanceof HTMLInputElement) {
    if (node.type === "password") return true;
    const ac = (node.autocomplete || "").toLowerCase();
    if (/\b(current-password|new-password|one-time-code|cc-number|cc-csc)\b/.test(ac)) {
      return true;
    }
  }
  return false;
}

function pointerButtonOf(button: number): PointerButton | undefined {
  if (button === 0) return "left";
  if (button === 2) return "right";
  if (button === 1) return "middle";
  return undefined;
}

/**
 * Opt-in browser DOM binder that translates window/element keyboard, pointer, and
 * password-field focus events into Mofli's privacy-safe PetEvent protocol.
 */
export function bindDomActivity(
  pet: DomActivityTarget,
  options: DomActivityOptions = {},
): DomActivityController {
  const target = options.target ?? window;
  const startedAt = performance.now() / 1000;
  const now = () =>
    options.getTime
      ? options.getTime()
      : Math.max(0, performance.now() / 1000 - startedAt);
  const enableKeyboard = options.keyboard !== false;
  const enablePointer = options.pointer !== false;
  const enablePasswordPrivacy = options.passwordPrivacy !== false;
  const enableKeyLabels = options.keyLabels !== false;

  const abort = new AbortController();
  const signal = abort.signal;
  let dead = false;
  let manualPrivacy = false;
  let autoPrivacy =
    enablePasswordPrivacy && typeof document !== "undefined"
      ? isSensitiveField(document.activeElement)
      : false;
  let lastPrivacySent = false;
  let lastPointer: Point = { x: 0, y: 0 };

  const emit = (event: PetEvent) => {
    if (dead) return;
    pet.handle(event, now());
    options.onEvent?.(event);
  };

  const syncPrivacy = () => {
    const next = manualPrivacy || autoPrivacy;
    if (next === lastPrivacySent) return;
    lastPrivacySent = next;
    emit({ type: "privacy", active: next });
  };

  if (autoPrivacy) syncPrivacy();

  const normalizeClient = (clientX: number, clientY: number): Point => {
    if (typeof HTMLElement !== "undefined" && target instanceof HTMLElement) {
      const box = target.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        return {
          x: clamp(((clientX - box.left) / box.width) * 2 - 1),
          y: clamp(((clientY - box.top) / box.height) * 2 - 1),
        };
      }
    }
    const w = Math.max(1, window.innerWidth || 1);
    const h = Math.max(1, window.innerHeight || 1);
    return {
      x: clamp((clientX / w) * 2 - 1),
      y: clamp((clientY / h) * 2 - 1),
    };
  };

  if (enableKeyboard) {
    target.addEventListener(
      "keydown",
      (raw) => {
        const e = raw as KeyboardEvent;
        if (e.repeat) return;
        if (lastPrivacySent) return;
        const zone = classifyKeyboardCode(e.code || "");
        emit({
          type: "input.key",
          hand: zone.hand,
          pos: zone.pos,
          accent: zone.accent,
          ...(enableKeyLabels && zone.label ? { label: zone.label } : {}),
          pressed: true,
        });
      },
      { signal },
    );
    target.addEventListener(
      "keyup",
      (raw) => {
        const e = raw as KeyboardEvent;
        if (lastPrivacySent) return;
        const zone = classifyKeyboardCode(e.code || "");
        emit({
          type: "input.key",
          hand: zone.hand,
          pos: zone.pos,
          accent: zone.accent,
          pressed: false,
        });
      },
      { signal },
    );
  }

  if (enablePointer) {
    target.addEventListener(
      "pointermove",
      (raw) => {
        const e = raw as PointerEvent;
        lastPointer = normalizeClient(e.clientX, e.clientY);
        emit({ type: "input.pointer", point: lastPointer });
      },
      { signal, passive: true },
    );
    target.addEventListener(
      "pointerdown",
      (raw) => {
        const e = raw as PointerEvent;
        lastPointer = normalizeClient(e.clientX, e.clientY);
        const button = pointerButtonOf(e.button);
        emit({
          type: "input.pointer",
          point: lastPointer,
          ...(button ? { button, pressed: true } : {}),
        });
      },
      { signal, passive: true },
    );
    target.addEventListener(
      "pointerup",
      (raw) => {
        const e = raw as PointerEvent;
        lastPointer = normalizeClient(e.clientX, e.clientY);
        const button = pointerButtonOf(e.button);
        if (!button) return;
        emit({
          type: "input.pointer",
          point: lastPointer,
          button,
          pressed: false,
        });
      },
      { signal, passive: true },
    );
    target.addEventListener(
      "wheel",
      (raw) => {
        const e = raw as WheelEvent;
        if (!Number.isFinite(e.deltaY) || e.deltaY === 0) return;
        emit({
          type: "input.pointer",
          point: lastPointer,
          scroll: clamp(e.deltaY / 120, -1, 1),
        });
      },
      { signal, passive: true },
    );
  }

  if (enablePasswordPrivacy && typeof document !== "undefined") {
    document.addEventListener(
      "focusin",
      (e) => {
        autoPrivacy = isSensitiveField(e.target);
        syncPrivacy();
      },
      { signal },
    );
    document.addEventListener(
      "focusout",
      () => {
        queueMicrotask(() => {
          if (dead) return;
          autoPrivacy = isSensitiveField(document.activeElement);
          syncPrivacy();
        });
      },
      { signal },
    );
  }

  return {
    setPrivacy(active: boolean) {
      manualPrivacy = Boolean(active);
      syncPrivacy();
    },
    destroy() {
      if (dead) return;
      if (lastPrivacySent) {
        lastPrivacySent = false;
        emit({ type: "privacy", active: false });
      }
      dead = true;
      abort.abort();
    },
  };
}
