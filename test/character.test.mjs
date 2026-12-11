import { test } from "node:test";
import assert from "node:assert/strict";
import { PetEngine, blendFrames, composeAttachments, validateSkin } from "@mofli/core";
import { bloubRig, defineBloubSkin } from "@mofli/grove/rigs/bloub";
import {
  belly_patch,
  bow,
  forehead_crescent,
  hat,
  panda_face,
  round_glasses,
  soft_blush,
  tabby_stripes,
} from "@mofli/grove/accessories";
import { deskTablet, deskWorkstation, propCamera, propGuitar } from "@mofli/grove/desk";
import { doughSkin } from "@mofli/grove/skins/mofli-dough";
import { bloubSkin } from "@mofli/grove/skins/bloub";

const custom = defineBloubSkin({
  id: "test-wide",
  name: "Test configuration",
  rigConfig: { bodyWidth: 1.2, bodyHeight: 0.9, eyeSpacing: 22 },
});

test("skins own default geometry; swapping skins preserves runtime pose", () => {
  const e = new PetEngine(bloubRig, doughSkin, {
    rigConfig: { bodyWidth: 1.15 },
    pose: { state: 3, expression: 4 },
  });
  assert.equal(e.getRigConfig().bodyWidth, 1.15);
  const pose = e.getPose();
  e.setSkin(custom, 1);
  assert.equal(e.getRigConfig().bodyWidth, 1.2);
  assert.equal(e.getRigConfig().eyeSpacing, 22);
  assert.deepEqual(e.getPose(), pose);
  e.setRigConfig({ ...e.getRigConfig(), bodyWidth: 1.05 }, 2);
  assert.equal(e.getSkin().rigConfig.bodyWidth, 1.2);
  const exported = e.exportSkin();
  assert.equal(exported.rigConfig.bodyWidth, 1.05);
  assert.equal("pose" in exported, false);
  assert.equal("state" in exported.rigConfig, false);
  const restored = new PetEngine(
    bloubRig,
    JSON.parse(JSON.stringify(exported)),
  );
  assert.equal(restored.getRigConfig().bodyWidth, 1.05);
  assert.equal(restored.getPose().state, -1);
  exported.rigConfig.bodyWidth = 0.85;
  assert.equal(e.getRigConfig().bodyWidth, 1.05);
  e.setSkin(defineBloubSkin({ id: "plain", name: "Plain" }), 3);
  assert.equal(e.getRigConfig().bodyWidth, 1);
  assert.deepEqual(e.getPose(), pose);
});

test("skin defaults obey rig constraints and eye/body controls work even on Bloub default skin", () => {
  const e = new PetEngine(bloubRig, doughSkin);
  const before = e.getCharacter();
  for (const rigConfig of [
    { bodyWidth: 3 },
    { bodyHeight: 0.1 },
    { state: 1 },
    { expression: 2 },
    { unknown: 1 },
  ]) {
    assert.throws(() => validateSkin({ ...doughSkin, rigConfig }, bloubRig));
    assert.throws(() => e.setSkin({ ...doughSkin, rigConfig }, 1));
    assert.deepEqual(e.getCharacter(), before);
  }
  assert.throws(() => e.setSkin({ ...doughSkin, rigConfig: { shape: 0.5 } }, 1));
  assert.deepEqual(e.getCharacter(), before);
  assert.throws(() => validateSkin({ ...doughSkin, parameters: {} }, bloubRig));
  assert.equal("presets" in bloubRig, false);
  // Adjusting eyeWidth or bodyWidth on Bloub immediately updates geometry
  const baseFrame = new PetEngine(bloubRig, bloubSkin, { pose: { state: 0 } }).sample(1, true);
  const wideEyes = new PetEngine(bloubRig, bloubSkin, { rigConfig: { eyeWidth: 0.35 }, pose: { state: 0 } }).sample(1, true);
  const wideBody = new PetEngine(bloubRig, bloubSkin, { rigConfig: { bodyWidth: 1.25 }, pose: { state: 0 } }).sample(1, true);
  assert.notDeepEqual(baseFrame.resources[0].shapes, wideEyes.resources[0].shapes);
  assert.notEqual(baseFrame.shapes[0].attrs.d, wideBody.shapes[0].attrs.d);
});

test("body material variants emit declarative GPU surface descriptors, preserve default matte, blend, and round-trip", () => {
  const defaultFrame = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 } }).sample(1, true);
  assert.equal(defaultFrame.surface, undefined);
  const matteFrame = new PetEngine(
    bloubRig,
    { ...doughSkin, variants: { ...doughSkin.variants, material: "matte" } },
    { pose: { state: 0 } },
  ).sample(1, true);
  assert.deepEqual(matteFrame, defaultFrame);

  for (const material of ["fluffy", "felt", "velvet", "clay", "vinyl", "ceramic", "paper"]) {
    const skin = {
      ...doughSkin,
      colors: { body: "#a87654", paper: "#f9f9f6" },
      variants: { ...doughSkin.variants, material },
    };
    const engine = new PetEngine(bloubRig, skin, { pose: { state: 0 } });
    const frame = engine.sample(1, true);
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(frame)), `${material} stays finite`);
    assert.equal(frame.surface?.kind, material);
    assert.equal(frame.surface?.replaceShapeId, "ink-body");
    assert.equal(frame.surface?.paperShapeId, "paper-body");
    assert.equal(frame.surface?.contour.length, 64);
    assert.ok(frame.surface.radii.x > 20 && frame.surface.radii.y > 20);
    // Verify orthonormal head basis matches eye gaze direction (looking right => forward.x > 0)
    const turned = new PetEngine(bloubRig, skin, {
      rigConfig: { customFace: 1, faceYaw: 18, facePitch: 12, faceRoll: 10 },
      pose: { state: 0 },
    }).sample(1, true);
    const { right, down, forward } = turned.surface.basis;
    assert.ok(forward[0] > 0.2, `${material} looking right shifts forward.x positive`);
    assert.ok(forward[1] < -0.1, `${material} looking up shifts forward.y negative`);
    const dotFR = forward[0] * right[0] + forward[1] * right[1] + forward[2] * right[2];
    const dotFD = forward[0] * down[0] + forward[1] * down[1] + forward[2] * down[2];
    assert.ok(Math.abs(dotFR) < 1e-4 && Math.abs(dotFD) < 1e-4, `${material} basis is orthonormal`);
    assert.ok(frame.shapes.some((s) => s.id === "surface-eye-0"), `${material} emits crisp eye overlays`);
    assert.equal(engine.exportSkin().variants.material, material);

    // Blending two frames with same surface kind interpolates contour & colors smoothly
    const nextFrame = engine.sample(1.4, false);
    const mid = blendFrames(frame, nextFrame, 0.5);
    assert.equal(mid.surface?.kind, material);
    assert.equal(mid.surface?.contour.length, 64);
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(mid)));
  }
  assert.throws(() =>
    validateSkin({ ...doughSkin, variants: { ...doughSkin.variants, material: "invalid" } }, bloubRig),
  );
});

test("body surface slot masks stackable pattern accessories and exposes decalMaskId for tactile GPU materials", () => {
  assert.equal("pattern" in (bloubRig.variants ?? {}), false);
  const matteBase = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 } }).sample(1, true);
  assert.equal(matteBase.slotMasks?.["body.surface"], "face-mask");
  assert.equal(matteBase.slots?.["body.surface"], matteBase.shapes.findIndex((s) => s.id === "ink-body") + 1);

  const stacked = composeAttachments(
    matteBase,
    [
      { id: "belly", attachment: belly_patch, color: "#db6795" },
      { id: "blush", attachment: soft_blush },
      { id: "moon", attachment: forehead_crescent, color: "#4492d6" },
    ],
    1,
  );
  const bellyShape = stacked.shapes.find((s) => s.id === "attachment-belly-belly");
  const moonShape = stacked.shapes.find((s) => s.id === "attachment-moon-crescent");
  assert.equal(bellyShape?.mask, "face-mask");
  assert.equal(bellyShape?.attrs.fill, "#db6795");
  assert.equal(moonShape?.mask, "face-mask");
  assert.equal(moonShape?.attrs.fill, "#4492d6");

  // Panda eye patches accept custom accent color while keeping warm cream face mask
  const pandaFrame = composeAttachments(
    matteBase,
    [{ id: "panda", attachment: panda_face, color: "#db6795" }],
    1,
  );
  const pandaFace = pandaFrame.shapes.find((s) => s.id === "attachment-panda-face");
  const pandaEye = pandaFrame.shapes.find((s) => s.id === "attachment-panda-eye-l");
  assert.equal(pandaFace?.mask, "face-mask");
  assert.notEqual(pandaFace?.attrs.fill, "#db6795");
  assert.equal(pandaEye?.attrs.fill, "#db6795");

  // Tactile GPU surfaces expose decalMaskId so svg.ts routes face-masked attachment decals into the shader
  const fluffyBase = new PetEngine(
    bloubRig,
    { ...doughSkin, variants: { ...doughSkin.variants, material: "fluffy" } },
    { pose: { state: 0 } },
  ).sample(1, true);
  assert.equal(fluffyBase.surface?.decalMaskId, "face-mask");
});

test("composeAttachments enforces 3D depth order across desk props, body, head accessories, held props, and paws", () => {
  const matteWithPaws = new PetEngine(
    bloubRig,
    { ...doughSkin, variants: { ...doughSkin.variants, hands: "paws" } },
    { pose: { state: 0 } },
  ).sample(1, true);
  // In matte mode with solid eyes, body.surface, head.overlay, and stage.under-hands share an insertion index
  // and must be ordered strictly by canonical slot rank: body.surface < head.overlay < stage.under-hands.
  assert.equal(
    matteWithPaws.slots?.["body.surface"],
    matteWithPaws.slots?.["head.overlay"],
  );
  assert.equal(
    matteWithPaws.slots?.["head.overlay"],
    matteWithPaws.slots?.["stage.under-hands"],
  );

  // 1. Held/raised foreground props (guitar, camera) occlude body AND worn accessories (hat/bow/glasses),
  // while front paws remain above held props.
  const composedHeld = composeAttachments(
    matteWithPaws,
    [
      { id: "hat", attachment: hat },
      { id: "bow", attachment: bow },
      { id: "glasses", attachment: round_glasses },
      { id: "guitar", attachment: propGuitar },
      { id: "blush", attachment: soft_blush },
      { id: "tabby", attachment: tabby_stripes },
    ],
    1,
  );
  const idx = (frame, prefix) => frame.shapes.findIndex((s) => s.id.startsWith(prefix));
  const lastIdx = (frame, prefix) =>
    frame.shapes.reduce((acc, s, i) => (s.id.startsWith(prefix) ? i : acc), -1);

  assert.ok(lastIdx(composedHeld, "attachment-tabby-") < idx(composedHeld, "attachment-blush-"), "body.pattern must render under cheek surface accents");
  assert.ok(lastIdx(composedHeld, "attachment-blush-") < idx(composedHeld, "attachment-bow-"), "body.surface must render under head.overlay accessories");
  assert.ok(lastIdx(composedHeld, "attachment-bow-") < idx(composedHeld, "attachment-guitar-"), "held guitar must occlude body-worn bowtie/scarf accessories");
  assert.ok(lastIdx(composedHeld, "attachment-glasses-") < idx(composedHeld, "attachment-guitar-"), "held props must render above head.overlay accessories");
  assert.ok(lastIdx(composedHeld, "attachment-guitar-") < idx(composedHeld, "limb-left-paw"), "front paws must render in front of held guitar");

  // Raised camera also cleanly occludes glasses, bowtie, and body
  const composedCam = composeAttachments(
    matteWithPaws,
    [
      { id: "glasses", attachment: round_glasses },
      { id: "bow", attachment: bow },
      { id: "cam", attachment: propCamera },
    ],
    1,
  );
  assert.ok(lastIdx(composedCam, "attachment-glasses-") < idx(composedCam, "attachment-cam-"), "camera must occlude worn glasses");
  assert.ok(lastIdx(composedCam, "attachment-bow-") < idx(composedCam, "attachment-cam-"), "camera must occlude worn bowtie");
  assert.ok(lastIdx(composedCam, "attachment-cam-") < idx(composedCam, "limb-left-paw"), "paws hold camera from front");

  // 2. Flat desktop props (keyboard/mouse & tablet board) sit in stage.desk UNDER body and worn accessories,
  // while the tablet's held stylus stays above body/accessories and under the gripping paw.
  const composedDesk = composeAttachments(
    matteWithPaws,
    [
      { id: "bow", attachment: bow },
      { id: "kb", attachment: deskWorkstation },
    ],
    1,
  );
  assert.ok(lastIdx(composedDesk, "attachment-kb-") < idx(composedDesk, "paper-body"), "mechanical keyboard/mouse sits beneath pet body on stage.desk");
  assert.ok(idx(composedDesk, "paper-body") < idx(composedDesk, "attachment-bow-"), "bowtie sits in front of body and desk");

  const composedTablet = composeAttachments(
    matteWithPaws,
    [
      { id: "bow", attachment: bow },
      { id: "tb", attachment: deskTablet },
    ],
    1,
  );
  assert.ok(idx(composedTablet, "attachment-tb-tb-body") < idx(composedTablet, "paper-body"), "drawing tablet board sits beneath pet body on stage.desk");
  assert.ok(idx(composedTablet, "attachment-bow-") < idx(composedTablet, "attachment-tb-tb-pen-body"), "tablet stylus sits above collar accessories");
  assert.ok(idx(composedTablet, "attachment-tb-tb-pen-body") < idx(composedTablet, "limb-right-paw"), "right paw grips over tablet stylus");
});
