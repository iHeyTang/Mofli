import { test } from "node:test";
import assert from "node:assert/strict";
import { PetEngine, validateSkin } from "@mofli/core";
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
