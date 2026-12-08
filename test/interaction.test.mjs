import { test } from "node:test";
import assert from "node:assert/strict";
import { PetEngine } from "@mofli/core";
import { bloubRig } from "@mofli/grove/rigs/bloub";
import { bloubSkin } from "@mofli/grove/skins/bloub";
import { doughSkin } from "@mofli/grove/skins/mofli-dough";
import { stoneSkin } from "@mofli/grove/skins/mofli-stone";
for (const skin of [bloubSkin, doughSkin, stoneSkin]) {
  test(`${bloubRig.id}/${skin.id}: gaze and transient click are rig-owned`, () => {
    const make = () =>
      new PetEngine(bloubRig, skin, { pose: { state: 0 }, transitionDuration: 0 });
    const baseline = make(),
      left = make(),
      right = make();
    left.handle({ type: "look", value: { x: -1, y: 0 } }, 0);
    right.handle({ type: "look", value: { x: 1, y: 0 } }, 0);
    const eye = (f) =>
      f.resources[0].shapes.find((s) => s.id === "eye-0").transform[4];
    assert.ok(eye(left.sample(1)) < eye(right.sample(1)));
    left.handle({ type: "hover", value: false }, 1);
    assert.deepEqual(left.sample(1.5), baseline.sample(1.5));
    const click = make();
    click.handle({ type: "tap" }, 0);
    assert.notDeepEqual(click.sample(0.45), baseline.sample(0.45));
    assert.deepEqual(click.sample(1.1), baseline.sample(1.1));
    assert.deepEqual(click.getPose(), baseline.getPose());
    assert.deepEqual(click.getSkin(), baseline.getSkin());
    const pressed = make();
    pressed.handle({ type: "press", value: true }, 0);
    assert.deepEqual(pressed.sample(0.5), baseline.sample(0.5));
    assert.deepEqual(pressed.sample(0.5, true), baseline.sample(0.5, true));
  });
}
