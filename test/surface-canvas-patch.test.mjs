import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MOFLI_JSON_SCHEMAS,
  PetEngine,
  PetRegistry,
  applyBundlePatch,
  buildAiAuthoringPrompt,
  buildAiPatchPrompt,
  describeCreature,
  sanitizeCreatureBundle,
  validateSkin,
  validateSkinSurfaceStyle,
} from "@mofli/core";
import {
  createCanvasRenderer,
  parseSvgPathCommands,
  renderFrameToCanvas,
  renderSpriteSheet,
} from "@mofli/core/canvas";
import { bloubRig, doughSkin, grovePack } from "@mofli/grove";

function createMockCanvasSurface(width = 320, height = 320) {
  const ops = [];
  const makeGrad = (kind, args) => {
    const stops = [];
    return {
      kind,
      args,
      stops,
      addColorStop(offset, color) {
        stops.push({ offset, color });
      },
    };
  };
  const ctx = {
    canvas: { width, height },
    fillStyle: "#000000",
    strokeStyle: "#000000",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    miterLimit: 10,
    save() { ops.push("save"); },
    restore() { ops.push("restore"); },
    setTransform(...a) { ops.push(["setTransform", ...a]); },
    transform(...a) { ops.push(["transform", ...a]); },
    clearRect(...a) { ops.push(["clearRect", ...a]); },
    fillRect(...a) { ops.push(["fillRect", ctx.fillStyle, ...a]); },
    strokeRect(...a) { ops.push(["strokeRect", ...a]); },
    beginPath() { ops.push("beginPath"); },
    closePath() { ops.push("closePath"); },
    moveTo(x, y) { ops.push(["M", x, y]); },
    lineTo(x, y) { ops.push(["L", x, y]); },
    bezierCurveTo(...a) { ops.push(["C", ...a]); },
    quadraticCurveTo(...a) { ops.push(["Q", ...a]); },
    ellipse(...a) { ops.push(["ellipse", ...a]); },
    rect(...a) { ops.push(["rect", ...a]); },
    fill(arg) { ops.push(["fill", ctx.fillStyle, ctx.globalCompositeOperation, Boolean(arg)]); },
    stroke(arg) { ops.push(["stroke", ctx.strokeStyle, ctx.lineWidth, Boolean(arg)]); },
    clip() { ops.push("clip"); },
    createLinearGradient(...a) {
      const g = makeGrad("linear", a);
      ops.push(["linearGradient", g]);
      return g;
    },
    createRadialGradient(...a) {
      const g = makeGrad("radial", a);
      ops.push(["radialGradient", g]);
      return g;
    },
    createPattern() {
      return { kind: "pattern" };
    },
    drawImage(_img, dx, dy) {
      ops.push(["drawImage", ctx.globalCompositeOperation, dx, dy]);
    },
  };
  return {
    surface: {
      get width() { return ctx.canvas.width; },
      set width(v) { ctx.canvas.width = v; },
      get height() { return ctx.canvas.height; },
      set height(v) { ctx.canvas.height = v; },
      getContext(id) { return id === "2d" ? ctx : null; },
    },
    ctx,
    ops,
  };
}

test("Skin.surface multi-color gradients and parametric surface materials validate and emit matte SVG & GPU descriptors", () => {
  // Valid linear & radial surface styles
  const validLinear = validateSkinSurfaceStyle({
    gradient: {
      kind: "linear",
      angle: 110,
      stops: [
        { offset: 0, color: "#FF9A76" },
        { offset: 0.55, color: "#F26B6B" },
        { offset: 1, color: "#7B4B94" },
      ],
    },
    params: {
      detail: 1.4,
      fluff: 1.65,
      sheen: 1.25,
      shading: 0.8,
      outlineWidth: 2.5,
      outlineColor: "#2A1B2E",
    },
  });
  assert.equal(validLinear.gradient.stops[0].color, "#ff9a76");
  assert.equal(validLinear.params.fluff, 1.65);

  // Invalid surface styles fail cleanly
  assert.throws(() => validateSkinSurfaceStyle({ gradient: { kind: "linear", stops: [{ offset: 0, color: "#111111" }] } }));
  assert.throws(() => validateSkinSurfaceStyle({ params: { fluff: 5 } }));
  assert.throws(() => validateSkinSurfaceStyle({ params: { outlineWidth: 9 } }));
  assert.throws(() => validateSkinSurfaceStyle({ params: { outlineColor: "red" } }));

  // Matte skin with gradient + outline emits body-gradient SVG resource & body-outline shape
  const matteGradSkin = validateSkin(
    {
      ...doughSkin,
      id: "sunset-matte",
      surface: validLinear,
    },
    bloubRig,
  );
  const matteEngine = new PetEngine(bloubRig, matteGradSkin, { pose: { state: 0 } });
  const matteFrame = matteEngine.sample(0.2);
  const gradRes = matteFrame.resources?.find((r) => r.id === "body-gradient");
  assert.ok(gradRes && gradRes.kind === "linearGradient" && gradRes.stops.length === 3);
  const inkBody = matteFrame.shapes.find((s) => s.id === "ink-body");
  assert.equal(inkBody?.paint?.fill, "body-gradient");
  const outline = matteFrame.shapes.find((s) => s.id === "body-outline");
  assert.ok(outline && outline.attrs.stroke === "#2a1b2e" && outline.attrs["stroke-width"] === 2.5);
  assert.equal(matteFrame.surface, undefined, "matte keeps GPU surface unset");

  // Textured GPU skin (fluffy) forwards radial gradient & parametric knobs into Frame.surface
  const radialToastSkin = validateSkin(
    {
      ...doughSkin,
      id: "toast-fluffy",
      variants: { ...(doughSkin.variants ?? {}), material: "fluffy", hands: "paws" },
      surface: {
        gradient: {
          kind: "radial",
          center: { x: 0, y: -0.05 },
          radius: 1.05,
          stops: [
            { offset: 0, color: "#f9e7be" },
            { offset: 1, color: "#9c5c2b" },
          ],
        },
        params: { detail: 1.3, fluff: 1.8, sheen: 1.4, shading: 1.15 },
      },
    },
    bloubRig,
  );
  const gpuEngine = new PetEngine(bloubRig, radialToastSkin, { pose: { state: 0 } });
  const gpuFrame = gpuEngine.sample(0.2);
  assert.equal(gpuFrame.surface?.kind, "fluffy");
  assert.equal(gpuFrame.surface?.gradient?.kind, "radial");
  assert.equal(gpuFrame.surface?.params?.fluff, 1.8);
  assert.equal(gpuFrame.surface?.params?.sheen, 1.4);
  const radRes = gpuFrame.resources?.find((r) => r.id === "body-gradient");
  assert.ok(radRes && radRes.kind === "radialGradient");
});

test("DOM-free @mofli/core/canvas renders frames, SVG masks, gradients, surface shading, and sprite sheets with zero DOM", () => {
  assert.equal(typeof globalThis.document, "undefined", "test runs in pure DOM-free Node");

  // Pure SVG path compiler handles M/L/H/V/C/S/Q/T/A/Z
  const cmds = parseSvgPathCommands("M 0 0 L 10 0 h 5 v 5 A 10 10 0 1 0 0 10 Q 5 12 0 0 Z");
  assert.ok(cmds.length >= 6);
  assert.equal(cmds[0][0], "M");
  assert.equal(cmds[cmds.length - 1][0], "Z");

  // Render a fluffy gradient frame into a mock Canvas2D surface using pooled scratch surfaces
  const gradSkin = validateSkin(
    {
      ...doughSkin,
      id: "canvas-test-pet",
      variants: { ...(doughSkin.variants ?? {}), material: "velvet", hands: "paws" },
      surface: {
        gradient: {
          kind: "linear",
          angle: 90,
          stops: [
            { offset: 0, color: "#9ee6d4" },
            { offset: 1, color: "#4b8cc8" },
          ],
        },
        params: { sheen: 1.5, shading: 1.2, outlineWidth: 2 },
      },
    },
    bloubRig,
  );
  const engine = new PetEngine(bloubRig, gradSkin, { pose: { state: 0 } });
  const frame = engine.sample(0.25);

  const createdScratch = [];
  const createSurface = (w, h) => {
    const m = createMockCanvasSurface(w, h);
    createdScratch.push(m);
    return m.surface;
  };

  const main = createMockCanvasSurface(300, 300);
  const renderer = createCanvasRenderer(main.surface, { createSurface, background: "#ffffff" });
  renderer.render(frame);
  renderer.render(engine.sample(0.5)); // second frame reuses scratch pool!

  assert.equal(createdScratch.length, 2, "layer + mask scratch surfaces are allocated once and reused across frames");
  // Main canvas drew background, masked body composite, outline stroke, and paws
  assert.ok(main.ops.some((op) => Array.isArray(op) && op[0] === "fillRect" && op[1] === "#ffffff"));
  assert.ok(main.ops.some((op) => Array.isArray(op) && op[0] === "drawImage" && op[1] === "source-over"));
  assert.ok(main.ops.some((op) => Array.isArray(op) && op[0] === "stroke"));
  // Scratch layer applied linear gradient + radial surface shading + destination-in mask composite
  const layerOps = createdScratch[0].ops;
  assert.ok(layerOps.some((op) => Array.isArray(op) && op[0] === "linearGradient"));
  assert.ok(layerOps.some((op) => Array.isArray(op) && op[0] === "radialGradient"));
  assert.ok(layerOps.some((op) => Array.isArray(op) && op[0] === "drawImage" && op[1] === "destination-in"));
  // Scratch mask punched out black eye holes with destination-out!
  const maskOps = createdScratch[1].ops;
  assert.ok(maskOps.some((op) => Array.isArray(op) && op[0] === "fill" && op[2] === "destination-out"));

  // Multi-pet single-canvas draw (2 pets at separate rects without clearing)
  const crowd = createMockCanvasSurface(600, 300);
  renderFrameToCanvas(crowd.ctx, frame, { x: 0, y: 0, width: 300, height: 300, createSurface });
  renderFrameToCanvas(crowd.ctx, frame, { x: 300, y: 0, width: 300, height: 300, createSurface });
  const blitXs = crowd.ops
    .filter((op) => Array.isArray(op) && op[0] === "drawImage")
    .map((op) => op[2]);
  assert.ok(blitXs.includes(0) && blitXs.includes(300), "draws multiple pets at independent canvas coordinates");

  // Sprite sheet grid generation
  const sheet = renderSpriteSheet(
    [engine.sample(0), engine.sample(0.2), engine.sample(0.4), engine.sample(0.6), engine.sample(0.8)],
    { cellWidth: 128, columns: 3, createSurface },
  );
  assert.equal(sheet.width, 384);
  assert.equal(sheet.height, 256);
  assert.equal(sheet.columns, 3);
  assert.equal(sheet.rows, 2);
  assert.equal(sheet.cells.length, 5);
  assert.deepEqual(sheet.cells[4], { index: 4, x: 128, y: 128, width: 128, height: 128 });
  renderer.destroy();
});

test("AI describeCreature, applyBundlePatch, buildAiPatchPrompt, and schemas support atomic multi-turn editing", () => {
  const registry = new PetRegistry().registerPacks(grovePack);
  assert.ok(MOFLI_JSON_SCHEMAS.surfaceStyle);
  assert.ok(MOFLI_JSON_SCHEMAS.bundlePatch);
  assert.ok(buildAiAuthoringPrompt(registry).includes("skin.surface"));

  // Start with a rich custom creature (custom silhouette + marking + worn hat + mug)
  const initial = sanitizeCreatureBundle(
    {
      version: 1,
      config: {
        version: 1,
        skin: {
          version: 1,
          id: "mochi-base",
          name: "原味麻薯",
          rig: "bloub-reference",
          colors: { body: "#f6efe2", paper: "#181a17" },
          variants: { material: "matte", hands: "paws" },
          design: {
            version: 1,
            motion: "mellow",
            shapeSpec: { base: "cloud", flatBottom: 0.16 },
          },
          markings: [
            {
              id: "cheek-blush",
              slot: "body.surface",
              mode: "fill",
              color: "#f48fb1",
              opacity: 0.7,
              points: [
                { x: -0.4, y: 0.1 },
                { x: -0.25, y: 0.15 },
                { x: -0.35, y: 0.25 },
              ],
            },
          ],
        },
        rigConfig: { shape: -1, bodyWidth: 1.05 },
        pose: { state: 0 },
        attachments: [
          { id: "hat", type: "hat", version: 1 },
          { id: "prop-mug", type: "prop-mug", version: 1 },
        ],
      },
    },
    registry,
  ).bundle;

  const summary = describeCreature(initial, registry);
  assert.ok(summary.text.includes("原味麻薯"));
  assert.ok(summary.text.includes("base=cloud"));
  assert.ok(summary.text.includes("hat[head.crown]"));
  assert.equal(summary.structured.markings.length, 1);

  const patchPrompt = buildAiPatchPrompt(initial, registry);
  assert.ok(patchPrompt.includes("MofliCreatureBundlePatch"));
  assert.ok(patchPrompt.includes("原味麻薯"));

  // Turn 1: Add gradient + fluffy material + wear glasses + replace hat via crown mount + add inline custom star sticker
  const turn1 = applyBundlePatch(
    initial,
    {
      version: 1,
      note: "换成星空毛绒渐层，换戴丸子帽和圆眼镜，保留云朵轮廓和腮红涂鸦",
      skin: {
        name: "星空云团",
        variants: { material: "fluffy" },
        surface: {
          gradient: {
            kind: "linear",
            angle: 120,
            stops: [
              { offset: 0, color: "#2b2d5c" },
              { offset: 1, color: "#6bc5d2" },
            ],
          },
          params: { fluff: 1.5, sheen: 1.3, outlineWidth: 1.8 },
        },
      },
      attachments: {
        wear: [{ type: "round-glasses", color: "#ffd166" }],
        unwear: ["head.crown"], // unwear by mount id!
      },
    },
    registry,
  );

  // Original bundle was NEVER mutated
  assert.equal(initial.config.skin.name, "原味麻薯");
  assert.equal(initial.config.skin.surface, undefined);
  assert.equal(initial.config.attachments.length, 2);

  // Patched bundle updated requested fields AND preserved untouched silhouette, markings, and prop-mug!
  const b1 = turn1.bundle;
  assert.equal(b1.config.skin.name, "星空云团");
  assert.equal(b1.config.skin.variants?.material, "fluffy");
  assert.equal(b1.config.skin.surface?.gradient?.stops.length, 2);
  assert.equal(b1.config.skin.surface?.params?.fluff, 1.5);
  assert.deepEqual(b1.config.skin.design, initial.config.skin.design, "untouched silhouette design preserved");
  assert.equal(b1.config.skin.markings?.length, 1, "untouched surface markings preserved");
  assert.ok(b1.config.attachments.some((a) => a.type === "prop-mug"), "untouched prop preserved");
  assert.ok(!b1.config.attachments.some((a) => a.type === "hat"), "head.crown unwear removed hat");
  assert.ok(
    b1.config.attachments.some((a) => a.type === "round-glasses" && a.color === "#ffd166"),
    "new glasses worn with accent color",
  );
  assert.ok(turn1.changed.length >= 5);

  // Turn 2: Incrementally tweak only outlineWidth, clear gradient back to solid, and upsert a custom pure-JSON eye!
  const turn2 = applyBundlePatch(
    b1,
    {
      version: 1,
      skin: {
        surface: {
          gradient: null,
          params: { outlineWidth: 3.0 },
        },
        markings: { clear: true },
      },
      attachments: {
        update: [{ type: "round-glasses", color: "#ff6b6b" }],
      },
    },
    registry,
  );
  const b2 = turn2.bundle;
  assert.equal(b2.config.skin.surface?.gradient, undefined, "gradient cleared cleanly");
  assert.equal(b2.config.skin.surface?.params?.fluff, 1.5, "existing fluff param preserved across partial params patch");
  assert.equal(b2.config.skin.surface?.params?.outlineWidth, 3.0, "outlineWidth updated");
  assert.equal(b2.config.skin.markings, undefined, "markings cleared");
  assert.equal(
    b2.config.attachments.find((a) => a.type === "round-glasses")?.color,
    "#ff6b6b",
    "glasses accent color updated in place",
  );
  assert.ok(describeCreature(b2, registry).text.includes("outlineWidth=3"));
});
