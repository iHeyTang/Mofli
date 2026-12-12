import test from "node:test";
import assert from "node:assert/strict";
import {
  PetEngine,
  PetRegistry,
  WardrobeController,
  buildAiAuthoringPrompt,
  composeAttachments,
  defineDeclarativeAttachment,
  MOFLI_JSON_SCHEMAS,
  sanitizeCreatureBundle,
  validateDeclarativeAttachment,
} from "@mofli/core";
import {
  bloubRig,
  bloubSkin,
  customEyes,
  customEyesData,
  defineBloubSkin,
  doughSkin,
  eyesButton,
  eyesCat,
  eyesKaomoji,
  eyesSparkle,
  eyesStar,
  eyesVisor,
  grovePack,
  parts,
} from "@mofli/grove";

const roundGlasses = parts.find((p) => p.attachment.id === "round-glasses").attachment;

test("face.eyes mount and slot coexist with head.eyes glasses and preserve strict layer order", () => {
  const engine = new PetEngine(bloubRig, doughSkin);
  const base = engine.sample(0.25);

  assert.ok(base.mounts?.["face.eyes"], "Bloub exposes face.eyes mount");
  assert.ok(base.mounts?.["face.eyes"]?.members?.left, "face.eyes exposes left tangent frame");
  assert.ok(base.mounts?.["face.eyes"]?.members?.right, "face.eyes exposes right tangent frame");
  assert.equal(base.slotMasks?.["face.eyes"], "body-clip");
  assert.ok(
    (base.slots?.["body.surface"] ?? -1) <= (base.slots?.["face.eyes"] ?? -1) &&
      (base.slots?.["face.eyes"] ?? -1) <= (base.slots?.["head.overlay"] ?? -1),
    "face.eyes slot sits between body.surface and head.overlay",
  );

  // Wear custom eyes AND round glasses simultaneously without mount collision!
  const composed = composeAttachments(
    base,
    [
      { id: "eyes", attachment: eyesSparkle },
      { id: "glasses", attachment: roundGlasses },
    ],
    0.25,
  );
  const eyeIdx = composed.shapes.findIndex((s) => s.id.startsWith("attachment-eyes-"));
  const glassIdx = composed.shapes.findIndex((s) => s.id.startsWith("attachment-glasses-"));
  assert.ok(eyeIdx >= 0 && glassIdx >= 0, "both custom eyes and glasses render");
  assert.ok(eyeIdx < glassIdx, "custom eyes render behind glasses");
});

test("replacesEyes cleanly strips native SVG eye cutouts, pupils, and WebGL2 surface.eyes, and variants.eyes=none works standalone", () => {
  const fluffySocketSkin = defineBloubSkin({
    id: "fluffy-socket-test",
    name: "Fluffy Socket",
    colors: { body: "#556ec7", paper: "#f8fafc" },
    variants: { eyes: "socket", material: "fluffy" },
  });
  const engine = new PetEngine(bloubRig, fluffySocketSkin);
  const raw = engine.sample(0.3);
  const rawMask = raw.resources?.find((r) => r.id === "face-mask");
  assert.ok(rawMask && rawMask.kind === "mask");
  assert.ok(rawMask.shapes.some((s) => s.id === "eye-0"), "native eye-0 exists before custom eyes");
  assert.ok(raw.shapes.some((s) => s.id === "pupil-0"), "native pupil-0 exists before custom eyes");
  assert.ok((raw.surface?.eyes.length ?? 0) > 0, "WebGL2 surface.eyes populated before custom eyes");

  const withCustom = composeAttachments(raw, [{ id: "eyes", attachment: eyesSparkle }], 0.3);
  const nextMask = withCustom.resources?.find((r) => r.id === "face-mask");
  assert.ok(nextMask && nextMask.kind === "mask");
  assert.equal(nextMask.shapes.some((s) => s.id.startsWith("eye-")), false, "native eye cutouts stripped");
  assert.equal(withCustom.shapes.some((s) => s.id.startsWith("pupil-")), false, "native pupils stripped");
  assert.equal(withCustom.shapes.some((s) => s.id.startsWith("surface-eye-")), false, "surface eye overlays stripped");
  assert.equal(withCustom.surface?.eyes.length, 0, "WebGL2 surface.eyes cleared");

  // All custom eye shapes opt out of GPU fur shading and use body-clip mask
  const customShapes = withCustom.shapes.filter((s) => s.id.startsWith("attachment-eyes-"));
  assert.ok(customShapes.length >= 10);
  for (const s of customShapes) {
    assert.equal(s.surface, "none", `${s.id} stays crisp vector above GPU surface`);
    assert.equal(s.mask, "body-clip", `${s.id} clips cleanly to body silhouette`);
  }

  // Standalone variants.eyes = "none" hides native eyes without any attachment
  const facelessSkin = defineBloubSkin({
    id: "faceless-test",
    name: "Faceless",
    colors: { body: "#20231f", paper: "#fafafa" },
    variants: { eyes: "none", material: "fluffy" },
  });
  const faceless = new PetEngine(bloubRig, facelessSkin).sample(0.3);
  const facelessMask = faceless.resources?.find((r) => r.id === "face-mask");
  assert.ok(facelessMask && facelessMask.kind === "mask");
  assert.equal(facelessMask.shapes.some((s) => s.id.startsWith("eye-")), false);
  assert.equal(faceless.surface?.eyes.length, 0);
});

test("clipTo generates isolated <clipPath> resources, autoBlink=clip preserves interior proportions, and mirrorX=false keeps directional speculars uniform", () => {
  const engine = new PetEngine(bloubRig, doughSkin);
  const openBase = engine.sample(0.3);
  const openFrame = composeAttachments(openBase, [{ id: "sp", attachment: eyesSparkle }], 0.3);

  const clips = (openFrame.resources ?? []).filter((r) => r.kind === "clipPath");
  assert.ok(clips.some((c) => c.id === "attachment-sp-clip-sclera-left"));
  assert.ok(clips.some((c) => c.id === "attachment-sp-clip-sclera-right"));

  const irisL = openFrame.shapes.find((s) => s.id === "attachment-sp-iris-left");
  const irisR = openFrame.shapes.find((s) => s.id === "attachment-sp-iris-right");
  assert.equal(irisL?.clipPath, "attachment-sp-clip-sclera-left");
  assert.equal(irisR?.clipPath, "attachment-sp-clip-sclera-right");

  // Check mirrorX: false on shine-main keeps specular left of iris center on BOTH eyes
  const centerX = (d) => {
    const nums = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
    let minX = Infinity, maxX = -Infinity;
    for (let i = 0; i + 1 < nums.length; i += 2) {
      if (nums[i] < minX) minX = nums[i];
      if (nums[i] > maxX) maxX = nums[i];
    }
    return (minX + maxX) / 2;
  };
  const spanY = (d) => {
    const nums = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i + 1 < nums.length; i += 2) {
      if (nums[i + 1] < minY) minY = nums[i + 1];
      if (nums[i + 1] > maxY) maxY = nums[i + 1];
    }
    return maxY - minY;
  };

  const shineL = openFrame.shapes.find((s) => s.id === "attachment-sp-shine-main-left");
  const shineR = openFrame.shapes.find((s) => s.id === "attachment-sp-shine-main-right");
  assert.ok(centerX(String(shineL.attrs.d)) < centerX(String(irisL.attrs.d)), "left specular sits top-left");
  assert.ok(centerX(String(shineR.attrs.d)) < centerX(String(irisR.attrs.d)), "right specular also sits top-left (mirrorX: false)");

  // Under partial blink (openLeft = 0.25), sclera squashes vertically while clipped iris stays undistorted!
  const blinkingBase = {
    ...openBase,
    face: { ...openBase.face, openLeft: 0.25, openRight: 1 },
  };
  const blinkFrame = composeAttachments(blinkingBase, [{ id: "sp", attachment: eyesSparkle }], 0.3);
  const scleraOpenH = spanY(String(openFrame.shapes.find((s) => s.id === "attachment-sp-sclera-left").attrs.d));
  const scleraBlinkH = spanY(String(blinkFrame.shapes.find((s) => s.id === "attachment-sp-sclera-left").attrs.d));
  const irisOpenH = spanY(String(irisL.attrs.d));
  const irisBlinkH = spanY(String(blinkFrame.shapes.find((s) => s.id === "attachment-sp-iris-left").attrs.d));
  assert.ok(scleraBlinkH < scleraOpenH * 0.45, "sclera opening closes smoothly during blink");
  assert.ok(Math.abs(irisBlinkH - irisOpenH) < 1.5, "clipped iris stays circular (undistorted) under autoBlink: clip");
});

test("All 6 Grove pure-JSON custom eyes cover diverse topologies (full-face visor, kaomoji moods, button, star, cat, sparkle) and defaultColor contrast", () => {
  assert.equal(customEyes.length, 6);
  assert.equal(customEyesData.length, 6);

  const darkEngine = new PetEngine(bloubRig, doughSkin);
  const lightSkin = defineBloubSkin({
    id: "light-onigiri-eye-test",
    name: "Light Onigiri",
    colors: { body: "#ebe7dc", paper: "#1f2320" },
  });
  const lightEngine = new PetEngine(bloubRig, lightSkin);

  // Check kaomoji and button automatically flip contrast between dark and light bodies via defaultColor: "paper"
  const darkButton = composeAttachments(darkEngine.sample(0.2), [{ id: "btn", attachment: eyesButton }], 0.2);
  const lightButton = composeAttachments(lightEngine.sample(0.2), [{ id: "btn", attachment: eyesButton }], 0.2);
  assert.equal(darkButton.shapes.find((s) => s.id === "attachment-btn-disc-left")?.attrs.fill, doughSkin.colors.paper);
  assert.equal(lightButton.shapes.find((s) => s.id === "attachment-btn-disc-left")?.attrs.fill, "#1f2320");
  // User color override still works seamlessly
  const redButton = composeAttachments(darkEngine.sample(0.2), [{ id: "btn", attachment: eyesButton, color: "#d85c5c" }], 0.2);
  assert.equal(redButton.shapes.find((s) => s.id === "attachment-btn-disc-left")?.attrs.fill, "#d85c5c");

  // Full-face curved cyber visor switches LED glyphs across moods while clipped to screen
  const angryEngine = new PetEngine(bloubRig, doughSkin, { pose: { expression: 6 } }); // angry
  const happyEngine = new PetEngine(bloubRig, doughSkin, { pose: { expression: 4 } }); // happy
  const loveEngine = new PetEngine(bloubRig, doughSkin, { pose: { expression: 17 } }); // love
  const sleepyEngine = new PetEngine(bloubRig, doughSkin, { pose: { expression: 15 } }); // sleepy

  const vAngry = composeAttachments(angryEngine.sample(0.2), [{ id: "v", attachment: eyesVisor }], 0.2);
  assert.equal(vAngry.face?.mood, "angry");
  assert.ok(vAngry.shapes.some((s) => s.id === "attachment-v-led-angry-l" && s.clipPath === "attachment-v-clip-screen"));
  assert.equal(vAngry.shapes.some((s) => s.id === "attachment-v-led-left"), false);

  const vLove = composeAttachments(loveEngine.sample(0.2), [{ id: "v", attachment: eyesVisor }], 0.2);
  assert.equal(vLove.face?.mood, "love");
  assert.ok(vLove.shapes.some((s) => s.id === "attachment-v-led-love-l"));

  // Kaomoji line eyes switch across moods cleanly
  const kHappy = composeAttachments(happyEngine.sample(0.2), [{ id: "k", attachment: eyesKaomoji }], 0.2);
  assert.ok(kHappy.shapes.some((s) => s.id === "attachment-k-happy-left"));
  const kSleepy = composeAttachments(sleepyEngine.sample(0.2), [{ id: "k", attachment: eyesKaomoji }], 0.2);
  assert.ok(kSleepy.shapes.some((s) => s.id === "attachment-k-sleepy-left"));

  // Cat and star eyes render finite shapes cleanly
  for (const eyeAtt of [eyesCat, eyesStar]) {
    const f = composeAttachments(darkEngine.sample(0.4), [{ id: "e", attachment: eyeAtt }], 0.4);
    assert.ok(f.shapes.some((s) => s.id.startsWith("attachment-e-")));
  }
});

test("Programmatic TypeScript Attachment receives live ctx.face telemetry and ctx.defineClipPath, and WardrobeController preserves clipPaths on exit", () => {
  let observedFace;
  const proceduralCyclops = {
    id: "ts-cyclops",
    mount: "face.eyes",
    slot: "face.eyes",
    volume: true,
    replacesEyes: true,
    sample(ctx) {
      observedFace = ctx.face;
      const p = ctx.project([0, 0, 0]);
      const cid = ctx.defineClipPath?.("orb", [
        { id: "c", kind: "ellipse", attrs: { cx: p.x, cy: p.y, rx: 24, ry: 24, fill: "#ffffff" } },
      ]);
      return [
        { id: "bg", kind: "ellipse", attrs: { cx: p.x, cy: p.y, rx: 24, ry: 24, fill: "paper" } },
        {
          id: "iris",
          kind: "ellipse",
          clipPath: cid,
          attrs: { cx: p.x + (ctx.face?.lookX ?? 0) * 8, cy: p.y, rx: 10, ry: 10, fill: "#38bdf8" },
        },
      ];
    },
  };

  const engine = new PetEngine(bloubRig, doughSkin);
  engine.handle({ type: "attention", value: 1 }, 0.1);
  engine.handle({ type: "look", value: { x: 0.9, y: 0 } }, 0.1);
  const frame = engine.sample(0.5);
  const composed = composeAttachments(frame, [{ id: "cyc", attachment: proceduralCyclops }], 0.5);
  assert.ok(observedFace, "programmatic Attachment receives ctx.face");
  assert.ok(observedFace.lookX > 0.2, "ctx.face.lookX reflects live pointer gaze");
  assert.ok(composed.resources?.some((r) => r.id === "attachment-cyc-clip-orb" && r.kind === "clipPath"));

  // WardrobeController swap from eyesSparkle -> eyesCat keeps exiting clipPath & paint gradients valid in resources
  const wc = new WardrobeController([{ id: "e1", attachment: eyesSparkle }]);
  wc.wear({ id: "e2", attachment: eyesCat }, 1.0, { style: "fade", duration: 0.3 });
  const midSwap = wc.compose(frame, 1.08);
  const clipIds = new Set((midSwap.resources ?? []).filter((r) => r.kind === "clipPath").map((r) => r.id));
  const paintIds = new Set(
    (midSwap.resources ?? [])
      .filter((r) => r.kind === "linearGradient" || r.kind === "radialGradient" || r.kind === "pattern")
      .map((r) => r.id),
  );
  for (const s of midSwap.shapes) {
    if (s.clipPath) {
      assert.ok(clipIds.has(s.clipPath), `clipPath ${s.clipPath} must exist during wardrobe exit transition`);
    }
    for (const pid of Object.values(s.paint ?? {})) {
      assert.ok(paintIds.has(pid), `paint resource ${pid} must exist during wardrobe exit transition`);
    }
  }
});

test("Validation rejects invalid clipTo references, and AI CreatureBundle with inline custom eyes + glasses sanitizes and resolves end-to-end", () => {
  // Reject forward/unknown clipTo reference
  assert.throws(() =>
    validateDeclarativeAttachment({
      version: 1,
      id: "bad-clip",
      mount: "face.eyes",
      slot: "face.eyes",
      scene: {
        version: 1,
        nodes: [
          { id: "pupil", clipTo: "sclera", geometry: { kind: "ellipse", cx: 0, cy: 0, rx: 0.05, ry: 0.05 }, attrs: { fill: "#000000" } },
          { id: "sclera", geometry: { kind: "ellipse", cx: 0, cy: 0, rx: 0.12, ry: 0.12 }, attrs: { fill: "#ffffff" } },
        ],
      },
    }),
  );

  // Full pure-JSON AI CreatureBundle with custom cyclops eye (autoBlink: "clip" curtain!) + glasses
  const cyclopsData = {
    version: 1,
    id: "ai-cyclops-eye",
    name: "AI Cyclops Eye",
    mount: "face.eyes",
    slot: "face.eyes",
    defaultColor: "#a855f7",
    replacesEyes: true,
    eyeRig: { autoBlink: "clip", autoScale: false, autoTilt: false },
    scene: {
      version: 1,
      nodes: [
        { id: "white", geometry: { kind: "ellipse", cx: 0, cy: 0, rx: 0.24, ry: 0.24 }, attrs: { fill: "#ffffff", stroke: "#181a1f", "stroke-width": 0.03 } },
        { id: "iris", role: "pupil", clipTo: "white", geometry: { kind: "ellipse", cx: 0, cy: 0, rx: 0.13, ry: 0.13 }, attrs: { fill: "accent" } },
        { id: "glint", role: "pupil", clipTo: "white", geometry: { kind: "ellipse", cx: -0.05, cy: -0.05, rx: 0.04, ry: 0.04 }, attrs: { fill: "#ffffff" } },
      ],
    },
  };
  const bundle = {
    version: 1,
    config: {
      version: 1,
      skin: {
        version: 1,
        id: "ai-cyclops-buddy",
        name: "Cyclops Buddy",
        rig: "bloub-reference",
        colors: { body: "#3caea6", paper: "#f8fafc" },
        variants: { material: "clay" },
        design: { version: 1, motion: "mellow", shapeSpec: { base: "cloud" } },
      },
      rigConfig: {},
      pose: {},
      attachments: [
        { id: "eye", type: "ai-cyclops-eye", version: 1 },
        { id: "gl", type: "round-glasses", version: 1 },
      ],
    },
    attachments: [cyclopsData],
  };

  const reg = new PetRegistry().registerPacks(grovePack);
  const { bundle: clean } = sanitizeCreatureBundle(bundle, reg);
  const resolved = reg.resolveBundle(clean, { register: true, replace: true });
  const pet = reg.create(resolved.config);
  const sampled = pet.sample(0.35);
  assert.ok(sampled.shapes.some((s) => s.id === "attachment-eye-iris" && s.clipPath === "attachment-eye-clip-white"));
  assert.ok(sampled.shapes.some((s) => s.id.startsWith("attachment-gl-")));
  assert.equal(sampled.surface?.eyes.length, 0);

  // Verify schema & AI prompt advertise custom eyes protocol
  assert.ok(MOFLI_JSON_SCHEMAS.faceMoods.includes("angry"));
  assert.ok(MOFLI_JSON_SCHEMAS.runtimeSignals.includes("eye.open"));
  const prompt = buildAiAuthoringPrompt(reg);
  assert.match(prompt, /face\.eyes/);
  assert.match(prompt, /clipTo/);
  assert.match(prompt, /autoBlink/);
  assert.match(prompt, /mirrorX/);
});
