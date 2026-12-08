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
  // Keep square aspect so isotropic mipmap blur matches X and Y identically
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const side = Math.max(64, Math.max(maxX - minX, maxY - minY) + pad * 2);
  return { x: cx - side / 2, y: cy - side / 2, width: side, height: side };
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
}
const allowed = new Set([
  "d",
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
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
  options: { debug?: boolean; surfaceMode?: "canvas" | "image" | "none" } = {},
) {
  let dead = false,
    debug = options.debug ?? false;
  const surfaceMode = options.surfaceMode ?? "canvas";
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
  const defs = document.createElementNS(NS, "defs"),
    body = document.createElementNS(NS, "g"),
    debugLayer = document.createElementNS(NS, "g");
  svg.append(defs, body, debugLayer);
  container.append(svg);
  const nodes = new Map<string, SVGElement>();
  let currentFrame: Frame | undefined;
  const bodySlot: GpuSlot = { fo: null, canvas: null, img: null };
  const behindSlot: GpuSlot = { fo: null, canvas: null, img: null };
  const overlaySlot: GpuSlot = { fo: null, canvas: null, img: null };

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
    const rect = svg.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssSide = Math.max(rect.width, rect.height);
    const targetPx =
      cssSide > 0
        ? Math.max(160, Math.min(768, Math.round(cssSide * dpr)))
        : 632;
    const aspect = targetBox.width / Math.max(1e-3, targetBox.height);
    const pw = aspect >= 1 ? targetPx : Math.round(targetPx * aspect);
    const ph = aspect >= 1 ? Math.round(targetPx / aspect) : targetPx;
    if (slot.canvas.width !== pw || slot.canvas.height !== ph) {
      slot.canvas.width = pw;
      slot.canvas.height = ph;
    }
    slot.fo.setAttribute(attrName, kind);
    slot.fo.setAttribute("x", String(targetBox.x));
    slot.fo.setAttribute("y", String(targetBox.y));
    slot.fo.setAttribute("width", String(targetBox.width));
    slot.fo.setAttribute("height", String(targetBox.height));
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
    if (inMask && (shape.mask || shape.paint))
      throw new Error("Nested resource references are not supported");
    if (shape.mask && resources.get(shape.mask)?.kind !== "mask")
      throw new Error("Unknown mask");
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
    for (const [key, id] of Object.entries(shape.paint ?? {}))
      attrs[key] = `url(#${localId(id)})`;
    for (const key of node.getAttributeNames())
      if (!(key in attrs)) node.removeAttribute(key);
    for (const [key, value] of Object.entries(attrs))
      if (node.getAttribute(key) !== String(value))
        node.setAttribute(key, String(value));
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
    svg.setAttribute("viewBox", `${box.x} ${box.y} ${box.width} ${box.height}`);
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
    let overlayAccNode: SVGElement | null = null;
    const hiddenAccIds = new Set<string>();
    let lastBehindAccId: string | null = null;
    let lastOverlayAccId: string | null = null;

    const surf = surfaceMode !== "none" ? frame.surface : undefined;
    const replaceIndex = surf
      ? frame.shapes.findIndex((s) => s.id === surf.replaceShapeId)
      : -1;

    if (surf && replaceIndex >= 0 && surf.alpha > 0.002) {
      // Seamless organic parts (ears/horns) merge directly into the body SDF with zero z-order popping
      const mergedParts = selectSeamlessBodyParts(frame.shapes, surf);
      const mergedIds = new Set(mergedParts.map((s) => s.id));
      const bodyBox = mergedParts.length
        ? unionBox(box, measureShapesBox(mergedParts, box))
        : box;

      // Partition remaining shadable attachment shapes into behind-body vs overlay layers
      const behindAccs: Shape[] = [];
      const overlayAccs: Shape[] = [];
      for (let i = 0; i < frame.shapes.length; i++) {
        const s = frame.shapes[i]!;
        if (mergedIds.has(s.id)) continue;
        if (!isShadableAccessoryShape(s, surf.color, surf.paper)) continue;
        if (i < replaceIndex) {
          behindAccs.push(s);
          lastBehindAccId = s.id;
        } else if (i > replaceIndex) {
          overlayAccs.push(s);
          lastOverlayAccId = s.id;
        }
      }
      const overlayBox = overlayAccs.length
        ? measureShapesBox(overlayAccs, box)
        : undefined;
      const behindBox = behindAccs.length
        ? measureShapesBox(behindAccs, box)
        : undefined;

      if (surfaceMode === "canvas") {
        const bodyOut = ensureCanvas(bodySlot, surf.kind, "data-mofli-surface", bodyBox);
        if (
          renderSurfaceToCanvas(
            bodyOut.canvas,
            surf,
            bodyBox,
            mergedParts,
            overlayAccs,
            overlayBox,
          )
        ) {
          surfaceNode = bodyOut.fo;
          for (const id of mergedIds) hiddenAccIds.add(id);
        }
        if (surfaceNode && behindAccs.length && behindBox) {
          const out = ensureCanvas(behindSlot, surf.kind, "data-mofli-surface-behind", behindBox);
          if (renderAccessoriesToCanvas(out.canvas, surf, behindAccs, behindBox)) {
            behindAccNode = out.fo;
            for (const s of behindAccs) hiddenAccIds.add(s.id);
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
          overlayAccs,
          overlayBox,
        );
        if (dataUrl) {
          surfaceNode = ensureImage(bodySlot, surf.kind, "data-mofli-surface", bodyBox, dataUrl);
          for (const id of mergedIds) hiddenAccIds.add(id);
        }
        if (surfaceNode && behindAccs.length && behindBox) {
          const accUrl = renderAccessoriesToDataUrl(surf, behindAccs, behindBox, 896);
          if (accUrl) {
            behindAccNode = ensureImage(behindSlot, surf.kind, "data-mofli-surface-behind", behindBox, accUrl);
            for (const s of behindAccs) hiddenAccIds.add(s.id);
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
    for (const shape of frame.shapes) {
      let node = nodes.get(shape.id);
      if (!node || node.tagName !== shape.kind) {
        node?.remove();
        node = document.createElementNS(NS, shape.kind);
        nodes.set(shape.id, node);
      }
      if (
        (surfaceNode && surf && shape.id === surf.replaceShapeId) ||
        hiddenAccIds.has(shape.id)
      ) {
        paint(node, {
          ...shape,
          attrs: { ...shape.attrs, opacity: 0 },
        });
      } else if (
        surfaceNode &&
        surf?.paperShapeId &&
        shape.id === surf.paperShapeId
      ) {
        // Keep paper-body opacity & geometry intact for hitTest while hiding its fill
        paint(node, {
          ...shape,
          attrs: { ...shape.attrs, fill: "transparent" },
        });
      } else {
        paint(node, shape);
      }
      ordered.push(node);
      if (behindAccNode && shape.id === lastBehindAccId) {
        ordered.push(behindAccNode);
      }
      if (surfaceNode && surf && shape.id === surf.replaceShapeId) {
        ordered.push(surfaceNode);
      }
      if (overlayAccNode && shape.id === lastOverlayAccId) {
        ordered.push(overlayAccNode);
      }
    }

    const activeSet = new Set<Element>(ordered);
    for (const child of Array.from(body.children)) {
      if (!activeSet.has(child)) child.remove();
    }
    for (let i = 0; i < ordered.length; i++) {
      const node = ordered[i]!;
      const expected = body.children[i];
      if (expected !== node) body.insertBefore(node, expected ?? null);
    }
    for (const [id, node] of nodes)
      if (!ids.has(id)) {
        node.remove();
        nodes.delete(id);
      }
    currentFrame = frame;
    debugLayer.replaceChildren();
    if (debug) renderMountDebug(debugLayer, frame);
  }
  return {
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
    setDebug(value: boolean) {
      debug = value;
    },
    destroy() {
      if (dead) return;
      dead = true;
      for (const slot of [bodySlot, behindSlot, overlaySlot]) {
        slot.fo = null;
        slot.canvas = null;
        slot.img = null;
      }
      svg.remove();
      nodes.clear();
    },
  };
}
