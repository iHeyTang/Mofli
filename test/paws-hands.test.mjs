import test from "node:test";
import assert from "node:assert/strict";
import { PetEngine, PetRegistry, composeAttachments } from "@mofli/core";
import {
  grovePack,
  bloubRig,
  bloubSkin,
  doughSkin,
  beanSkin,
  stoneSkin,
  defineBloubSkin,
  parts,
} from "@mofli/grove";
import { BODY_MATERIALS, bloubStates } from "@mofli/grove/rigs/bloub";

test("toggleable paws hands mount defaults off and enables cleanly on all base skins", () => {
  for (const skin of [doughSkin, beanSkin, stoneSkin, bloubSkin]) {
    const offFrame = new PetEngine(bloubRig, skin, { pose: { state: 0 } }).sample(0.6);
    assert.equal(
      offFrame.shapes.some((s) => s.id === "limb-left-paw"),
      false,
      `${skin.id} should default to hands=none`,
    );

    const onSkin = {
      ...skin,
      variants: { ...(skin.variants ?? {}), hands: "paws" },
    };
    const onFrame = new PetEngine(bloubRig, onSkin, {
      pose: { state: 0 },
      rigConfig: { pawSize: 1.1 },
    }).sample(0.6);
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(onFrame)));
    assert.ok(onFrame.shapes.some((s) => s.id === "limb-left-paw"));
    assert.ok(onFrame.shapes.some((s) => s.id === "limb-right-paw"));
    assert.ok(onFrame.shapes.some((s) => s.id === "limb-left-paw-halo"));
    assert.ok(onFrame.shapes.some((s) => s.id === "limb-right-paw-halo"));
  }

  assert.throws(() =>
    defineBloubSkin({ id: "bad-hands", name: "Bad", variants: { hands: "claws" } }),
  );
  assert.throws(() =>
    defineBloubSkin({ id: "bad-paw-size", name: "Bad", rigConfig: { pawSize: 5 } }),
  );
});

test("paws hands animate across actions, hide on symbol states, and stay independent of accessories", () => {
  const pawSkin = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
  };
  const keyTapIdx = bloubStates.find((s) => s.id === "key-tap").index;
  const victoryIdx = bloubStates.find((s) => s.id === "victory-hop").index;
  const symbolIdx = bloubStates.find((s) => s.id === "play").index;

  const typing = new PetEngine(bloubRig, pawSkin, { pose: { state: keyTapIdx } });
  const t1 = typing.sample(0.2).shapes.find((s) => s.id === "limb-left-paw");
  const t2 = typing.sample(0.45).shapes.find((s) => s.id === "limb-left-paw");
  assert.ok(t1 && t2);
  assert.notDeepEqual(t1.transform, t2.transform, "paws should animate during key-tap");

  const cheering = new PetEngine(bloubRig, pawSkin, { pose: { state: victoryIdx } });
  const cheerPaw = cheering.sample(0.5).shapes.find((s) => s.id === "limb-right-paw");
  assert.ok(cheerPaw && cheerPaw.transform[5] < 10, "paws should lift during victory-hop");

  // Symbol states hide head/body paws cleanly
  const symbol = new PetEngine(bloubRig, pawSkin, { pose: { state: symbolIdx } });
  const symFrame = symbol.sample(1.5, true);
  assert.equal(
    symFrame.shapes.some((s) => s.id === "limb-left-paw"),
    false,
    "paws should hide during non-character symbol states",
  );

  // Independent of accessories: wearing or removing accessories preserves paws, and all 7 WebGL2 materials work
  for (const material of BODY_MATERIALS) {
    const matSkin = {
      ...pawSkin,
      variants: { ...pawSkin.variants, material },
    };
    const base = new PetEngine(bloubRig, matSkin, { pose: { state: 0 } }).sample(0.7);
    assert.ok(base.shapes.some((s) => s.id === "limb-left-paw"));
    if (material !== "matte") assert.equal(base.surface?.kind, material);
    const composed = composeAttachments(
      base,
      [
        { id: "belly-patch", attachment: parts.find((p) => p.attachment.id === "belly-patch").attachment },
        { id: "beret", attachment: parts.find((p) => p.attachment.id === "beret").attachment },
        { id: "scarf", attachment: parts.find((p) => p.attachment.id === "scarf").attachment },
      ],
      0.7,
    );
    assert.ok(composed.shapes.some((s) => s.id === "limb-left-paw"));
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(composed)));
  }

  // Roundtrip serialization through PetRegistry keeps hands variant even with zero attachments
  const registry = new PetRegistry().registerPacks(grovePack);
  const pet = registry.create({
    version: 1,
    skin: pawSkin,
    rigConfig: { pawSize: 1.18 },
    pose: { state: 0 },
    attachments: [],
  });
  const exported = pet.exportConfig();
  assert.equal(exported.skin.variants.hands, "paws");
  assert.equal(exported.rigConfig.pawSize, 1.18);
  assert.equal(exported.attachments.length, 0);
});

test("paws hands follow 3D spherical perspective (yaw/pitch/roll position and near/far scaling)", () => {
  const pawSkin = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
  };
  const center = new PetEngine(bloubRig, pawSkin, {
    pose: { state: 0 },
    rigConfig: { customFace: 1, faceYaw: 0, facePitch: 0, faceRoll: 0 },
  }).sample(0.5, true);
  const turnRight = new PetEngine(bloubRig, pawSkin, {
    pose: { state: 0 },
    rigConfig: { customFace: 1, faceYaw: 20, facePitch: 0, faceRoll: 0 },
  }).sample(0.5, true);
  const lookUp = new PetEngine(bloubRig, pawSkin, {
    pose: { state: 0 },
    rigConfig: { customFace: 1, faceYaw: 0, facePitch: 15, faceRoll: 0 },
  }).sample(0.5, true);

  const pawOf = (frame, side) =>
    frame.shapes.find((s) => s.id === `limb-${side}-paw`);
  const rxOf = (shape) => {
    const m = /^M\s+([-\d.]+)/.exec(shape.attrs.d);
    return Math.abs(Number(m[1]));
  };

  // Turning right (faceYaw=+20) orbits both paws rightward in 3D perspective
  const cL = pawOf(center, "left");
  const rL = pawOf(turnRight, "left");
  const rR = pawOf(turnRight, "right");
  assert.ok(rL.transform[4] > cL.transform[4] + 5, "left paw must shift right on positive yaw");
  // Nearer paw (left on positive yaw) projects slightly larger than farther paw (right)
  assert.ok(rxOf(rL) > rxOf(rR), `expected near paw (${rxOf(rL)}) > far paw (${rxOf(rR)})`);

  // Pitching up shifts front-lower paws vertically in 3D perspective
  const uL = pawOf(lookUp, "left");
  assert.ok(
    Math.abs(uL.transform[5] - cL.transform[5]) > 3,
    "paws must respond vertically to head pitch",
  );
});
