import type { Frame } from "@mofli/core";
import { createSvgRenderer } from "@mofli/core/browser";
import { encodeAnimatedGif, type GifFrameInput } from "./gif-encoder.js";

export interface Box2D {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function download(
  value: string,
  name: string,
  type = "application/json",
) {
  downloadBlob(new Blob([value], { type }), name);
}

function paddedSquareBox(base: Box2D, content: DOMRect, pad = 16): Box2D {
  const validContent =
    Number.isFinite(content.x) &&
    Number.isFinite(content.y) &&
    content.width > 0 &&
    content.height > 0;
  const minX = validContent ? Math.min(base.x, content.x - pad) : base.x;
  const minY = validContent ? Math.min(base.y, content.y - pad) : base.y;
  const maxX = validContent
    ? Math.max(base.x + base.width, content.x + content.width + pad)
    : base.x + base.width;
  const maxY = validContent
    ? Math.max(base.y + base.height, content.y + content.height + pad)
    : base.y + base.height;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const side = Math.max(maxX - minX, maxY - minY, 64);
  return { x: cx - side / 2, y: cy - side / 2, width: side, height: side };
}

function loadSvgImage(svgXml: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgXml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("无法渲染导出图像"));
    };
    img.src = url;
  });
}

function serializeSvg(
  svg: SVGSVGElement,
  box: Box2D,
  pixelSize?: number,
): string {
  svg.setAttribute(
    "viewBox",
    `${box.x.toFixed(2)} ${box.y.toFixed(2)} ${box.width.toFixed(2)} ${box.height.toFixed(2)}`,
  );
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  if (pixelSize) {
    svg.setAttribute("width", String(pixelSize));
    svg.setAttribute("height", String(pixelSize));
  }
  return new XMLSerializer().serializeToString(svg);
}

export function exportFrameSvg(frame: Frame, filename: string) {
  const host = document.createElement("div");
  host.style.cssText =
    "position:fixed;left:-9999px;top:-9999px;width:320px;height:320px;visibility:hidden;pointer-events:none";
  document.body.append(host);
  const renderer = createSvgRenderer(host, { surfaceMode: "image" });
  try {
    renderer.render(frame);
    const base = frame.viewBox ?? frame.bounds;
    const content = renderer.svg.getBBox();
    const pad = 12;
    const minX = Math.min(base.x, content.x - pad);
    const minY = Math.min(base.y, content.y - pad);
    const maxX = Math.max(base.x + base.width, content.x + content.width + pad);
    const maxY = Math.max(base.y + base.height, content.y + content.height + pad);
    const xml = serializeSvg(renderer.svg, {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    });
    download(
      xml,
      filename.endsWith(".svg") ? filename : filename + ".svg",
      "image/svg+xml",
    );
  } finally {
    renderer.destroy();
    host.remove();
  }
}

/** Render a single Frame onto an offscreen transparent PNG canvas and download it. */
export async function exportFramePng(
  frame: Frame,
  filename: string,
  size = 1024,
): Promise<void> {
  const host = document.createElement("div");
  host.style.cssText =
    "position:fixed;left:-9999px;top:-9999px;width:512px;height:512px;visibility:hidden;pointer-events:none";
  document.body.append(host);
  const renderer = createSvgRenderer(host, { surfaceMode: "image" });
  try {
    renderer.render(frame);
    const base = frame.viewBox ?? frame.bounds;
    const box = paddedSquareBox(base, renderer.svg.getBBox(), 16);
    const xml = serializeSvg(renderer.svg, box, size);
    const img = await loadSvgImage(xml);

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("浏览器不支持 Canvas 2D 导出");
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("PNG 编码失败"))),
        "image/png",
      );
    });
    downloadBlob(
      blob,
      filename.endsWith(".png") ? filename : filename + ".png",
    );
  } finally {
    renderer.destroy();
    host.remove();
  }
}

/** Sample a full animation cycle and export a transparent looping GIF89a. */
export async function exportAnimatedGifFile(
  sampleFrameAt: (time: number) => Frame,
  duration: number,
  filename: string,
  options: { size?: number; fps?: number } = {},
): Promise<void> {
  const size = options.size ?? 384;
  const fps = options.fps ?? 14;
  const safeDuration = Math.max(1.0, Math.min(4.8, duration));
  const frameCount = Math.max(14, Math.min(46, Math.round(safeDuration * fps)));
  const delayMs = Math.round((safeDuration * 1000) / frameCount);

  const host = document.createElement("div");
  host.style.cssText =
    "position:fixed;left:-9999px;top:-9999px;width:384px;height:384px;visibility:hidden;pointer-events:none";
  document.body.append(host);
  const renderer = createSvgRenderer(host, { surfaceMode: "image" });

  try {
    // Sample all frames deterministically and measure a shared stable viewBox
    const sampled: Frame[] = [];
    for (let i = 0; i < frameCount; i++) {
      sampled.push(sampleFrameAt((i / frameCount) * safeDuration));
    }

    // Measure stable square bounding box across key frames so the pet never jumps
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    const sampleStep = Math.max(1, Math.floor(frameCount / 6));
    for (let i = 0; i < frameCount; i += sampleStep) {
      const f = sampled[i]!;
      renderer.render(f);
      const box = paddedSquareBox(
        f.viewBox ?? f.bounds,
        renderer.svg.getBBox(),
        18,
      );
      if (box.x < minX) minX = box.x;
      if (box.y < minY) minY = box.y;
      if (box.x + box.width > maxX) maxX = box.x + box.width;
      if (box.y + box.height > maxY) maxY = box.y + box.height;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const side = Math.max(maxX - minX, maxY - minY, 320);
    const sharedBox: Box2D = {
      x: cx - side / 2,
      y: cy - side / 2,
      width: side,
      height: side,
    };

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("浏览器不支持 Canvas 2D 导出");

    const gifFrames: GifFrameInput[] = [];
    for (let i = 0; i < sampled.length; i++) {
      renderer.render(sampled[i]!);
      const xml = serializeSvg(renderer.svg, sharedBox, size);
      const img = await loadSvgImage(xml);
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;
      gifFrames.push({
        rgba: new Uint8ClampedArray(data),
        delayMs,
      });
      if (i % 4 === 3) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    const bytes = encodeAnimatedGif(size, size, gifFrames);
    downloadBlob(
      new Blob([bytes], { type: "image/gif" }),
      filename.endsWith(".gif") ? filename : filename + ".gif",
    );
  } finally {
    renderer.destroy();
    host.remove();
  }
}
