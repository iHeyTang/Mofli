import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BehaviorMixer,
  PetEngine,
  SecondaryMotionSolver,
  buildAiAuthoringPrompt,
  composeAttachments,
  defineDeclarativeAttachment,
  evaluateBehaviorEasing,
  mixHexColors,
  sampleBehavior,
  sampleTimeline,
  sanitizeDeclarativeAttachment,
  solveBoneChainRibbon,
  validateBehavior,
  validateSceneValue,
} from "@mofli/core";
import {
  canvasPointToViewBox,
  getFrameMountPoint,
  hitTestFrame,
  hitTestFrameAttachment,
  renderFrameToCanvas,
  renderSpriteSheet,
  viewBoxPointToCanvas,
} from "@mofli/core/canvas";
import {
  bloubRig,
  doughSkin,
  flowingRibbon,
  kitsuneTail,
  signalAntenna,
} from "@mofli/grove";
import { presets, testRig } from "./fixtures/presets.mjs";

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
    lineDashOffset: 0,
    setLineDash(segs) {
      ops.push(["setLineDash", [...segs]]);
    },
    save() {
      ops.push("save");
    },
    restore() {
      ops.push("restore");
    },
    setTransform(...a) {
      ops.push(["setTransform", ...a]);
    },
    transform(...a) {
      ops.push(["transform", ...a]);
    },
    clearRect(...a) {
      ops.push(["clearRect", ...a]);
    },
    fillRect(...a) {
      ops.push(["fillRect", ctx.fillStyle, ...a]);
    },
    strokeRect(...a) {
      ops.push(["strokeRect", ...a]);
    },
    beginPath() {
      ops.push("beginPath");
    },
    closePath() {
      ops.push("closePath");
    },
    moveTo(x, y) {
      ops.push(["M", x, y]);
    },
    lineTo(x, y) {
      ops.push(["L", x, y]);
    },
    bezierCurveTo(...a) {
      ops.push(["C", ...a]);
    },
    quadraticCurveTo(...a) {
      ops.push(["Q", ...a]);
    },
    ellipse(...a) {
      ops.push(["ellipse", ...a]);
    },
    rect(...a) {
      ops.push(["rect", ...a]);
    },
    fill(arg1, arg2) {
      ops.push(["fill", ctx.fillStyle, typeof arg1 === "string" ? arg1 : arg2 ?? "nonzero"]);
    },
    stroke() {
      ops.push(["stroke", ctx.strokeStyle, ctx.lineWidth, ctx.lineDashOffset]);
    },
    clip() {
      ops.push("clip");
    },
    createLinearGradient(...a) {
      const g = makeGrad("linear", a);
      ops.push(["createLinearGradient", g]);
      return g;
    },
    createRadialGradient(...a) {
      const g = makeGrad("radial", a);
      ops.push(["createRadialGradient", g]);
      return g;
    },
    drawImage(...a) {
      ops.push(["drawImage", a.length]);
    },
  };
  return {
    width,
    height,
    ops,
    getContext(id) {
      return id === "2d" ? ctx : null;
    },
  };
}

test("Custom signals, easing operators (lerp/smoothstep/step), and linear-RGB mixColor drive pure-JSON scenes", () => {
  // Validate new operators & arity checks
  validateSceneValue({ op: "lerp", args: [0, 10, 0.5] });
  validateSceneValue({ op: "smoothstep", args: [0.2, 0.8, { signal: "custom.charge" }] });
  validateSceneValue({ op: "step", args: [0.5, { signal: "custom.charge" }] });
  assert.throws(() => validateSceneValue({ op: "lerp", args: [0, 1] }));
  assert.throws(() => validateSceneValue({ op: "step", args: [0.5] }));
  assert.throws(() => validateSceneValue({ signal: "custom.__proto__" }));

  // Linear-RGB mixHexColors mid-point is brighter than sRGB naive midpoint
  assert.equal(mixHexColors("#ff0000", "#0000ff", 0), "#ff0000");
  assert.equal(mixHexColors("#ff0000", "#0000ff", 1), "#0000ff");
  const mid = mixHexColors("#ff0000", "#00ff00", 0.5);
  assert.match(mid, /^#[0-9a-f]{6}$/);
  assert.notEqual(mid, "#808000");

  // Pure-JSON badge attachment reacting to custom.energy via smoothstep + step + lerp + mixColor
  const reactiveBadge = defineDeclarativeAttachment({
    version: 1,
    id: "signal-orb",
    mount: "head.crown",
    slot: "head.overlay",
    scene: {
      version: 1,
      nodes: [
        {
          id: "orb",
          geometry: { kind: "ellipse", cx: 0, cy: -0.35, rx: 0.2, ry: 0.2 },
          attrs: { fill: "#3b82f6", opacity: 0.5 },
        },
        {
          id: "ring",
          geometry: { kind: "ellipse", cx: 0, cy: -0.35, rx: 0.3, ry: 0.3 },
          attrs: { fill: "none", stroke: "#ffffff", "stroke-width": 0.04, opacity: 0 },
        },
      ],
      variables: {
        smoothEnergy: {
          op: "smoothstep",
          args: [0.1, 0.9, { signal: "custom.energy" }],
        },
      },
      channels: [
        {
          path: ["nodes", 0, "geometry", "rx"],
          value: { op: "lerp", args: [0.14, 0.34, { variable: "smoothEnergy" }] },
        },
        {
          path: ["nodes", 0, "attrs", "fill"],
          value: { mixColor: { from: "#3b82f6", to: "#ef4444", t: { variable: "smoothEnergy" } } },
        },
        {
          path: ["nodes", 1, "attrs", "opacity"],
          value: { op: "step", args: [0.5, { signal: "custom.energy" }] },
        },
      ],
    },
  });

  const engine = new PetEngine(bloubRig, doughSkin);
  assert.throws(() => engine.setSignal("bad name!", 1));
  assert.throws(() => engine.setSignal("energy", Number.NaN));

  // Accepts both "energy" and "custom.energy"
  engine.setSignal("energy", 0.05);
  assert.equal(engine.getSignal("custom.energy"), 0.05);
  const lowFrame = composeAttachments(
    engine.sample(0.2),
    [{ id: "orb1", attachment: reactiveBadge }],
    0.2,
  );
  const lowOrb = lowFrame.shapes.find((s) => s.id === "attachment-orb1-orb");
  const lowRing = lowFrame.shapes.find((s) => s.id === "attachment-orb1-ring");
  assert.equal(lowOrb?.attrs.fill, "#3b82f6");
  assert.equal(Number(lowRing?.attrs.opacity), 0);

  engine.setSignal("custom.energy", 0.95);
  assert.deepEqual(engine.getSignals(), { energy: 0.95 });
  const highFrame = composeAttachments(
    engine.sample(0.2),
    [{ id: "orb1", attachment: reactiveBadge }],
    0.2,
  );
  const highOrb = highFrame.shapes.find((s) => s.id === "attachment-orb1-orb");
  const highRing = highFrame.shapes.find((s) => s.id === "attachment-orb1-ring");
  assert.equal(highOrb?.attrs.fill, "#ef4444");
  assert.equal(Number(highRing?.attrs.opacity), 1);
  assert.notEqual(lowOrb?.attrs.d, highOrb?.attrs.d);

  engine.clearSignal("energy");
  assert.equal(engine.getSignal("energy"), undefined);
});

test("Declarative multi-segment bone chain, node gradients, fill-rule, and stroke-dasharray render cleanly in SVG & Canvas2D", () => {
  // Direct pure math solver checks
  const rest = solveBoneChainRibbon(
    {
      kind: "chain",
      root: [0, 0, 0],
      length: 1.0,
      segments: 5,
      width: [0.16, 0.04],
      angle: 0,
      waveAmp: 0.18,
      follow: 1,
    },
    0,
  );
  assert.equal(rest.spine.length, 6);
  assert.ok(rest.outline.length > 20);
  const swayed = solveBoneChainRibbon(
    {
      kind: "chain",
      root: [0, 0, 0],
      length: 1.0,
      segments: 5,
      width: [0.16, 0.04],
      angle: 0,
      waveAmp: 0.18,
      follow: 1,
    },
    0,
    { swayX: 0.6, swayY: -0.4, twist: 0.25, squash: 0.1 },
  );
  const tipRest = rest.spine.at(-1);
  const tipSwayed = swayed.spine.at(-1);
  assert.ok(Math.hypot(tipSwayed[0] - tipRest[0], tipSwayed[1] - tipRest[1]) > 0.05);

  // Full declarative attachment with chain + linear gradient + radial gradient + dashed stroke + fill-rule
  const tailAndBadge = defineDeclarativeAttachment({
    version: 1,
    id: "kitsune-tail-test",
    mount: "head.crown",
    slot: "head.behind",
    hitArea: { x: 0.5, y: 0.2, radius: 0.45 },
    scene: {
      version: 1,
      nodes: [
        {
          id: "tail",
          geometry: {
            kind: "chain",
            root: [0.3, 0.2, -0.15],
            length: 1.1,
            segments: 6,
            width: [0.18, 0.05],
            angle: -0.4,
            curl: 0.14,
            waveAmp: 0.2,
            waveFreq: 3.1,
            follow: 1.1,
            cap: "round",
          },
          gradient: {
            kind: "linear",
            angle: 35,
            stops: [
              { offset: 0, color: "#fb923c" },
              { offset: 0.72, color: "#f97316" },
              { offset: 1, color: "#fff7ed" },
            ],
          },
          attrs: {
            fill: "#f97316",
            stroke: "ink",
            "stroke-width": 0.04,
            "stroke-linejoin": "round",
            "fill-rule": "evenodd",
          },
        },
        {
          id: "orb",
          geometry: { kind: "ellipse", cx: 0, cy: -0.3, rx: 0.18, ry: 0.18, z: 0.1 },
          gradient: {
            kind: "radial",
            center: [0.35, 0.3],
            radius: 0.7,
            stops: [
              { offset: 0, color: "#fef08a", opacity: 1 },
              { offset: 1, color: "#f59e0b", opacity: 0.85 },
            ],
          },
          attrs: {
            fill: "#f59e0b",
            stroke: "#ffffff",
            "stroke-width": 0.035,
            "stroke-dasharray": [0.08, 0.05],
            "stroke-dashoffset": 0.02,
          },
        },
      ],
    },
  });

  const engine = new PetEngine(bloubRig, doughSkin);
  const springs = new SecondaryMotionSolver();
  const base0 = engine.sample(0.1);
  springs.impulse(2.5, -1.2, 0.8);
  const dyn = springs.step(base0, 0.05);
  const composed = composeAttachments(
    base0,
    [{ id: "k1", attachment: tailAndBadge }],
    0.1,
    dyn,
  );

  const tailShape = composed.shapes.find((s) => s.id === "attachment-k1-tail");
  const orbShape = composed.shapes.find((s) => s.id === "attachment-k1-orb");
  assert.ok(tailShape?.paint?.fill?.startsWith("attachment-k1-grad-"));
  assert.equal(tailShape?.attrs["fill-rule"], "evenodd");
  assert.ok(orbShape?.paint?.fill?.startsWith("attachment-k1-grad-"));
  assert.equal(typeof orbShape?.attrs["stroke-dasharray"], "string");
  assert.ok(Number(orbShape?.attrs["stroke-dashoffset"]) > 0);

  // Verify generated SVG resources conform strictly to SvgResource spec (including radialGradient fx/fy/transform)
  const linearGrad = composed.resources?.find((r) => r.id === tailShape.paint.fill);
  const radialGrad = composed.resources?.find((r) => r.id === orbShape.paint.fill);
  assert.equal(linearGrad?.kind, "linearGradient");
  assert.equal(radialGrad?.kind, "radialGradient");
  assert.equal(radialGrad?.transform?.length, 6);
  assert.ok(Number.isFinite(radialGrad?.fx) && Number.isFinite(radialGrad?.fy));

  // Verify Canvas2D renders gradients, fill-rule, and line dash cleanly with zero DOM
  const surface = createMockCanvasSurface(320, 320);
  renderFrameToCanvas(surface.getContext("2d"), composed, { clear: true });
  assert.ok(surface.ops.some((op) => Array.isArray(op) && op[0] === "createLinearGradient"));
  assert.ok(surface.ops.some((op) => Array.isArray(op) && op[0] === "createRadialGradient"));
  assert.ok(
    surface.ops.some((op) => Array.isArray(op) && op[0] === "setLineDash" && op[1].length === 2),
  );
  assert.ok(surface.ops.some((op) => Array.isArray(op) && op[0] === "fill" && op[2] === "evenodd"));

  // Sanitizer handles out-of-range chain & gradient fields gracefully
  const { attachment: sanitized, warnings } = sanitizeDeclarativeAttachment({
    version: 1,
    id: "ai-tail",
    mount: "head.crown",
    slot: "head.behind",
    scene: {
      version: 1,
      nodes: [
        {
          id: "t1",
          geometry: {
            kind: "chain",
            root: [0, 0, 0],
            length: 9,
            segments: 20,
            width: [0.9, 0.04],
          },
          gradient: {
            kind: "conic",
            stops: [
              { offset: -0.2, color: "#f00" },
              { offset: 1.5, color: "#00f" },
            ],
          },
          attrs: { fill: "ink" },
        },
      ],
    },
  });
  assert.equal(sanitized.scene.nodes[0].geometry.segments, 8);
  assert.equal(sanitized.scene.nodes[0].geometry.length, 3);
  assert.equal(sanitized.scene.nodes[0].geometry.width[0], 0.6);
  assert.equal(sanitized.scene.nodes[0].gradient.kind, "linear");
  assert.ok(warnings.length > 0);
  assert.ok(buildAiAuthoringPrompt().includes("mixColor"));
  assert.ok(buildAiAuthoringPrompt().includes("'chain'"));
});

test("Upgraded Behavior easings, cubic-bezier, loop/pingpong, and multi-track BehaviorMixer blend cleanly", () => {
  // Easing curves sanity
  assert.equal(evaluateBehaviorEasing("linear", 0.25), 0.25);
  assert.equal(evaluateBehaviorEasing("step", 0.99), 0);
  assert.equal(evaluateBehaviorEasing("step", 1), 1);
  assert.ok(evaluateBehaviorEasing("easeOut", 0.5) > 0.7);
  assert.ok(evaluateBehaviorEasing("easeIn", 0.5) < 0.3);
  const bez = evaluateBehaviorEasing([0.22, 1, 0.36, 1], 0.5);
  assert.ok(bez > 0.75 && bez < 1);

  // Looping pingpong clip + additive secondary clip
  const bobClip = {
    version: 1,
    id: "bob-loop",
    duration: 1.0,
    priority: 10,
    loop: "pingpong",
    defaultEase: "linear",
    tracks: {
      lift: [
        { at: 0, value: 0 },
        { at: 1.0, value: 20 },
      ],
    },
  };
  const validatedBob = validateBehavior(bobClip, testRig);
  assert.equal(sampleBehavior(validatedBob, 0.5).lift, 10);
  assert.equal(sampleBehavior(validatedBob, 1.5).lift, 10); // pingpong descending!
  assert.equal(sampleBehavior(validatedBob, 2.0).lift, 0);

  const pulseClip = {
    version: 1,
    id: "pulse-add",
    duration: 0.8,
    priority: 20,
    blendMode: "additive",
    fadeIn: 0.2,
    fadeOut: 0.2,
    tracks: {
      lift: [
        { at: 0, value: 10 },
        { at: 0.8, value: 10, ease: [0.22, 1, 0.36, 1] },
      ],
    },
  };
  validateBehavior(pulseClip, testRig);

  const mixer = new BehaviorMixer();
  mixer.play(bobClip, 0, testRig, { id: "base", weight: 1 });
  mixer.play(pulseClip, 0, testRig, { id: "boost", blendMode: "additive", weight: 0.5 });

  // At t=0.4: bob is 8, pulse fadeIn is done -> +10 * 0.5 = +5 -> total 13
  const m1 = mixer.apply({ lift: 0 }, 0.4, testRig);
  assert.ok(Math.abs(m1.lift - 13) < 0.05, `expected ~13, got ${m1.lift}`);

  // Smooth weight ramp + stop fadeOut
  mixer.setWeight("base", 0.5, 0.4, 0.2);
  const m2 = mixer.apply({ lift: 0 }, 0.6, testRig);
  // At t=0.6: bob=12 * 0.5 = 6; pulse fadeOut starts at 0.6 -> env=0.5 -> +5 -> total 11
  assert.ok(Math.abs(m2.lift - 11) < 0.1, `expected ~11, got ${m2.lift}`);

  // Engine integration
  const engine = new PetEngine(testRig, presets[0]);
  const id = engine.playLayer(bobClip, 0.1, { id: "idle-bob", weight: 1 });
  assert.equal(id, "idle-bob");
  assert.equal(engine.getLayers(0.2).length, 1);
  const lifted = engine.sample(0.6);
  const neutral = new PetEngine(testRig, presets[0]).sample(0.6);
  assert.ok(lifted.bounds.y < neutral.bounds.y - 4);
  engine.stopLayer("idle-bob", 0.6, 0.2);
  assert.equal(engine.getLayers(0.9).length, 0);
});

test("PetEngine.snapshot() & restore() round-trip through JSON with bit-for-bit sampling determinism", () => {
  // 1. Full Bloub rig round-trip with mood, intent, signals, physics impulse, cues, and propState
  const engine = new PetEngine(bloubRig, doughSkin);
  engine.handle({ type: "mood", value: "happy" }, 0.2);
  engine.react("working", 0.4, 2.0);
  engine.setSignal("charge", 0.77);
  engine.impulse({ x: 1.2, y: -0.9, spin: 0.6, squash: 0.5 }, 0.6);
  engine.emitCue({ kind: "star", mount: "head.crown", count: 3 }, 0.7);
  engine.setPropState({ state: "active", intensity: 0.8, tempo: 1.5 }, 0.8);

  const parsed = JSON.parse(JSON.stringify(engine.snapshot()));
  const cloned = new PetEngine(bloubRig, doughSkin);
  cloned.restore(parsed);
  for (const t of [0.85, 1.05, 1.4, 2.1]) {
    assert.deepEqual(cloned.sample(t), engine.sample(t));
  }
  assert.equal(cloned.getSignal("charge"), 0.77);

  // 2. Multi-track BehaviorMixer snapshot/restore round-trip on channel-enabled rig
  const chanEngine = new PetEngine(testRig, presets[0]);
  chanEngine.playLayer(
    {
      version: 1,
      id: "layer-a",
      duration: 1.0,
      priority: 15,
      loop: true,
      tracks: {
        lift: [
          { at: 0, value: 0 },
          { at: 0.5, value: 18 },
          { at: 1.0, value: 0 },
        ],
      },
    },
    0.5,
  );
  const chanCloned = new PetEngine(testRig, presets[0]);
  chanCloned.restore(JSON.parse(JSON.stringify(chanEngine.snapshot())));
  assert.equal(chanCloned.getLayers(1.0).length, 1);
  assert.deepEqual(chanCloned.sample(1.0), chanEngine.sample(1.0));
  assert.deepEqual(chanCloned.sample(1.35), chanEngine.sample(1.35));
});

test("sampleTimeline, SpriteSheetAtlas metadata, and DOM-free Canvas hit-testing work end-to-end", () => {
  const engine = new PetEngine(bloubRig, doughSkin);
  engine.setSignal("custom.level", 0.25);

  const badge = defineDeclarativeAttachment({
    version: 1,
    id: "tap-prop",
    mount: "head.crown",
    slot: "head.overlay",
    hitArea: { x: 0, y: 0, radius: 0.4 },
    scene: {
      version: 1,
      nodes: [
        {
          id: "dot",
          geometry: { kind: "ellipse", cx: 0, cy: 0, rx: 0.25, ry: 0.25 },
          attrs: { fill: "ink" },
        },
      ],
    },
  });

  const beforeSnap = JSON.stringify(engine.snapshot());
  const samples = sampleTimeline(engine, {
    from: 0,
    duration: 0.5,
    fps: 12,
    attachments: [{ id: "p1", attachment: badge }],
    events: [
      { at: 0.1, event: { type: "mood", value: "happy" } },
      { at: 0.2, event: { type: "signal.set", name: "level", value: 0.9 } },
    ],
  });
  // preserveState defaults to true -> engine untouched!
  assert.equal(JSON.stringify(engine.snapshot()), beforeSnap);
  assert.equal(samples.length, 6);
  assert.equal(samples[0].durationMs, 83);
  assert.equal(samples[0].frame.customSignals?.level, 0.25);
  assert.equal(samples[4].frame.customSignals?.level, 0.9);

  // Sprite sheet + engine-neutral atlas JSON
  const sheet = renderSpriteSheet(
    samples.map((s) => s.frame),
    {
      cellWidth: 128,
      cellHeight: 128,
      columns: 3,
      fps: 12,
      name: "idle_loop",
      createSurface: (w, h) => createMockCanvasSurface(w, h),
    },
  );
  assert.equal(sheet.atlas.version, 1);
  assert.equal(sheet.atlas.meta.app, "mofli");
  assert.equal(sheet.atlas.meta.fps, 12);
  assert.deepEqual(sheet.atlas.meta.size, { w: 384, h: 256 });
  assert.equal(sheet.atlas.frames.length, 6);
  assert.equal(sheet.atlas.frames[0].name, "idle_loop_0000");
  assert.deepEqual(sheet.atlas.frames[3].frame, { x: 0, y: 128, w: 128, h: 128 });
  assert.ok(sheet.atlas.frames[0].mounts?.["head.crown"]);
  assert.ok(
    sheet.atlas.frames[0].mounts["head.crown"].x > 0 &&
      sheet.atlas.frames[0].mounts["head.crown"].x < 128,
  );

  // DOM-free Canvas coordinate mapping & hit-testing
  const frame = samples[0].frame;
  const crown = getFrameMountPoint(frame, "head.crown");
  assert.ok(crown && Number.isFinite(crown.x) && Number.isFinite(crown.y));
  const canvasPt = viewBoxPointToCanvas(frame, crown.x, crown.y, 240, 240);
  const backPt = canvasPointToViewBox(frame, canvasPt.x, canvasPt.y, 240, 240);
  assert.ok(Math.abs(backPt.x - crown.x) < 1e-4 && Math.abs(backPt.y - crown.y) < 1e-4);

  // Center of body hits inside silhouette; far corner returns "outside"
  const centerHit = hitTestFrame(frame, 0, 0);
  assert.notEqual(centerHit.region, "outside");
  const outsideHit = hitTestFrame(frame, -999, -999);
  assert.equal(outsideHit.region, "outside");

  // Hitting directly on the crown prop triggers hitTestFrameAttachment
  const attHit = hitTestFrameAttachment(frame, crown.x, crown.y);
  assert.equal(attHit?.id, "p1");
  assert.equal(attHit?.type, "tap-prop");
  assert.equal(attHit?.mount, "head.crown");
});

test("bloubRig exposes lift/sway/tilt/squash channels cleanly for BehaviorMixer and built-in flexible chain accessories render cleanly", () => {
  // Neutral channels preserve bit-for-bit bloubRig baseline
  const baseEng = new PetEngine(bloubRig, doughSkin);
  const layeredEng = new PetEngine(bloubRig, doughSkin);
  assert.deepEqual(layeredEng.sample(0.4), baseEng.sample(0.4));

  // Play concurrent looping lift + tilt + squash layers on bloubRig!
  layeredEng.playLayer(
    {
      version: 1,
      id: "bloub-float",
      duration: 1.0,
      priority: 15,
      loop: "pingpong",
      blendMode: "additive",
      tracks: {
        lift: [
          { at: 0, value: 0 },
          { at: 1.0, value: 28 },
        ],
      },
    },
    0,
  );
  layeredEng.playLayer(
    {
      version: 1,
      id: "bloub-tilt",
      duration: 0.8,
      priority: 20,
      loop: "pingpong",
      blendMode: "additive",
      tracks: {
        tilt: [
          { at: 0, value: -14 },
          { at: 0.8, value: 14 },
        ],
      },
    },
    0,
  );
  const fBase = baseEng.sample(0.75);
  const fLayered = layeredEng.sample(0.75);
  assert.ok(
    fLayered.mounts["head.crown"].volume.origin.y <
      fBase.mounts["head.crown"].volume.origin.y - 8,
    "bloubRig lift layer moves body upward",
  );

  // Built-in pure-JSON chain + gradient + signal accessories compose cleanly on bloubRig
  layeredEng.setSignal("energy", 0.9);
  const composed = composeAttachments(
    layeredEng.sample(0.75),
    [
      { id: "kt", attachment: kitsuneTail },
      { id: "sa", attachment: signalAntenna },
    ],
    0.75,
  );
  assert.ok(composed.shapes.some((s) => s.id === "attachment-kt-tail-body" && s.paint?.fill));
  assert.ok(composed.shapes.some((s) => s.id === "attachment-sa-stalk"));
  const orb = composed.shapes.find((s) => s.id === "attachment-sa-orb");
  assert.ok(orb && String(orb.attrs.fill).startsWith("#"));

  const withRibbon = composeAttachments(
    baseEng.sample(0.4),
    [{ id: "fr", attachment: flowingRibbon }],
    0.4,
  );
  assert.ok(withRibbon.shapes.some((s) => s.id === "attachment-fr-tail-left"));
  assert.ok(withRibbon.shapes.some((s) => s.id === "attachment-fr-tail-right"));
});
