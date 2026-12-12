import { useEffect, useMemo, useRef, useState } from "react";
import type { SurfaceGradient } from "@mofli/core";
import { Plus, X } from "lucide-react";
import {
  buildColorWheelGradient,
  hexToOklch,
  interpolateOklchHex,
  oklchToHex,
  redistributeStopOffsets,
} from "./color-wheel.js";

const WHEEL_SIZE = 168;
const WHEEL_RADIUS = WHEEL_SIZE / 2;
const WHEEL_PADDING = 5;
const EFFECTIVE_RADIUS = WHEEL_RADIUS - WHEEL_PADDING;
const MAX_WHEEL_CHROMA = 0.19;

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

function oklchToSrgbBytes(
  L: number,
  C: number,
  cosH: number,
  sinH: number,
): [number, number, number] {
  const toLin = (cTry: number) => {
    const a = cTry * cosH;
    const b = cTry * sinH;
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.291485548 * b;
    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ] as const;
  };
  const inGamut = (rgb: readonly [number, number, number]) =>
    rgb[0] >= -0.001 &&
    rgb[0] <= 1.001 &&
    rgb[1] >= -0.001 &&
    rgb[1] <= 1.001 &&
    rgb[2] >= -0.001 &&
    rgb[2] <= 1.001;

  let rgb = toLin(C);
  if (!inGamut(rgb) && C > 0) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) * 0.5;
      if (inGamut(toLin(mid))) lo = mid;
      else hi = mid;
    }
    rgb = toLin(lo);
  }
  const toByte = (v: number) => {
    const c = clamp(v, 0, 1);
    const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.round(clamp(s, 0, 1) * 255);
  };
  return [toByte(rgb[0]), toByte(rgb[1]), toByte(rgb[2])];
}

function stopToWheelPoint(hex: string): { x: number; y: number; L: number; C: number; H: number } {
  const { L, C, H } = hexToOklch(hex);
  const rad = (H * Math.PI) / 180;
  const r = clamp(C / MAX_WHEEL_CHROMA, 0, 0.96) * EFFECTIVE_RADIUS;
  return {
    x: WHEEL_RADIUS + Math.cos(rad) * r,
    y: WHEEL_RADIUS + Math.sin(rad) * r,
    L,
    C,
    H,
  };
}

export function GradientWheelEditor({
  gradient,
  onChange,
}: {
  gradient: SurfaceGradient;
  onChange: (next: SurfaceGradient) => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [pickMode, setPickMode] = useState<"sequence" | "harmony">("sequence");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    stopIndex: number;
    startX: number;
    startY: number;
    moved: boolean;
    startedOnHandle: boolean;
    baseLightness: number;
  } | null>(null);

  const safeActive = Math.min(activeIndex, Math.max(0, gradient.stops.length - 1));
  const stopPoints = useMemo(
    () => gradient.stops.map((st) => stopToWheelPoint(st.color)),
    [gradient.stops],
  );
  const activePoint = stopPoints[safeActive] ?? {
    x: WHEEL_RADIUS,
    y: WHEEL_RADIUS,
    L: 0.72,
    C: 0.12,
    H: 210,
  };
  const wheelL = clamp(activePoint.L, 0.28, 0.88);
  const quantizedWheelL = Math.round(wheelL * 40) / 40;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(WHEEL_SIZE, WHEEL_SIZE);
    const data = img.data;
    for (let y = 0; y < WHEEL_SIZE; y++) {
      const dy = y + 0.5 - WHEEL_RADIUS;
      for (let x = 0; x < WHEEL_SIZE; x++) {
        const dx = x + 0.5 - WHEEL_RADIUS;
        const dist = Math.hypot(dx, dy);
        if (dist > EFFECTIVE_RADIUS + 1.2) continue;
        const alpha = clamp((EFFECTIVE_RADIUS + 0.5 - dist) * 1.4, 0, 1);
        if (alpha <= 0) continue;
        const normR = clamp(dist / EFFECTIVE_RADIUS, 0, 1);
        const C = normR * MAX_WHEEL_CHROMA;
        const cosH = dist > 1e-4 ? dx / dist : 1;
        const sinH = dist > 1e-4 ? dy / dist : 0;
        const [r, g, b] = oklchToSrgbBytes(quantizedWheelL, C, cosH, sinH);
        const off = (y * WHEEL_SIZE + x) * 4;
        data[off] = r;
        data[off + 1] = g;
        data[off + 2] = b;
        data[off + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [quantizedWheelL]);

  const applyWheelPosition = (
    clientX: number,
    clientY: number,
    targetIndex: number,
    baseL: number,
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const localX = ((clientX - rect.left) / Math.max(1, rect.width)) * WHEEL_SIZE;
    const localY = ((clientY - rect.top) / Math.max(1, rect.height)) * WHEEL_SIZE;
    const dx = localX - WHEEL_RADIUS;
    const dy = localY - WHEEL_RADIUS;
    const dist = Math.hypot(dx, dy);
    const normR = clamp(dist / EFFECTIVE_RADIUS, 0, 1);
    const H = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    const C = normR * MAX_WHEEL_CHROMA;
    const pickedHex = oklchToHex(baseL, C, H);

    if (pickMode === "harmony" && targetIndex === 0) {
      const next = buildColorWheelGradient(
        pickedHex,
        gradient.stops.length,
        gradient.kind,
        gradient.angle ?? 72,
      );
      onChange({
        ...gradient,
        stops: next.stops,
      });
      return;
    }

    const stops = gradient.stops.map((st, idx) =>
      idx === targetIndex ? { ...st, color: pickedHex } : st,
    );
    onChange({ ...gradient, stops });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const localX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * WHEEL_SIZE;
    const localY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * WHEEL_SIZE;

    // Ignore clicks far outside the circular disc
    if (Math.hypot(localX - WHEEL_RADIUS, localY - WHEEL_RADIUS) > WHEEL_RADIUS + 4) {
      return;
    }

    // Hit-test existing stop handles first so users can drag any handle directly
    let hitIndex = -1;
    let bestDist = 15;
    for (let i = 0; i < stopPoints.length; i++) {
      const d = Math.hypot(localX - stopPoints[i]!.x, localY - stopPoints[i]!.y);
      if (d < bestDist) {
        bestDist = d;
        hitIndex = i;
      }
    }

    const startedOnHandle = hitIndex >= 0;
    const targetIndex = startedOnHandle
      ? hitIndex
      : pickMode === "harmony"
        ? 0
        : safeActive;
    const baseL = clamp(
      stopPoints[targetIndex]?.L ?? wheelL,
      0.28,
      0.88,
    );

    setActiveIndex(targetIndex);
    dragRef.current = {
      pointerId: e.pointerId,
      stopIndex: targetIndex,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      startedOnHandle,
      baseLightness: baseL,
    };
    canvas.setPointerCapture(e.pointerId);
    applyWheelPosition(e.clientX, e.clientY, targetIndex, baseL);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 5) {
      drag.moved = true;
    }
    applyWheelPosition(e.clientX, e.clientY, drag.stopIndex, drag.baseLightness);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture already ended
    }
    // Sequential wheel picking: tapping on the color wheel picks current stop and advances to the next stop!
    if (
      pickMode === "sequence" &&
      !drag.startedOnHandle &&
      !drag.moved &&
      gradient.stops.length > 1
    ) {
      setActiveIndex((drag.stopIndex + 1) % gradient.stops.length);
    }
  };

  const lightnessTrackCss = useMemo(() => {
    const low = oklchToHex(0.24, activePoint.C, activePoint.H);
    const mid = oklchToHex(0.58, activePoint.C, activePoint.H);
    const high = oklchToHex(0.9, activePoint.C, activePoint.H);
    return `linear-gradient(90deg, ${low}, ${mid}, ${high})`;
  }, [activePoint.C, activePoint.H]);

  const angleValue = Math.round((((gradient.angle ?? 72) % 360) + 360) % 360);
  const pathPoints = stopPoints
    .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");

  return (
    <div className="gradient-editor-card">
      <div
        className="gradient-preview-bar"
        style={{
          backgroundImage: `linear-gradient(90deg, ${gradient.stops
            .map((s) => `${s.color} ${Math.round(s.offset * 100)}%`)
            .join(", ")})`,
        }}
      />
      <div className="gradient-editor-row">
        <div
          className="segmented gradient-kind-seg"
          role="group"
          aria-label="渐变类型"
        >
          {(
            [
              ["linear", "线性"],
              ["radial", "径向"],
            ] as const
          ).map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              aria-pressed={gradient.kind === kind}
              onClick={() =>
                onChange({
                  ...gradient,
                  kind,
                  ...(kind === "linear"
                    ? { angle: gradient.angle ?? 72 }
                    : {
                        center: gradient.center ?? { x: -0.1, y: -0.14 },
                        radius: gradient.radius ?? 1.15,
                      }),
                })
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div
          className="segmented gradient-kind-seg"
          role="group"
          aria-label="色环取色模式"
        >
          {(
            [
              ["sequence", "接连取色"],
              ["harmony", "色环联动"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={pickMode === mode}
              onClick={() => {
                setPickMode(mode);
                if (mode === "harmony" && gradient.stops.length > 0) {
                  setActiveIndex(0);
                  const next = buildColorWheelGradient(
                    gradient.stops[0]!.color,
                    gradient.stops.length,
                    gradient.kind,
                    gradient.angle ?? 72,
                  );
                  onChange({ ...gradient, stops: next.stops });
                }
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div
        className="gradient-stops-bar"
        role="group"
        aria-label="自定义渐变色标"
      >
        {gradient.stops.map((st, idx, arr) => {
          const selected = idx === safeActive;
          return (
            <span className="gradient-stop-chip" key={idx}>
              <button
                type="button"
                className="gradient-stop-pill"
                data-stop-index={idx}
                aria-pressed={selected}
                aria-label={`渐变色标 ${idx + 1} ${st.color.toUpperCase()}`}
                title={`选中色标 ${idx + 1}（${st.color.toUpperCase()}）后点击色环取色`}
                style={{ backgroundColor: st.color }}
                onClick={() => setActiveIndex(idx)}
              >
                <span className="gradient-stop-num">{idx + 1}</span>
              </button>
              {arr.length > 2 && (
                <button
                  type="button"
                  className="gradient-stop-remove"
                  aria-label={`删除色标 ${idx + 1}`}
                  title="删除此色标"
                  onClick={() => {
                    if (gradient.stops.length <= 2) return;
                    const remaining = gradient.stops
                      .filter((_, i) => i !== idx)
                      .map((s) => s.color);
                    setActiveIndex(Math.min(safeActive, remaining.length - 1));
                    onChange({
                      ...gradient,
                      stops: redistributeStopOffsets(remaining),
                    });
                  }}
                >
                  <X size={10} />
                </button>
              )}
            </span>
          );
        })}
        {gradient.stops.length < 4 && (
          <button
            type="button"
            className="gradient-stop-add"
            aria-label="添加渐变色标"
            title="添加色标（最多 4 个）"
            onClick={() => {
              if (gradient.stops.length >= 4) return;
              const colors = gradient.stops.map((s) => s.color);
              const lastA = colors[colors.length - 2] ?? colors[0]!;
              const lastB = colors[colors.length - 1]!;
              const mid = interpolateOklchHex(lastA, lastB, 0.5);
              colors.splice(colors.length - 1, 0, mid);
              setActiveIndex(colors.length - 2);
              onChange({
                ...gradient,
                stops: redistributeStopOffsets(colors),
              });
            }}
          >
            <Plus size={12} />
          </button>
        )}
      </div>

      <div className="gradient-wheel-stage">
        <div className="gradient-wheel-wrap">
          <canvas
            ref={canvasRef}
            width={WHEEL_SIZE}
            height={WHEEL_SIZE}
            className="gradient-wheel-canvas"
            aria-label="渐变色环取色器"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
          <svg
            className="gradient-wheel-overlay"
            viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}
            aria-hidden="true"
          >
            <polyline
              points={pathPoints}
              fill="none"
              stroke="rgba(255,255,255,0.9)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={pathPoints}
              fill="none"
              stroke="rgba(24,26,31,0.45)"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {stopPoints.map((pt, idx) => {
              const isAct = idx === safeActive;
              const r = isAct ? 10 : 8;
              const darkText = pt.L > 0.72;
              return (
                <g key={idx}>
                  {isAct && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={r + 3}
                      fill="none"
                      stroke="rgba(24,26,31,0.75)"
                      strokeWidth="1.6"
                    />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={r}
                    fill={gradient.stops[idx]!.color}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <text
                    x={pt.x}
                    y={pt.y + 0.5}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={isAct ? "10" : "9"}
                    fontWeight="700"
                    fill={darkText ? "#181a1f" : "#ffffff"}
                  >
                    {idx + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="gradient-wheel-hint">
          {pickMode === "sequence"
            ? `点击色环依次取色 · 当前第 ${safeActive + 1} 色（可拖动色点）`
            : "点击或拖动色环，自动沿色环联动配色"}
        </div>
      </div>

      <label className="gradient-range-row">
        <span>明度</span>
        <input
          type="range"
          min={0.26}
          max={0.88}
          step={0.01}
          aria-label={`色标 ${safeActive + 1} 明度`}
          className="gradient-lightness-range"
          style={{ backgroundImage: lightnessTrackCss }}
          value={Number(wheelL.toFixed(2))}
          onChange={(e) => {
            const nextL = Number(e.target.value);
            const nextHex = oklchToHex(nextL, activePoint.C, activePoint.H);
            const stops = gradient.stops.map((st, idx) =>
              idx === safeActive ? { ...st, color: nextHex } : st,
            );
            onChange({ ...gradient, stops });
          }}
        />
        <output>{Math.round(wheelL * 100)}%</output>
      </label>

      {gradient.kind === "linear" ? (
        <label className="gradient-range-row">
          <span>角度</span>
          <input
            type="range"
            min={0}
            max={360}
            step={5}
            aria-label="渐变角度"
            value={angleValue}
            onChange={(e) =>
              onChange({ ...gradient, angle: Number(e.target.value) })
            }
          />
          <output>{angleValue}°</output>
        </label>
      ) : (
        <label className="gradient-range-row">
          <span>扩散</span>
          <input
            type="range"
            min={0.45}
            max={1.8}
            step={0.05}
            aria-label="渐变扩散范围"
            value={gradient.radius ?? 1.15}
            onChange={(e) =>
              onChange({ ...gradient, radius: Number(e.target.value) })
            }
          />
          <output>{(gradient.radius ?? 1.15).toFixed(2)}</output>
        </label>
      )}
    </div>
  );
}
