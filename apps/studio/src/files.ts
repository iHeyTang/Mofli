import type { Frame } from "@mofli/core";
import { createSvgRenderer } from "@mofli/core/browser";

export function download(
  value: string,
  name: string,
  type = "application/json",
) {
  const url = URL.createObjectURL(new Blob([value], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
    renderer.svg.setAttribute(
      "viewBox",
      `${minX.toFixed(2)} ${minY.toFixed(2)} ${(maxX - minX).toFixed(2)} ${(maxY - minY).toFixed(2)}`,
    );
    renderer.svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    download(
      new XMLSerializer().serializeToString(renderer.svg),
      filename.endsWith(".svg") ? filename : filename + ".svg",
      "image/svg+xml",
    );
  } finally {
    renderer.destroy();
    host.remove();
  }
}
