import { test } from "node:test";
import assert from "node:assert/strict";
import { PetEngine, blendFrames, validateSkin } from "@mofli/core";
import { bloubRig, defineBloubSkin } from "@mofli/grove/rigs/bloub";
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
