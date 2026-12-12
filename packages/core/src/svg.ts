import { renderMountDebug } from "./mount-debug.js";
import {
  isShadableAccessoryShape,
  renderAccessoriesToCanvas,
  renderAccessoriesToDataUrl,
  renderSurfaceToCanvas,
  renderSurfaceToDataUrl,
  selectSeamlessBodyParts,
  type Box2D,
} from "./surface-gl.js";
import type { Frame, Shape, SvgResource } from "./index.js";
const NS = "http://www.w3.org/2000/svg";
const HTML_NS = "http://www.w3.org/1999/xhtml";
const NUM_RE = /-?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][+-]?\d+)?/g;

function measureShapesBox(shapes: readonly Shape[], fallback: Box2D): Box2D {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  let maxStroke = 0;

  const pushPt = (x: number, y: number, m?: readonly number[]) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const tx = m ? m[0]! * x + m[2]! * y + m[4]! : x;
    const ty = m ? m[1]! * x + m[3]! * y + m[5]! : y;
    if (tx < minX) minX = tx;
    if (tx > maxX) maxX = tx;
    if (ty < minY) minY = ty;
    if (ty > maxY) maxY = ty;
  };

  for (const s of shapes) {
    const m = s.transform;
    const sw = Number(s.attrs["stroke-width"] ?? 0);
    if (Number.isFinite(sw) && sw > maxStroke) maxStroke = sw;

    if (s.kind === "ellipse") {
      const cx = Number(s.attrs.cx ?? 0),
        cy = Number(s.attrs.cy ?? 0),
        rx = Math.abs(Number(s.attrs.rx ?? 0)),
        ry = Math.abs(Number(s.attrs.ry ?? 0));
      pushPt(cx - rx, cy - ry, m);
      pushPt(cx + rx, cy + ry, m);
      pushPt(cx - rx, cy + ry, m);
      pushPt(cx + rx, cy - ry, m);
    } else if (s.kind === "rect") {
      const x = Number(s.attrs.x ?? 0),
        y = Number(s.attrs.y ?? 0),
        w = Number(s.attrs.width ?? 0),
        h = Number(s.attrs.height ?? 0);
      pushPt(x, y, m);
      pushPt(x + w, y + h, m);
    } else if (s.kind === "line") {
      pushPt(Number(s.attrs.x1 ?? 0), Number(s.attrs.y1 ?? 0), m);
      pushPt(Number(s.attrs.x2 ?? 0), Number(s.attrs.y2 ?? 0), m);
    } else if (s.kind === "path") {
      const cmds = String(s.attrs.d ?? "").match(/[A-Za-z][^A-Za-z]*/g) ?? [];
      let cx = 0,
        cy = 0;
      for (const raw of cmds) {
        const cmd = raw[0]!;
        const upper = cmd.toUpperCase();
        const rel = cmd !== upper;
        const nums = raw.slice(1).match(NUM_RE)?.map(Number) ?? [];
        if (upper === "M" || upper === "L" || upper === "T") {
          for (let i = 0; i + 1 < nums.length; i += 2) {
            cx = rel ? cx + nums[i]! : nums[i]!;
            cy = rel ? cy + nums[i + 1]! : nums[i + 1]!;
            pushPt(cx, cy, m);
          }
        } else if (upper === "H") {
          for (const v of nums) {
            cx = rel ? cx + v : v;
            pushPt(cx, cy, m);
          }
        } else if (upper === "V") {
          for (const v of nums) {
            cy = rel ? cy + v : v;
            pushPt(cx, cy, m);
          }
        } else if (upper === "C") {
          for (let i = 0; i + 5 < nums.length; i += 6) {
            pushPt(rel ? cx + nums[i]! : nums[i]!, rel ? cy + nums[i + 1]! : nums[i + 1]!, m);
            pushPt(rel ? cx + nums[i + 2]! : nums[i + 2]!, rel ? cy + nums[i + 3]! : nums[i + 3]!, m);
            cx = rel ? cx + nums[i + 4]! : nums[i + 4]!;
            cy = rel ? cy + nums[i + 5]! : nums[i + 5]!;
            pushPt(cx, cy, m);
          }
        } else if (upper === "Q" || upper === "S") {
          for (let i = 0; i + 3 < nums.length; i += 4) {
            pushPt(rel ? cx + nums[i]! : nums[i]!, rel ? cy + nums[i + 1]! : nums[i + 1]!, m);
            cx = rel ? cx + nums[i + 2]! : nums[i + 2]!;
            cy = rel ? cy + nums[i + 3]! : nums[i + 3]!;
            pushPt(cx, cy, m);
          }
        } else if (upper === "A") {
          for (let i = 0; i + 6 < nums.length; i += 7) {
            const rx = Math.abs(nums[i]!),
              ry = Math.abs(nums[i + 1]!);
            const nx = rel ? cx + nums[i + 5]! : nums[i + 5]!;
            const ny = rel ? cy + nums[i + 6]! : nums[i + 6]!;
            pushPt(cx - rx, cy - ry, m);
            pushPt(cx + rx, cy + ry, m);
            pushPt(nx - rx, ny - ry, m);
            pushPt(nx + rx, ny + ry, m);
            cx = nx;
            cy = ny;
          }
        }
      }
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return fallback;
  const pad = Math.max(24, maxStroke * 1.5 + 20);
  // Return raw padded bounds; callers square via unionBox(viewBox, ...) so off-center limbs don't inflate height
  return {
    x: minX - pad,
    y: minY - pad,
    width: Math.max(32, maxX - minX + pad * 2),
    height: Math.max(32, maxY - minY + pad * 2),
  };
}

function unionBox(a: Box2D, b: Box2D): Box2D {
  const minX = Math.min(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxX = Math.max(a.x + a.width, b.x + b.width);
  const maxY = Math.max(a.y + a.height, b.y + b.height);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const side = Math.max(maxX - minX, maxY - minY);
  return { x: cx - side / 2, y: cy - side / 2, width: side, height: side };
}

interface GpuSlot {
  fo: SVGForeignObjectElement | null;
  canvas: HTMLCanvasElement | null;
  img: SVGImageElement | null;
  mirror: HTMLCanvasElement | null;
  mirrorCtx: CanvasRenderingContext2D | null;
  box: Box2D | null;
  kind?: string;
}

function sameBox(a: Box2D | null, b: Box2D): boolean {
  return (
    a !== null &&
    Math.abs(a.x - b.x) < 1e-3 &&
    Math.abs(a.y - b.y) < 1e-3 &&
    Math.abs(a.width - b.width) < 1e-3 &&
    Math.abs(a.height - b.height) < 1e-3
  );
}

const DEFAULT_WEBKIT = () =>
  typeof navigator !== "undefined" &&
  /AppleWebKit/i.test(navigator.userAgent) &&
  !/Chrome|Chromium|Edg/i.test(navigator.userAgent);
const allowed = new Set([
  "d",
  "fill",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-dashoffset",
  "opacity",
  "cx",
  "cy",
  "rx",
  "ry",
  "x",
  "y",
  "width",
  "height",
  "x1",
  "y1",
  "x2",
  "y2",
]);
/** Low-level typed SVG renderer. Resource names are isolated per instance. */
export function createSvgRenderer(
  container: HTMLElement,
  options: {
    debug?: boolean;
    surfaceMode?: "canvas" | "image" | "none";
    /**
     * Safari / macOS WKWebView mis-scales <canvas> inside SVG <foreignObject> with negative viewBox.
     * "auto" (default) enables synchronous sibling <canvas> mirrors on WebKit engines only.
     */
    webkitMirror?: "auto" | boolean;
  } = {},
) {
  let dead = false,
    debug = options.debug ?? false;
  const surfaceMode = options.surfaceMode ?? "canvas";
  const useWebKitMirror =
    surfaceMode === "canvas" &&
    (options.webkitMirror === true ||
      (options.webkitMirror !== false && DEFAULT_WEBKIT()));
  const prefix = "mofli-" + crypto.randomUUID();
  const localId = (name: string) =>
    prefix +
    "-" +
    Array.from(name)
      .map((c) => c.codePointAt(0)!.toString(16))
      .join("-");
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 320 320");
  svg.setAttribute("role", "img");
  svg.style.overflow = "visible";
  if (useWebKitMirror) {
    if (
      typeof getComputedStyle === "function" &&
      getComputedStyle(container).position === "static"
    ) {
      container.style.position = "relative";
    }
    container.style.isolation = "isolate";
    svg.style.position = "relative";
    svg.style.zIndex = "3";
  }
  const defs = document.createElementNS(NS, "defs"),
    body = document.createElementNS(NS, "g"),
    debugLayer = document.createElementNS(NS, "g");
  svg.append(defs, body, debugLayer);
  container.append(svg);
  let underSvg: SVGSVGElement | null = null;
  let underBody: SVGGElement | null = null;
  let propSvg: SVGSVGElement | null = null;
  let propBody: SVGGElement | null = null;
  let overSvg: SVGSVGElement | null = null;
  let overBody: SVGGElement | null = null;
  const nodes = new Map<string, SVGElement>();
  const attrCache = new WeakMap<Element, Map<string, string>>();
  let lastViewBoxAttr = "0 0 320 320";
  let currentFrame: Frame | undefined;
  const makeSlot = (): GpuSlot => ({
    fo: null,
    canvas: null,
    img: null,
    mirror: null,
    mirrorCtx: null,
    box: null,
  });
  const bodySlot = makeSlot();
  const behindSlot = makeSlot();
  const midSlot = makeSlot();
  const overlaySlot = makeSlot();
  let cachedCssSide = 0;
  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && (rect.width > 0 || rect.height > 0)) {
        cachedCssSide = Math.max(rect.width, rect.height);
      }
    });
    resizeObserver.observe(svg);
  }

  function ensureSvgLayer(kind: "under" | "prop" | "over"): {
    el: SVGSVGElement;
    group: SVGGElement;
  } {
    if (kind === "under") {
      if (!underSvg || !underBody) {
        underSvg = document.createElementNS(NS, "svg");
        underSvg.setAttribute("aria-hidden", "true");
        underSvg.setAttribute("data-mofli-surface-svg", "under");
        underSvg.style.cssText =
          "position:absolute;overflow:visible;pointer-events:none;margin:0;padding:0;border:0;max-width:none;max-height:none;box-sizing:content-box;display:none;z-index:0;";
        underBody = document.createElementNS(NS, "g");
        underSvg.append(underBody);
        container.insertBefore(underSvg, container.firstChild);
      }
      return { el: underSvg, group: underBody };
    }
    if (kind === "prop") {
      if (!propSvg || !propBody) {
        propSvg = document.createElementNS(NS, "svg");
        propSvg.setAttribute("aria-hidden", "true");
        propSvg.setAttribute("data-mofli-surface-svg", "prop");
        propSvg.style.cssText =
          "position:absolute;overflow:visible;pointer-events:none;margin:0;padding:0;border:0;max-width:none;max-height:none;box-sizing:content-box;display:none;z-index:5;";
        propBody = document.createElementNS(NS, "g");
        propSvg.append(propBody);
        if (overSvg) container.insertBefore(propSvg, overSvg);
        else container.append(propSvg);
      }
      return { el: propSvg, group: propBody };
    }
    if (!overSvg || !overBody) {
      overSvg = document.createElementNS(NS, "svg");
      overSvg.setAttribute("aria-hidden", "true");
      overSvg.setAttribute("data-mofli-surface-svg", "over");
      overSvg.style.cssText =
        "position:absolute;overflow:visible;pointer-events:none;margin:0;padding:0;border:0;max-width:none;max-height:none;box-sizing:content-box;display:none;z-index:7;";
      overBody = document.createElementNS(NS, "g");
      overSvg.append(overBody);
      container.append(overSvg);
    }
    return { el: overSvg, group: overBody };
  }

  function syncWebKitMirrors(
    viewBox: Box2D,
    active: {
      behind: boolean;
      body: boolean;
      mid: boolean;
      overlay: boolean;
      underSvg: boolean;
      propSvg: boolean;
      overSvg: boolean;
    },
  ) {
    if (!useWebKitMirror) return;
    const svgRect = svg.getBoundingClientRect();
    const hostRect = container.getBoundingClientRect();
    const hasPixels =
      svgRect.width > 0.5 &&
      svgRect.height > 0.5 &&
      hostRect.width > 0.5 &&
      hostRect.height > 0.5;
    // Convert screen-space getBoundingClientRect() measurements back into container's
    // untransformed local padding-box CSS pixels so ancestor/container CSS transform: scale(...)
    // or zoom is never applied twice to the absolutely positioned mirror canvases/SVGs.
    const hostOffsetW = container.offsetWidth;
    const hostOffsetH = container.offsetHeight;
    const hostScaleX =
      hasPixels && hostOffsetW > 0 ? hostRect.width / hostOffsetW : 1;
    const hostScaleY =
      hasPixels && hostOffsetH > 0 ? hostRect.height / hostOffsetH : 1;
    const svgW = hasPixels ? svgRect.width / hostScaleX : 0;
    const svgH = hasPixels ? svgRect.height / hostScaleY : 0;
    const svgLeft = hasPixels
      ? (svgRect.left - hostRect.left) / hostScaleX - (container.clientLeft || 0)
      : 0;
    const svgTop = hasPixels
      ? (svgRect.top - hostRect.top) / hostScaleY - (container.clientTop || 0)
      : 0;
    const scale = hasPixels
      ? Math.min(svgW / viewBox.width, svgH / viewBox.height)
      : 0;
    const ox = hasPixels ? svgLeft + (svgW - viewBox.width * scale) / 2 : 0;
    const oy = hasPixels ? svgTop + (svgH - viewBox.height * scale) / 2 : 0;

    // 8-layer exact 3D interleaving:
    // 0: underSvg (stage.desk flat props & non-shadable behind-body shapes)
    // 1: behindSlot mirror (shadable behind-body shapes)
    // 2: bodySlot mirror (GPU body + merged ears + body decals + Skin.markings)
    // 3: main svg (hit-area, eyes/pupils, and mid shapes before midSlot)
    // 4: midSlot mirror (optional GPU head.overlay accessories behind foreground props)
    // 5: propSvg (optional foreground stage.under-hands prop between midSlot and paws)
    // 6: overlaySlot mirror (GPU 3D paws, or all post-body shadable shapes when unsplit)
    // 7: overSvg (stage.over-hands props, floating keycaps, FX, cues)
    const layers: [GpuSlot, number, string, boolean][] = [
      [behindSlot, 1, "behind", active.behind],
      [bodySlot, 2, "body", active.body],
      [midSlot, 4, "mid", active.mid],
      [overlaySlot, 6, "overlay", active.overlay],
    ];
    for (const [slot, zIndex, name, isActive] of layers) {
      if (
        !isActive ||
        !slot.fo ||
        !slot.canvas ||
        !slot.box ||
        slot.canvas.width === 0 ||
        slot.canvas.height === 0
      ) {
        if (slot.mirror) slot.mirror.style.display = "none";
        continue;
      }
      // Hide <foreignObject> so WebKit never composites its misaligned canvas
      if (slot.fo.style.display !== "none") slot.fo.style.display = "none";
      if (!slot.mirror) {
        const canvas = document.createElement("canvas");
        canvas.setAttribute("data-mofli-surface-mirror", name);
        canvas.style.cssText = `position:absolute;display:none;pointer-events:none;margin:0;padding:0;border:0;max-width:none;max-height:none;box-sizing:content-box;z-index:${zIndex};`;
        if (zIndex < 3) container.insertBefore(canvas, svg);
        else if (overSvg) container.insertBefore(canvas, overSvg);
        else container.append(canvas);
        slot.mirror = canvas;
        slot.mirrorCtx = canvas.getContext("2d");
      }
      if (!slot.mirrorCtx) continue;
      const b = slot.box;
      if (hasPixels) {
        slot.mirror.style.left = `${ox + (b.x - viewBox.x) * scale}px`;
        slot.mirror.style.top = `${oy + (b.y - viewBox.y) * scale}px`;
        slot.mirror.style.width = `${b.width * scale}px`;
        slot.mirror.style.height = `${b.height * scale}px`;
      } else {
        slot.mirror.style.left = `${((b.x - viewBox.x) / viewBox.width) * 100}%`;
        slot.mirror.style.top = `${((b.y - viewBox.y) / viewBox.height) * 100}%`;
        slot.mirror.style.width = `${(b.width / viewBox.width) * 100}%`;
        slot.mirror.style.height = `${(b.height / viewBox.height) * 100}%`;
      }
      slot.mirror.style.display = "block";
      if (
        slot.mirror.width !== slot.canvas.width ||
        slot.mirror.height !== slot.canvas.height
      ) {
        slot.mirror.width = slot.canvas.width;
        slot.mirror.height = slot.canvas.height;
      }
      slot.mirrorCtx.clearRect(0, 0, slot.mirror.width, slot.mirror.height);
      slot.mirrorCtx.drawImage(slot.canvas, 0, 0);
    }

    const syncSvgLayer = (el: SVGSVGElement | null, isActive: boolean) => {
      if (!el) return;
      if (!isActive) {
        if (el.style.display !== "none") el.style.display = "none";
        return;
      }
      const vb = `${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`;
      if (el.getAttribute("viewBox") !== vb) el.setAttribute("viewBox", vb);
      const par = svg.getAttribute("preserveAspectRatio");
      if (par) {
        if (el.getAttribute("preserveAspectRatio") !== par) {
          el.setAttribute("preserveAspectRatio", par);
        }
      } else if (el.hasAttribute("preserveAspectRatio")) {
        el.removeAttribute("preserveAspectRatio");
      }
      if (hasPixels) {
        el.style.left = `${svgLeft}px`;
        el.style.top = `${svgTop}px`;
        el.style.width = `${svgW}px`;
        el.style.height = `${svgH}px`;
      } else {
        el.style.left = "0";
        el.style.top = "0";
        el.style.width = "100%";
        el.style.height = "100%";
      }
      el.style.display = "block";
    };
    syncSvgLayer(underSvg, active.underSvg);
    syncSvgLayer(propSvg, active.propSvg);
    syncSvgLayer(overSvg, active.overSvg);
  }

  function ensureCanvas(slot: GpuSlot, kind: string, attrName: string, targetBox: Box2D) {
    if (!slot.fo || !slot.canvas) {
      slot.fo = document.createElementNS(NS, "foreignObject");
      slot.fo.style.overflow = "visible";
      slot.fo.style.pointerEvents = "none";
      slot.canvas = document.createElementNS(
        HTML_NS,
        "canvas",
      ) as unknown as HTMLCanvasElement;
      slot.canvas.style.cssText =
        "width:100%;height:100%;display:block;pointer-events:none";
      slot.fo.append(slot.canvas);
    }
    if (cachedCssSide <= 0) {
      const rect = svg.getBoundingClientRect();
      const hostRect = container.getBoundingClientRect();
      const sx =
        container.offsetWidth > 0 && hostRect.width > 0
          ? hostRect.width / container.offsetWidth
          : 1;
      const sy =
        container.offsetHeight > 0 && hostRect.height > 0
          ? hostRect.height / container.offsetHeight
          : 1;
      cachedCssSide = Math.max(
        rect.width,
        rect.height,
        rect.width / sx,
        rect.height / sy,
      );
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetPx =
      cachedCssSide > 0
        ? Math.max(160, Math.min(576, Math.round(cachedCssSide * dpr)))
        : 512;
    const aspect = targetBox.width / Math.max(1e-3, targetBox.height);
    const pw = aspect >= 1 ? targetPx : Math.round(targetPx * aspect);
    const ph = aspect >= 1 ? Math.round(targetPx / aspect) : targetPx;
    if (slot.canvas.width !== pw || slot.canvas.height !== ph) {
      slot.canvas.width = pw;
      slot.canvas.height = ph;
    }
    if (slot.kind !== kind) {
      slot.fo.setAttribute(attrName, kind);
      slot.kind = kind;
    }
    if (!sameBox(slot.box, targetBox)) {
      slot.fo.setAttribute("x", String(targetBox.x));
      slot.fo.setAttribute("y", String(targetBox.y));
      slot.fo.setAttribute("width", String(targetBox.width));
      slot.fo.setAttribute("height", String(targetBox.height));
      slot.box = targetBox;
    }
    return { fo: slot.fo, canvas: slot.canvas };
  }

  function ensureImage(slot: GpuSlot, kind: string, attrName: string, targetBox: Box2D, dataUrl: string) {
    if (!slot.img) {
      slot.img = document.createElementNS(NS, "image");
      slot.img.setAttribute("pointer-events", "none");
    }
    slot.img.setAttribute(attrName, kind);
    slot.img.setAttribute("x", String(targetBox.x));
    slot.img.setAttribute("y", String(targetBox.y));
    slot.img.setAttribute("width", String(targetBox.width));
    slot.img.setAttribute("height", String(targetBox.height));
    slot.img.setAttribute("href", dataUrl);
    return slot.img;
  }
  function validateShape(
    shape: Shape,
    resources: Map<string, SvgResource>,
    inMask = false,
  ) {
    if (!["path", "ellipse", "rect", "line"].includes(shape.kind))
      throw new Error("Unsupported shape");
    if (
      shape.transform &&
      (shape.transform.length !== 6 || !shape.transform.every(Number.isFinite))
    )
      throw new Error("Invalid shape transform");
    for (const [key, value] of Object.entries(shape.attrs))
      if (
        !allowed.has(key) ||
        (typeof value === "number" && !Number.isFinite(value)) ||
        /url\s*\(/i.test(String(value))
      )
        throw new Error("Unsafe graphic attribute");
    if (inMask && (shape.mask || shape.clipPath || shape.paint))
      throw new Error("Nested resource references are not supported");
    if (shape.mask && resources.get(shape.mask)?.kind !== "mask")
      throw new Error("Unknown mask");
    if (shape.clipPath && resources.get(shape.clipPath)?.kind !== "clipPath")
      throw new Error("Unknown clipPath");
    if (
      Object.keys(shape.paint ?? {}).some((k) => k !== "fill" && k !== "stroke")
    )
      throw new Error("Invalid paint slot");
    for (const id of Object.values(shape.paint ?? {}))
      if (
        !["linearGradient", "radialGradient", "pattern"].includes(
          resources.get(id)?.kind ?? "",
        )
      )
        throw new Error("Unknown paint resource");
  }
  function paint(node: SVGElement, shape: Shape) {
    const attrs: Record<string, string | number> = { ...shape.attrs };
    if (shape.transform)
      attrs.transform = `matrix(${shape.transform.join(" ")})`;
    if (shape.mask) attrs.mask = `url(#${localId(shape.mask)})`;
    if (shape.clipPath) attrs["clip-path"] = `url(#${localId(shape.clipPath)})`;
    for (const [key, id] of Object.entries(shape.paint ?? {}))
      attrs[key] = `url(#${localId(id)})`;
    let cached = attrCache.get(node);
    if (!cached) {
      cached = new Map<string, string>();
      for (const existing of node.getAttributeNames()) {
        const v = node.getAttribute(existing);
        if (v !== null) cached.set(existing, v);
      }
      attrCache.set(node, cached);
    }
    for (const key of cached.keys()) {
      if (!(key in attrs)) {
        node.removeAttribute(key);
        cached.delete(key);
      }
    }
    for (const [key, value] of Object.entries(attrs)) {
      const str = String(value);
      if (cached.get(key) !== str) {
        node.setAttribute(key, str);
        cached.set(key, str);
      }
    }
  }
  function render(frame: Frame) {
    if (dead) throw new Error("Renderer is destroyed");
    const resources = new Map<string, SvgResource>();
    for (const resource of frame.resources ?? []) {
      if (resources.has(resource.id)) throw new Error("Duplicate resource id");
      resources.set(resource.id, resource);
    }
    const ids = new Set<string>();
    for (const shape of frame.shapes) {
      if (ids.has(shape.id)) throw new Error("Duplicate shape id");
      ids.add(shape.id);
      validateShape(shape, resources);
    }
    for (const resource of resources.values()) {
      if (resource.kind === "mask") {
        const names = new Set<string>();
        for (const shape of resource.shapes) {
          if (names.has(shape.id)) throw new Error("Duplicate mask shape id");
          names.add(shape.id);
          validateShape(shape, resources, true);
        }
      } else if (resource.kind === "clipPath") {
        const names = new Set<string>();
        for (const shape of resource.shapes) {
          if (names.has(shape.id)) throw new Error("Duplicate clipPath shape id");
          names.add(shape.id);
          validateShape(shape, resources, true);
        }
      } else if (resource.kind === "pattern") {
        if (
          !Number.isFinite(resource.width) ||
          !Number.isFinite(resource.height) ||
          resource.width <= 0 ||
          resource.height <= 0 ||
          (resource.transform !== undefined &&
            (resource.transform.length !== 6 ||
              !resource.transform.every(Number.isFinite) ||
              Math.abs(
                resource.transform[0] * resource.transform[3] -
                  resource.transform[1] * resource.transform[2],
              ) < 1e-12))
        )
          throw new Error("Invalid pattern");
        const names = new Set<string>();
        for (const shape of resource.shapes) {
          if (names.has(shape.id)) throw new Error("Duplicate pattern shape id");
          names.add(shape.id);
          validateShape(shape, resources, true);
        }
      } else if (
        resource.kind === "linearGradient" ||
        resource.kind === "radialGradient"
      ) {
        if (
          !(
            resource.kind === "linearGradient"
              ? [resource.x1, resource.x2, resource.y1, resource.y2]
              : [
                  resource.cx,
                  resource.cy,
                  resource.r,
                  resource.fx,
                  resource.fy,
                  ...resource.transform,
                ]
          ).every(Number.isFinite) ||
          (resource.kind === "radialGradient" &&
            (resource.r <= 0 ||
              resource.transform.length !== 6 ||
              Math.abs(
                resource.transform[0] * resource.transform[3] -
                  resource.transform[1] * resource.transform[2],
              ) < 1e-12 ||
              Math.hypot(
                resource.fx - resource.cx,
                resource.fy - resource.cy,
              ) >= resource.r)) ||
          resource.stops.length < 2 ||
          resource.stops.some(
            (s) =>
              !Number.isFinite(s.offset) ||
              s.offset < 0 ||
              s.offset > 1 ||
              (s.opacity !== undefined &&
                (!Number.isFinite(s.opacity) ||
                  s.opacity < 0 ||
                  s.opacity > 1)) ||
              !/^#[\da-f]{6}$/i.test(s.color),
          )
        )
          throw new Error("Invalid gradient");
      } else throw new Error("Unsupported SVG resource");
    }
    const box = frame.viewBox ?? { x: 0, y: 0, width: 320, height: 320 };
    if (
      !Object.values(box).every(Number.isFinite) ||
      box.width <= 0 ||
      box.height <= 0
    )
      throw new Error("Invalid viewBox");
    const vbAttr = `${box.x} ${box.y} ${box.width} ${box.height}`;
    if (vbAttr !== lastViewBoxAttr) {
      svg.setAttribute("viewBox", vbAttr);
      lastViewBoxAttr = vbAttr;
    }
    const fragment = document.createDocumentFragment();
    for (const resource of resources.values()) {
      const node = document.createElementNS(NS, resource.kind);
      node.id = localId(resource.id);
      if (resource.kind === "mask") {
        node.setAttribute("maskUnits", "userSpaceOnUse");
        node.setAttribute("maskContentUnits", "userSpaceOnUse");
        for (const [key, value] of Object.entries(box))
          node.setAttribute(key, String(value));
        for (const shape of resource.shapes) {
          const child = document.createElementNS(NS, shape.kind);
          paint(child, shape);
          node.append(child);
        }
      } else if (resource.kind === "clipPath") {
        node.setAttribute("clipPathUnits", "userSpaceOnUse");
        for (const shape of resource.shapes) {
          const child = document.createElementNS(NS, shape.kind);
          paint(child, shape);
          node.append(child);
        }
      } else if (resource.kind === "pattern") {
        node.setAttribute("patternUnits", "userSpaceOnUse");
        node.setAttribute("width", String(resource.width));
        node.setAttribute("height", String(resource.height));
        if (resource.transform)
          node.setAttribute(
            "patternTransform",
            `matrix(${resource.transform.join(" ")})`,
          );
        for (const shape of resource.shapes) {
          const child = document.createElementNS(NS, shape.kind);
          paint(child, shape);
          node.append(child);
        }
      } else {
        node.setAttribute("gradientUnits", "userSpaceOnUse");
        if (resource.kind === "linearGradient") {
          for (const key of ["x1", "y1", "x2", "y2"] as const)
            node.setAttribute(key, String(resource[key]));
        } else {
          for (const key of ["cx", "cy", "r", "fx", "fy"] as const)
            node.setAttribute(key, String(resource[key]));
          node.setAttribute(
            "gradientTransform",
            `matrix(${resource.transform.join(" ")})`,
          );
        }
        for (const stop of resource.stops) {
          const child = document.createElementNS(NS, "stop");
          child.setAttribute("offset", String(stop.offset));
          child.setAttribute("stop-color", stop.color);
          if (stop.opacity !== undefined)
            child.setAttribute("stop-opacity", String(stop.opacity));
          node.append(child);
        }
      }
      fragment.append(node);
    }
    defs.replaceChildren(fragment);

    // Optional GPU surface layers (active only for non-matte materials)
    let surfaceNode: SVGElement | null = null;
    let behindAccNode: SVGElement | null = null;
    let midAccNode: SVGElement | null = null;
    let overlayAccNode: SVGElement | null = null;
    const hiddenAccIds = new Set<string>();
    let lastBehindAccId: string | null = null;
    let lastMidAccId: string | null = null;
    let lastOverlayAccId: string | null = null;

    const surf = surfaceMode !== "none" ? frame.surface : undefined;
    const replaceIndex = surf
      ? frame.shapes.findIndex((s) => s.id === surf.replaceShapeId)
      : -1;

    if (surf && replaceIndex >= 0 && surf.alpha > 0.002) {
      // Collect body-surface decal attachments (clipped to body & dyed directly into material)
      const surfaceDecals: Shape[] = [];
      const decalIds = new Set<string>();
      if (surf.decalMaskId) {
        for (const s of frame.shapes) {
          if (
            (s.id.startsWith("attachment-") || s.id.startsWith("skin-marking-")) &&
            s.mask === surf.decalMaskId &&
            !s.paint
          ) {
            surfaceDecals.push(s);
            decalIds.add(s.id);
          }
        }
      }

      // Seamless organic parts (ears/horns) merge directly into the body SDF with zero z-order popping
      const mergedParts = selectSeamlessBodyParts(frame.shapes, surf);
      const mergedIds = new Set(mergedParts.map((s) => s.id));
      const bodyBox = mergedParts.length
        ? unionBox(box, measureShapesBox(mergedParts, box))
        : box;

      // Partition remaining shadable shapes into behind-body vs post-body; if a non-shadable
      // foreground prop (surface: "none") sits between head.overlay accessories and front paws,
      // split post-body shadable shapes into midAccs (behind prop) and overlayAccs (above prop).
      const behindAccs: Shape[] = [];
      const postShadable: { idx: number; shape: Shape }[] = [];
      for (let i = 0; i < frame.shapes.length; i++) {
        const s = frame.shapes[i]!;
        if (mergedIds.has(s.id) || decalIds.has(s.id)) continue;
        if (!isShadableAccessoryShape(s, surf.color, surf.paper)) continue;
        if (i < replaceIndex) {
          behindAccs.push(s);
          lastBehindAccId = s.id;
        } else if (i > replaceIndex) {
          postShadable.push({ idx: i, shape: s });
        }
      }
      let splitDivider = -1;
      if (postShadable.length >= 2) {
        const firstPost = postShadable[0]!.idx;
        const lastPost = postShadable[postShadable.length - 1]!.idx;
        for (let i = firstPost + 1; i < lastPost; i++) {
          const s = frame.shapes[i]!;
          if (
            s.surface === "none" &&
            s.id.startsWith("attachment-") &&
            !mergedIds.has(s.id) &&
            !decalIds.has(s.id)
          ) {
            splitDivider = i;
            break;
          }
        }
      }
      const midAccs: Shape[] = [];
      const overlayAccs: Shape[] = [];
      for (const item of postShadable) {
        if (splitDivider >= 0 && item.idx < splitDivider) {
          midAccs.push(item.shape);
          lastMidAccId = item.shape.id;
        } else {
          overlayAccs.push(item.shape);
          lastOverlayAccId = item.shape.id;
        }
      }
      const allPostAccs = midAccs.length ? [...midAccs, ...overlayAccs] : overlayAccs;
      // Stabilize accessory GPU layer boxes against host viewBox so moving paws never thrash <foreignObject> geometry
      const midBox = midAccs.length
        ? unionBox(box, measureShapesBox(midAccs, box))
        : undefined;
      const overlayBox = overlayAccs.length
        ? unionBox(box, measureShapesBox(overlayAccs, box))
        : undefined;
      const allPostBox = allPostAccs.length
        ? unionBox(box, measureShapesBox(allPostAccs, box))
        : undefined;
      const behindBox = behindAccs.length
        ? unionBox(box, measureShapesBox(behindAccs, box))
        : undefined;

      if (surfaceMode === "canvas") {
        const bodyOut = ensureCanvas(bodySlot, surf.kind, "data-mofli-surface", bodyBox);
        if (
          renderSurfaceToCanvas(
            bodyOut.canvas,
            surf,
            bodyBox,
            mergedParts,
            allPostAccs,
            allPostBox,
            surfaceDecals,
          )
        ) {
          surfaceNode = bodyOut.fo;
          for (const id of mergedIds) hiddenAccIds.add(id);
          for (const id of decalIds) hiddenAccIds.add(id);
        }
        if (surfaceNode && behindAccs.length && behindBox) {
          const out = ensureCanvas(behindSlot, surf.kind, "data-mofli-surface-behind", behindBox);
          if (renderAccessoriesToCanvas(out.canvas, surf, behindAccs, behindBox)) {
            behindAccNode = out.fo;
            for (const s of behindAccs) hiddenAccIds.add(s.id);
          }
        }
        if (surfaceNode && midAccs.length && midBox) {
          const out = ensureCanvas(midSlot, surf.kind, "data-mofli-surface-mid", midBox);
          if (renderAccessoriesToCanvas(out.canvas, surf, midAccs, midBox)) {
            midAccNode = out.fo;
            for (const s of midAccs) hiddenAccIds.add(s.id);
          }
        }
        if (surfaceNode && overlayAccs.length && overlayBox) {
          const out = ensureCanvas(overlaySlot, surf.kind, "data-mofli-surface-overlay", overlayBox);
          if (renderAccessoriesToCanvas(out.canvas, surf, overlayAccs, overlayBox)) {
            overlayAccNode = out.fo;
            for (const s of overlayAccs) hiddenAccIds.add(s.id);
          }
        }
      } else if (surfaceMode === "image") {
        const dataUrl = renderSurfaceToDataUrl(
          surf,
          bodyBox,
          896,
          mergedParts,
          allPostAccs,
          allPostBox,
          surfaceDecals,
        );
        if (dataUrl) {
          surfaceNode = ensureImage(bodySlot, surf.kind, "data-mofli-surface", bodyBox, dataUrl);
          for (const id of mergedIds) hiddenAccIds.add(id);
          for (const id of decalIds) hiddenAccIds.add(id);
        }
        if (surfaceNode && behindAccs.length && behindBox) {
          const accUrl = renderAccessoriesToDataUrl(surf, behindAccs, behindBox, 896);
          if (accUrl) {
            behindAccNode = ensureImage(behindSlot, surf.kind, "data-mofli-surface-behind", behindBox, accUrl);
            for (const s of behindAccs) hiddenAccIds.add(s.id);
          }
        }
        if (surfaceNode && midAccs.length && midBox) {
          const accUrl = renderAccessoriesToDataUrl(surf, midAccs, midBox, 896);
          if (accUrl) {
            midAccNode = ensureImage(midSlot, surf.kind, "data-mofli-surface-mid", midBox, accUrl);
            for (const s of midAccs) hiddenAccIds.add(s.id);
          }
        }
        if (surfaceNode && overlayAccs.length && overlayBox) {
          const accUrl = renderAccessoriesToDataUrl(surf, overlayAccs, overlayBox, 896);
          if (accUrl) {
            overlayAccNode = ensureImage(overlaySlot, surf.kind, "data-mofli-surface-overlay", overlayBox, accUrl);
            for (const s of overlayAccs) hiddenAccIds.add(s.id);
          }
        }
      }
    }

    const ordered: Element[] = [];
    const underOrdered: Element[] = [];
    const propOrdered: Element[] = [];
    const overOrdered: Element[] = [];
    const splitMirrorLayers = Boolean(useWebKitMirror && surfaceNode);
    const hitShapeId = frame.hitArea?.shape;
    let seenBody = false;
    let seenMid = false;
    let seenOverlay = false;

    for (const shape of frame.shapes) {
      let node = nodes.get(shape.id);
      if (!node || node.tagName !== shape.kind) {
        node?.remove();
        node = document.createElementNS(NS, shape.kind);
        nodes.set(shape.id, node);
      }
      const isReplacedOrHidden = Boolean(
        (surfaceNode && surf && shape.id === surf.replaceShapeId) ||
          hiddenAccIds.has(shape.id),
      );
      const isPaperHit = Boolean(
        surfaceNode && surf?.paperShapeId && shape.id === surf.paperShapeId,
      );
      if (isReplacedOrHidden) {
        paint(node, {
          ...shape,
          attrs: { ...shape.attrs, opacity: 0 },
        });
      } else if (isPaperHit) {
        // Keep paper-body opacity & geometry intact for hitTest while hiding its fill
        paint(node, {
          ...shape,
          attrs: { ...shape.attrs, fill: "transparent" },
        });
      } else {
        paint(node, shape);
      }

      if (
        splitMirrorLayers &&
        !isReplacedOrHidden &&
        !isPaperHit &&
        shape.id !== hitShapeId
      ) {
        if (!seenBody) {
          underOrdered.push(node);
        } else if (overlayAccNode && seenOverlay) {
          overOrdered.push(node);
        } else if (midAccNode && seenMid) {
          propOrdered.push(node);
        } else {
          ordered.push(node);
        }
      } else {
        ordered.push(node);
      }

      if (behindAccNode && shape.id === lastBehindAccId) {
        ordered.push(behindAccNode);
      }
      if (surfaceNode && surf && shape.id === surf.replaceShapeId) {
        ordered.push(surfaceNode);
        seenBody = true;
      }
      if (midAccNode && shape.id === lastMidAccId) {
        ordered.push(midAccNode);
        seenMid = true;
      }
      if (overlayAccNode && shape.id === lastOverlayAccId) {
        ordered.push(overlayAccNode);
        seenOverlay = true;
      }
    }

    const reconcileGroup = (group: Element, desired: Element[]) => {
      const desiredSet = new Set<Element>(desired);
      for (const child of Array.from(group.children)) {
        if (!desiredSet.has(child)) child.remove();
      }
      for (let i = 0; i < desired.length; i++) {
        const node = desired[i]!;
        const expected = group.children[i];
        if (expected !== node) group.insertBefore(node, expected ?? null);
      }
    };
    if (underOrdered.length > 0) {
      reconcileGroup(ensureSvgLayer("under").group, underOrdered);
    } else if (underBody) {
      reconcileGroup(underBody, []);
    }
    if (propOrdered.length > 0) {
      reconcileGroup(ensureSvgLayer("prop").group, propOrdered);
    } else if (propBody) {
      reconcileGroup(propBody, []);
    }
    if (overOrdered.length > 0) {
      reconcileGroup(ensureSvgLayer("over").group, overOrdered);
    } else if (overBody) {
      reconcileGroup(overBody, []);
    }
    reconcileGroup(body, ordered);
    for (const [id, node] of nodes)
      if (!ids.has(id)) {
        node.remove();
        nodes.delete(id);
      }
    syncWebKitMirrors(box, {
      behind: Boolean(behindAccNode),
      body: Boolean(surfaceNode),
      mid: Boolean(midAccNode),
      overlay: Boolean(overlayAccNode),
      underSvg: underOrdered.length > 0,
      propSvg: propOrdered.length > 0,
      overSvg: overOrdered.length > 0,
    });
    currentFrame = frame;
    debugLayer.replaceChildren();
    if (debug) renderMountDebug(debugLayer, frame);
  }
  return {
    kind: "svg" as const,
    element: svg,
    svg,
    render,
    hitTest(clientX: number, clientY: number): import("./clicks.js").ClickHit {
      const area = currentFrame?.hitArea;
      const shape = area
        ? (nodes.get(area.shape) as SVGGeometryElement | undefined)
        : undefined;
      const bounds = svg.getBoundingClientRect();
      const outside = {
        region: "outside",
        point: {
          x: Math.max(
            -1,
            Math.min(
              1,
              (2 * (clientX - bounds.left)) / Math.max(1, bounds.width) - 1,
            ),
          ),
          y: Math.max(
            -1,
            Math.min(
              1,
              (2 * (clientY - bounds.top)) / Math.max(1, bounds.height) - 1,
            ),
          ),
        },
      };
      if (!shape || Number(shape.getAttribute("opacity") ?? 1) < 0.1)
        return outside;
      const matrix = shape.getScreenCTM();
      if (!matrix) return outside;
      const local = new DOMPoint(clientX, clientY).matrixTransform(
        matrix.inverse(),
      );
      if (!shape.isPointInFill(local)) return outside;
      const box = shape.getBBox();
      const x = (local.x - box.x) / Math.max(0.001, box.width),
        y = (local.y - box.y) / Math.max(0.001, box.height);
      const region = area!.regions.find(
        (r) =>
          x >= r.x && y >= r.y && x <= r.x + r.width && y <= r.y + r.height,
      );
      return {
        region: region?.id ?? "body",
        point: { x: x * 2 - 1, y: y * 2 - 1 },
      };
    },
    hitTestAttachment(
      clientX: number,
      clientY: number,
    ): {
      id: string;
      type: string;
      mount: string;
      point: { x: number; y: number };
    } | null {
      const hits = currentFrame?.attachmentHits;
      if (!hits || hits.length === 0) return null;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
      // Reverse order so foreground props/accessories match first
      for (let i = hits.length - 1; i >= 0; i--) {
        const target = hits[i]!;
        const nx = (pt.x - target.cx) / Math.max(1, target.rx);
        const ny = (pt.y - target.cy) / Math.max(1, target.ry);
        if (Math.abs(nx) <= 1 && Math.abs(ny) <= 1) {
          return {
            id: target.id,
            type: target.type,
            mount: target.mount,
            point: {
              x: Math.max(-1, Math.min(1, nx)),
              y: Math.max(-1, Math.min(1, ny)),
            },
          };
        }
      }
      return null;
    },
    getMountClientPoint(
      mountId: string,
      member?: string,
    ): { x: number; y: number; scale: number; visibility: number } | null {
      const rootMount = currentFrame?.mounts?.[mountId];
      const m = member ? rootMount?.members?.[member] : rootMount;
      if (!m) return null;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const ox = m.volume ? m.volume.origin.x : m.matrix[4];
      const oy = m.volume ? m.volume.origin.y : m.matrix[5];
      const localScale = m.volume
        ? m.volume.scale
        : Math.hypot(m.matrix[0], m.matrix[1]);
      const p0 = new DOMPoint(ox, oy).matrixTransform(ctm);
      const p1 = new DOMPoint(ox + localScale, oy).matrixTransform(ctm);
      return {
        x: p0.x,
        y: p0.y,
        scale: Math.hypot(p1.x - p0.x, p1.y - p0.y),
        visibility: m.visibility,
      };
    },
    toSvgString(): string {
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.setAttribute("xmlns", NS);
      return new XMLSerializer().serializeToString(clone);
    },
    setDebug(value: boolean) {
      debug = value;
    },
    destroy() {
      if (dead) return;
      dead = true;
      resizeObserver?.disconnect();
      resizeObserver = null;
      for (const slot of [bodySlot, behindSlot, midSlot, overlaySlot]) {
        slot.mirror?.remove();
        slot.fo = null;
        slot.canvas = null;
        slot.img = null;
        slot.mirror = null;
        slot.mirrorCtx = null;
        slot.box = null;
      }
      underSvg?.remove();
      propSvg?.remove();
      overSvg?.remove();
      underSvg = null;
      underBody = null;
      propSvg = null;
      propBody = null;
      overSvg = null;
      overBody = null;
      svg.remove();
      nodes.clear();
    },
  };
}
