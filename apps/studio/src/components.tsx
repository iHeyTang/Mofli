import {
  useEffect,
  useState,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Button, Slider, Label } from "@heroui/react";
import {
  PetEngine,
  PettingDetector,
  SecondaryMotionSolver,
  composeAttachments,
  headMounts,
  resolveHandGuide,
  type Attachment,
  type CueSignal,
  type MountDynamicsMap,
  type Rig,
  type Skin,
  type RigConfig,
  type RigPose,
  type SemanticIntent,
} from "@mofli/core";
import {
  createCanvasFrameRenderer,
  createSvgRenderer,
  type FrameRenderer,
} from "@mofli/core/browser";
import { model } from "./model.js";
export function useModel() {
  useSyncExternalStore(model.subscribe, model.snapshot);
  return model;
}
export function Action({
  children,
  onPress,
  title,
  id,
  primary = false,
  disabled = false,
}: {
  children: ReactNode;
  onPress: () => void;
  title?: string;
  id?: string;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Button
      id={id}
      size="sm"
      variant={primary ? "primary" : "ghost"}
      onPress={onPress}
      aria-label={title}
      isDisabled={disabled}
    >
      {children}
    </Button>
  );
}
export function Thumbnail({
  rig,
  skin,
  config = {},
  pose = {},
  intent,
  cue,
  time = 1,
  attachment,
  attachmentColor,
  attachments,
  accessoryOnly = false,
}: {
  rig: Rig;
  skin: Skin;
  config?: RigConfig;
  pose?: RigPose;
  intent?: SemanticIntent;
  cue?: CueSignal;
  time?: number;
  attachment?: Attachment;
  attachmentColor?: string;
  attachments?: import("@mofli/core").AttachmentInstance[];
  accessoryOnly?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const signature = JSON.stringify([
    skin,
    config,
    pose,
    intent,
    cue?.kind,
    cue?.text,
    cue?.color,
    time,
    attachment?.id,
    attachmentColor,
    attachments?.map((a) => [a.id, a.attachment.id, a.parameters, a.color]),
    accessoryOnly,
  ]);
  useEffect(() => {
    const renderer = createSvgRenderer(ref.current!);
    const filtered = Object.fromEntries(
      Object.entries(pose).filter(([k]) => k in (rig.poseParameters ?? {})),
    );
    const engine = new PetEngine(rig, skin, {
      rigConfig: config,
      pose: filtered,
    });
    if (intent) engine.react(intent, 0);
    if (cue) engine.emitCue({ ...cue, duration: 1.0 }, 0);
    if (attachments?.length) engine.setHandGuide(resolveHandGuide(attachments));
    const frame = engine.sample(time, !intent && !cue);
    const isSurfaceDecal =
      attachment?.slot === "body.surface" || attachment?.mount === "face.eyes";
    // Catalog thumbnails use a clean upright head basis so every icon sits level regardless of skin tilt.
    if (accessoryOnly && !isSurfaceDecal && attachment && frame.mounts?.[attachment.mount]) {
      const neutral = headMounts({
        center: { x: 0, y: 0 },
        radius: 100,
        top: 95,
        bottom: 95,
        visibility: 1,
        gaze: { yaw: 0, pitch: 4, roll: 0 },
        eyeSplit: 21,
      });
      if (neutral[attachment.mount])
        frame.mounts = { ...frame.mounts, [attachment.mount]: neutral[attachment.mount]! };
      if (attachment.mount !== "head.eyes" && attachment.mount !== "face.eyes") {
        const members = frame.mounts?.[attachment.mount]?.members;
        if (members) {
          const values = Object.values(members),
            center =
              values.reduce((sum, m) => sum + (m.volume?.origin.x ?? 0), 0) /
              values.length;
          for (const member of values)
            if (member.volume) {
              const x = center + (member.volume.origin.x - center) * 0.66;
              member.volume.origin.x = x;
              const [a, b, c, d, , y] = member.matrix;
              member.matrix = [a, b, c, d, x, y];
            }
        }
      }
    }
    const mounted = attachment
      ? composeAttachments(frame, [
          {
            id: "preview",
            attachment,
            ...(attachmentColor ? { color: attachmentColor } : {}),
          },
        ])
      : attachments?.length
        ? composeAttachments(frame, attachments)
        : frame;
    if (accessoryOnly && !isSurfaceDecal) {
      mounted.shapes = mounted.shapes.filter((s) =>
        s.id.startsWith("attachment-preview-"),
      );
      if (attachment?.mount === "character.orbit") {
        mounted.shapes.unshift({
          id: "orbit-preview-guide",
          kind: "ellipse",
          attrs: {
            cx: 0,
            cy: -10,
            rx: 56,
            ry: 48,
            fill: frame.palette?.ink ?? "#20231f",
            opacity: 0.12,
          },
        });
      }
    }
    renderer.render(mounted);
    if (accessoryOnly) {
      const target = isSurfaceDecal
        ? ((renderer.svg.querySelector("path") as SVGGraphicsElement | null) ??
            renderer.svg)
        : renderer.svg;
      const box = target.getBBox();
      const pad = Math.max(box.width, box.height) * (isSurfaceDecal ? 0.14 : 0.16) + 3;
      renderer.svg.setAttribute(
        "viewBox",
        `${box.x - pad} ${box.y - pad} ${box.width + pad * 2} ${box.height + pad * 2}`,
      );
    }
    renderer.svg.setAttribute("aria-hidden", "true");
    return () => renderer.destroy();
  }, [rig, signature]);
  return <div className="pet-thumbnail" ref={ref} />;
}
export function Range({
  id,
  label,
  value,
  min,
  max,
  onChange,
  step = 0.01,
  showPercent = false,
  unit = "",
}: {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  step?: number;
  showPercent?: boolean;
  unit?: string;
}) {
  const formatted = showPercent
    ? `${Math.round(value * 100)}%`
    : step >= 1
      ? `${Number.isInteger(value) ? value : Number(value).toFixed(1)}${unit}`
      : `${Number(value).toFixed(2)}${unit}`;
  return (
    <Slider
      id={id}
      className="parameter-slider"
      aria-label={label}
      value={value}
      minValue={min}
      maxValue={max}
      step={step}
      formatOptions={showPercent ? { style: "percent" } : undefined}
      onChange={(v) => onChange(Math.max(min, Math.min(max, Number(v))))}
    >
      <Label>{label}</Label>
      <Slider.Output>{formatted}</Slider.Output>
      <Slider.Track>
        <Slider.Fill />
        <Slider.Thumb />
      </Slider.Track>
    </Slider>
  );
}
export function PlaybackSlider() {
  const m = useModel();
  const [, refresh] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => refresh((n) => n + 1), 100);
    return () => clearInterval(id);
  }, []);
  return (
    <Slider
      id="seek"
      className="playback-slider"
      aria-label="播放进度"
      minValue={0}
      maxValue={m.duration}
      step={0.01}
      value={m.progress}
      onChange={(v) => m.seek(Number(v))}
    >
      <Slider.Track>
        <Slider.Fill />
        <Slider.Thumb />
      </Slider.Track>
    </Slider>
  );
}

export function PetStage() {
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const m = useModel();
  useEffect(() => {
    const renderer: FrameRenderer =
      m.renderMode === "canvas"
        ? createCanvasFrameRenderer(host.current!, { debug: model.debug })
        : createSvgRenderer(host.current!, { debug: model.debug });
    const renderEl = renderer.element;
    const surface = stage.current!;
    renderEl.setAttribute("role", "button");
    renderEl.setAttribute("tabindex", "0");
    renderEl.setAttribute("aria-label", "互动宠物，点击或按 Enter 打招呼");
    let raf = 0,
      last = 0,
      lastEngine = model.engine,
      lastDynamics: MountDynamicsMap = {},
      pointer: {
        id: number;
        x: number;
        y: number;
        lastX: number;
        lastY: number;
        lastAt: number;
        vx: number;
        vy: number;
        moved: boolean;
      } | null = null;
    const springs = new SecondaryMotionSolver();
    const petting = new PettingDetector();
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const abort = new AbortController();
    const signal = abort.signal;
    const draw = (dt = 0) => {
      if (lastEngine !== model.engine) {
        lastEngine = model.engine;
        springs.reset();
        lastDynamics = {};
      }
      renderer.setDebug?.(model.debug);
      const base = model.baseFrame();
      const reduced = media.matches;
      if (dt > 0 || reduced) {
        lastDynamics = springs.step(base, dt, reduced);
      }
      renderer.render(model.composeFrame(base, lastDynamics));
    };
    const tick = (now: number) => {
      const dt =
        model.playing && !document.hidden && last
          ? Math.min(0.05, (now - last) / 1000)
          : 0;
      if (dt > 0) {
        model.time += dt;
        model.stepPropInteraction(dt);
      }
      last = now;
      draw(dt);
      const code = document.getElementById("timecode");
      if (code)
        code.textContent = `${model.progress.toFixed(2)} / ${model.duration.toFixed(2)} s`;
      raf = requestAnimationFrame(tick);
    };
    surface.addEventListener(
      "pointermove",
      (e) => {
        const r = surface.getBoundingClientRect();
        model.engine.handle(
          {
            type: "look",
            value: {
              x: Math.max(
                -1,
                Math.min(1, (2 * (e.clientX - r.left)) / r.width - 1),
              ),
              y: Math.max(
                -1,
                Math.min(1, (2 * (e.clientY - r.top)) / r.height - 1),
              ),
            },
          },
          model.time,
        );
        if (pointer) {
          if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 5)
            pointer.moved = true;
          if (pointer.moved) {
            const nowSec = performance.now() / 1000;
            const dtSec = Math.max(0.008, nowSec - pointer.lastAt);
            const scaleRef = Math.max(120, Math.min(r.width, r.height));
            pointer.vx = Math.max(
              -3.5,
              Math.min(3.5, ((e.clientX - pointer.lastX) / scaleRef / dtSec) * 0.45),
            );
            pointer.vy = Math.max(
              -3.5,
              Math.min(3.5, ((e.clientY - pointer.lastY) / scaleRef / dtSec) * 0.45),
            );
            pointer.lastX = e.clientX;
            pointer.lastY = e.clientY;
            pointer.lastAt = nowSec;
            model.engine.handle(
              {
                type: "drag",
                value: {
                  x: (e.clientX - pointer.x) / r.width,
                  y: (e.clientY - pointer.y) / r.height,
                },
              },
              model.time,
            );
            model.engine.feedMotion({ vx: pointer.vx, vy: pointer.vy }, model.time);
            if (!media.matches) {
              springs.impulse(
                -pointer.vx * 0.35,
                -pointer.vy * 0.35,
                -pointer.vx * 0.25,
              );
            }
          }
        }
        const hit = renderer.hitTest(e.clientX, e.clientY);
        const stroke = petting.feed(
          e.clientX,
          e.clientY,
          performance.now() / 1000,
          hit?.point,
        );
        if (stroke) {
          model.engine.handle(
            { type: "pet", intensity: stroke.intensity, point: stroke.point },
            model.time,
          );
          if (!media.matches) {
            springs.impulse(
              stroke.point.x * 0.45,
              0.55 * stroke.intensity,
              stroke.point.x * 0.3,
            );
          }
        }
      },
      { signal },
    );
    surface.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button !== 0 || pointer) return;
        e.preventDefault();
        (renderEl as HTMLElement | SVGElement).focus({ preventScroll: true });
        pointer = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          lastAt: performance.now() / 1000,
          vx: 0,
          vy: 0,
          moved: false,
        };
        try {
          surface.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer ids
        }
      },
      { signal },
    );
    const release = (e: PointerEvent) => {
      if (!pointer || e.pointerId !== pointer.id) return;
      if (e.type === "pointerup" && !pointer.moved) {
        const attHit = renderer.hitTestAttachment(e.clientX, e.clientY);
        const hit = renderer.hitTest(e.clientX, e.clientY);
        if (attHit?.mount === "character.prop") {
          const firstAction = model.activePropSpec?.actions[0];
          if (firstAction) model.triggerPropAction(firstAction.id);
          if (!media.matches) {
            springs.impulse(
              attHit.point.x * -1.2,
              1.9,
              attHit.point.x * 0.8,
              attHit.mount,
            );
          }
        }
        if (!attHit || hit.region !== "outside") {
          model.engine.handle(
            {
              type: "tap",
              hit,
              at: performance.now() / 1000,
              choice: Math.random(),
            },
            model.time,
          );
          if (!media.matches) {
            springs.impulse((hit?.point.x ?? 0) * -1.4, 2.4, (hit?.point.x ?? 0) * 0.9);
          }
        }
      }
      if (pointer.moved && Math.hypot(pointer.vx, pointer.vy) > 0.55) {
        model.engine.impulse(
          {
            x: pointer.vx * 0.42,
            y: pointer.vy * 0.42,
            spin: pointer.vx * 0.32,
            squash: 0.45,
          },
          model.time,
        );
      }
      model.engine.handle({ type: "drag", value: { x: 0, y: 0 } }, model.time);
      pointer = null;
      const r = surface.getBoundingClientRect();
      if (
        e.pointerType !== "mouse" ||
        e.type !== "pointerup" ||
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        model.engine.handle({ type: "hover", value: false }, model.time);
    };
    surface.addEventListener("pointerup", release, { signal });
    surface.addEventListener("pointercancel", release, { signal });
    surface.addEventListener("lostpointercapture", release, { signal });
    surface.addEventListener(
      "pointerleave",
      () => {
        petting.reset();
        if (!pointer)
          model.engine.handle({ type: "hover", value: false }, model.time);
      },
      { signal },
    );
    window.addEventListener(
      "blur",
      () => {
        pointer = null;
        model.engine.handle(
          { type: "drag", value: { x: 0, y: 0 } },
          model.time,
        );
        model.engine.handle({ type: "hover", value: false }, model.time);
      },
      { signal },
    );
    renderEl.addEventListener(
      "keydown",
      (e: Event) => {
        const ke = e as KeyboardEvent;
        if (ke.key === "Enter" || ke.key === " ") {
          ke.preventDefault();
          model.engine.handle(
            {
              type: "tap",
              at: performance.now() / 1000,
              choice: Math.random(),
            },
            model.time,
          );
        }
      },
      { signal },
    );
    raf = requestAnimationFrame(tick);
    return () => {
      abort.abort();
      cancelAnimationFrame(raf);
      renderer.destroy();
    };
  }, [m.renderMode]);
  return (
    <div
      ref={stage}
      className="canvas"
      id="stage"
      style={{ backgroundColor: m.skin.colors.paper ?? "#f7f7f7" }}
    >
      <div id="avatar" ref={host} style={{ transform: `scale(${m.zoom})` }} />
      {m.debug && (
        <div className="canvas-hint">
          X / Y / Z：局部方向 · 虚线：表面采样或角色单位范围
        </div>
      )}
    </div>
  );
}
