import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PetEngine,
  PetRegistry,
  composeAttachments,
  headMountCapabilities,
  headMounts,
  resolveHandGuide,
} from "@mofli/core";
import { classifyKeyboardCode } from "@mofli/core/browser";
import {
  bloubRig,
  doughSkin,
  grovePack,
  deskPack,
  deskProps,
  DESK_PROP_THEMES,
  defineDeskSetup,
  defineDeskKeyboard,
  defineDeskMouse,
  defineDeskLaptop,
  defineDeskTablet,
  definePropGuitar,
  deskWorkstation,
  deskLaptop,
  deskTablet,
  propGuitar,
} from "@mofli/grove";

function pawCenter(frame, side) {
  const paw = frame.shapes.find((s) => s.id === `limb-${side}-paw`);
  assert.ok(paw?.transform, `missing limb-${side}-paw transform`);
  return { x: paw.transform[4], y: paw.transform[5] };
}

test("PetEngine input.key, input.pointer, and privacy events stay pure, deterministic, and privacy-safe", () => {
  const engine = new PetEngine(bloubRig, doughSkin, {
    pose: { state: 0 },
    idleDozeAfter: 10,
  });

  const idleFrame = engine.sample(0);
  assert.equal(idleFrame.input, undefined);

  engine.handle({ type: "input.key", hand: "left", pos: { x: -0.6, y: -0.2 }, pressed: true }, 1.0);
  engine.handle({ type: "input.key", hand: "right", pos: { x: 0.4, y: 0.1 }, pressed: true }, 1.1);
  engine.handle({ type: "input.key", hand: "left", pos: { x: -0.3, y: 0.1 }, pressed: true }, 1.2);
  engine.handle({ type: "input.key", hand: "right", pos: { x: 0.88, y: 0.1 }, accent: "confirm" }, 1.3);

  const a = engine.sample(1.34);
  const b = engine.sample(1.34);
  assert.deepEqual(a.input, b.input, "sampling at the same timestamp must be pure and deterministic");
  assert.ok(a.input?.active);
  assert.ok(a.input.typingEnergy > 0.3, `expected typingEnergy > 0.3, got ${a.input.typingEnergy}`);
  assert.ok(a.input.celebratePulse > 0.5, `expected confirm celebratePulse > 0.5, got ${a.input.celebratePulse}`);
  assert.ok(a.input.deskRecoil > 0.25);
  assert.equal(a.input.rightHand.mode, "key");
  assert.equal(a.input.lastKeyAccent, "confirm");

  // Privacy shield immediately drops key traces and ignores subsequent keystrokes
  engine.handle({ type: "privacy", active: true }, 1.5);
  engine.handle({ type: "input.key", hand: "left", pos: { x: -0.5, y: 0 }, accent: "confirm" }, 1.6);
  const shielded = engine.sample(1.8);
  assert.equal(shielded.input?.privacyActive, true);
  assert.ok((shielded.input?.privacy ?? 0) > 0.9);
  assert.equal(shielded.input?.typingEnergy, 0);
  assert.equal(shielded.input?.keyHighlight, 0);
  assert.equal(shielded.input?.lastKeyPos, undefined);
  assert.equal(shielded.input?.leftHand.mode, "privacy");
  assert.equal(shielded.input?.rightHand.mode, "privacy");

  // Unshielding + pointer movement wakes from idle and engages pointer mode on right hand
  engine.handle({ type: "privacy", active: false }, 2.0);
  engine.handle(
    { type: "input.pointer", point: { x: 0.7, y: -0.4 }, button: "left", pressed: true, scroll: 0.5 },
    16.0,
  );
  const ptrFrame = engine.sample(16.06);
  assert.ok(ptrFrame.input?.active);
  assert.equal(ptrFrame.input?.privacyActive, false);
  assert.equal(ptrFrame.input?.rightHand.mode, "pointer");
  assert.ok((ptrFrame.input?.pointerLeft ?? 0) > 0.8);
  assert.ok(Math.abs(ptrFrame.input?.scrollPulse ?? 0) > 0.2);
});

test("single character.prop mount stays level under head turns and sandwiches cleanly under 3D paws", () => {
  assert.ok("character.prop" in headMountCapabilities);
  assert.equal("stage.desk" in headMountCapabilities, false);
  assert.equal("stage.front" in headMountCapabilities, false);
  assert.ok("hand.left" in (bloubRig.mounts ?? {}));
  assert.ok("hand.right" in (bloubRig.mounts ?? {}));

  const mFlat = headMounts({
    center: { x: 0, y: 0 },
    radius: 90,
    top: 85,
    bottom: 84,
    visibility: 1,
    gaze: { yaw: 0, pitch: 0, roll: 0 },
  });
  const mTurned = headMounts({
    center: { x: 0, y: 0 },
    radius: 90,
    top: 85,
    bottom: 84,
    visibility: 1,
    gaze: { yaw: 32, pitch: -18, roll: 14 },
  });
  assert.deepEqual(mFlat["character.prop"]?.matrix, mTurned["character.prop"]?.matrix);

  // Sandwich Z-order across all 4 distinct interactive props: body/eyes < prop < 3D paws
  const skinWithPaws = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws", material: "fluffy" },
  };
  for (const entry of deskProps) {
    const prop = entry.attachment;
    const engine = new PetEngine(bloubRig, skinWithPaws, { pose: { state: 0 } });
    engine.setHandGuide(resolveHandGuide([{ id: "prop", attachment: prop }]));
    const base = engine.sample(1.0);
    assert.ok(base.mounts?.["hand.left"]);
    assert.ok(base.mounts?.["hand.right"]);

    const composed = composeAttachments(
      base,
      [{ id: "prop", attachment: prop }],
      1.0,
    );
    const bodyIdx = composed.shapes.findIndex((s) => s.id === "ink-body");
    const propIndices = composed.shapes
      .map((s, i) => (s.id.startsWith("attachment-prop-") ? i : -1))
      .filter((i) => i >= 0);
    const leftPawIdx = composed.shapes.findIndex((s) => s.id === "limb-left-paw");
    const rightPawIdx = composed.shapes.findIndex((s) => s.id === "limb-right-paw");

    assert.ok(propIndices.length >= 4, `${prop.id} renders clean minimalist shapes`);
    // Check base shapes on prop.slot respect 3D depth Z-order (stage.desk < body < stage.under-hands < paws < stage.over-hands)
    const propShapesOnBaseSlot = composed.shapes
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => s.id.startsWith("attachment-prop-") && (s.slot ?? prop.slot) === prop.slot);
    if (prop.slot === "stage.desk") {
      assert.ok(
        Math.max(...propShapesOnBaseSlot.map((x) => x.i)) < bodyIdx,
        `${prop.id} desk surface renders behind body`,
      );
      assert.ok(
        Math.max(...propShapesOnBaseSlot.map((x) => x.i)) < leftPawIdx,
        `${prop.id} desk surface renders behind left paw`,
      );
      assert.ok(
        Math.max(...propShapesOnBaseSlot.map((x) => x.i)) < rightPawIdx,
        `${prop.id} desk surface renders behind right paw`,
      );
    } else if (prop.slot === "stage.over-hands") {
      assert.ok(
        Math.min(...propShapesOnBaseSlot.map((x) => x.i)) > bodyIdx,
        `${prop.id} renders in front of body`,
      );
      assert.ok(
        Math.min(...propShapesOnBaseSlot.map((x) => x.i)) > leftPawIdx,
        `${prop.id} renders in front of left paw`,
      );
      assert.ok(
        Math.min(...propShapesOnBaseSlot.map((x) => x.i)) > rightPawIdx,
        `${prop.id} renders in front of right paw`,
      );
    } else {
      assert.ok(
        Math.min(...propShapesOnBaseSlot.map((x) => x.i)) > bodyIdx,
        `${prop.id} held/foreground prop renders in front of body`,
      );
      assert.ok(
        Math.max(...propShapesOnBaseSlot.map((x) => x.i)) < leftPawIdx,
        `${prop.id} renders behind left paw`,
      );
      assert.ok(
        Math.max(...propShapesOnBaseSlot.map((x) => x.i)) < rightPawIdx,
        `${prop.id} renders behind right paw`,
      );
    }
    for (const s of composed.shapes) {
      if (s.id.startsWith("attachment-prop-")) {
        assert.equal(s.surface, "none", `${prop.id}/${s.id} opts out of body fur shader`);
      }
    }
  }
});

test("declarative HandPoseGuide adapts 3D paw positions to each distinct prop and still covers eyes on privacy", () => {
  const skinWithPaws = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
  };
  const registry = new PetRegistry().registerPacks(grovePack);

  const samplePropRest = (propId) => {
    const pet = registry.create({
      version: 1,
      skin: skinWithPaws,
      rigConfig: {},
      pose: { state: 0 },
      attachments: [{ id: "p", type: propId, version: 1 }],
    });
    return { pet, frame: pet.sample(0.5) };
  };

  const desk = samplePropRest("desk-workstation");
  const laptop = samplePropRest("desk-laptop");
  const tablet = samplePropRest("desk-tablet");
  const guitar = samplePropRest("prop-guitar");

  const deskL = pawCenter(desk.frame, "left");
  const guitarL = pawCenter(guitar.frame, "left");
  const guitarR = pawCenter(guitar.frame, "right");
  const tabletL = pawCenter(tablet.frame, "left");

  // Guitar holds angled neck high on upper-left and strums across belly (distinct from desk)
  assert.ok(
    guitarL.y < deskL.y - 24,
    `guitar left paw grips upper fretboard (${guitarL.y} vs desk ${deskL.y})`,
  );
  const deskR = pawCenter(desk.frame, "right");
  assert.ok(
    guitarR.y < deskR.y && guitarR.x > deskR.x + 15,
    `guitar right paw rests beside sound hole over lower bout (${guitarR.x},${guitarR.y} vs desk ${deskR.x},${deskR.y})`,
  );

  // Tablet rests left hand on far-left ExpressKeys bezel
  assert.ok(tabletL.x < -45, `tablet left paw rests on ExpressKeys (${tabletL.x})`);

  // Pointer moves right hand onto center-right tablet canvas vs far-right wireless mouse on desk
  desk.pet.engine.handle({ type: "input.pointer", point: { x: 0, y: 0 }, button: "left", pressed: true }, 1.0);
  tablet.pet.engine.handle({ type: "input.pointer", point: { x: 0, y: 0 }, button: "left", pressed: true }, 1.0);
  const deskPtrR = pawCenter(desk.pet.sample(1.06), "right");
  const tabletPtrR = pawCenter(tablet.pet.sample(1.06), "right");
  assert.ok(
    deskPtrR.x > tabletPtrR.x + 30,
    `desk mouse pointer (${deskPtrR.x}) sits far right of tablet canvas pointer (${tabletPtrR.x})`,
  );
  // Laptop holds its open lid edges symmetrically on left/right sides
  const laptopL = pawCenter(laptop.frame, "left");
  const laptopR = pawCenter(laptop.frame, "right");
  assert.ok(laptopL.x < -35 && laptopR.x > 35, `laptop paws rest symmetrically along lid sides (${laptopL.x}, ${laptopR.x})`);

  // Privacy shield lifts both hands off guitar cleanly onto both eyes
  guitar.pet.engine.handle({ type: "privacy", active: true }, 2.0);
  const privFrame = guitar.pet.sample(2.4);
  const privL = pawCenter(privFrame, "left");
  const privR = pawCenter(privFrame, "right");
  const eyeL = privFrame.mounts?.["head.eyes"]?.members?.left?.volume?.origin;
  const eyeR = privFrame.mounts?.["head.eyes"]?.members?.right?.volume?.origin;
  assert.ok(eyeL && eyeR);
  assert.ok(Math.hypot(privL.x - eyeL.x, privL.y - eyeL.y) < 10);
  assert.ok(Math.hypot(privR.x - eyeR.x, privR.y - eyeR.y) < 10);

  // Resizing a prop propagates scale into resolveHandGuide
  const scaled = resolveHandGuide([
    { id: "g", attachment: propGuitar, parameters: { size: 1.2 } },
  ]);
  assert.equal(scaled?.scale, 1.2);
});

test("interactive prop factories are configurable, reactive, and English-only in metadata", () => {
  assert.equal(deskProps.length, 11);
  assert.doesNotMatch(JSON.stringify(deskPack), /\p{Script=Han}/u);
  assert.doesNotMatch(JSON.stringify(grovePack), /\p{Script=Han}/u);

  const customSetup = defineDeskSetup({
    id: "desk-custom-mint",
    theme: {
      ...DESK_PROP_THEMES.retro,
      id: "mint",
      name: "Mint Custom",
      chassis: "#e6f2ec",
      mouseBody: "#eef7f2",
    },
  });
  const soloKb = defineDeskKeyboard({ id: "desk-kb-only", theme: DESK_PROP_THEMES.studio });
  const soloMs = defineDeskMouse({ id: "desk-ms-only", theme: DESK_PROP_THEMES.midnight });
  const customLaptop = defineDeskLaptop({ id: "custom-laptop", accent: "#d85c5c" });
  const customTablet = defineDeskTablet({ id: "custom-tablet", accent: "#4492d6" });
  const customGuitar = definePropGuitar({ id: "custom-guitar", accent: "#c85a53" });
  for (const att of [customSetup, soloKb, soloMs, customLaptop, customTablet, customGuitar]) {
    assert.equal(att.mount, "character.prop");
    assert.ok(att.handGuide, `${att.id} declares handGuide`);
  }

  const registry = new PetRegistry()
    .registerPacks(grovePack)
    .registerAttachment(customSetup)
    .registerAttachment(customGuitar);

  const pet = registry.create({
    version: 1,
    skin: { ...doughSkin, variants: { ...(doughSkin.variants ?? {}), hands: "paws" } },
    rigConfig: {},
    pose: { state: 0 },
    attachments: [{ id: "g", type: customGuitar.id, version: 1 }],
  });
  pet.engine.handle({ type: "input.key", hand: "right", accent: "confirm", pressed: true }, 0.5);
  const gFrame = pet.sample(0.55);
  assert.ok(!/NaN|Infinity/.test(JSON.stringify(gFrame)));
  assert.ok(gFrame.shapes.some((s) => s.id === "attachment-g-gt-body" && s.attrs.stroke === "#c85a53"));
  const waveEarly = gFrame.shapes.find(
    (s) => s.id.includes("gt-wave-k") && s.id.endsWith("-lo"),
  );
  const gLater = pet.sample(0.76);
  const waveLater = gLater.shapes.find((s) => s.id === waveEarly?.id);
  assert.ok(waveEarly && waveLater, "guitar emits smooth outward acoustic wave arcs");
  const arcRadius = (d) => Number(/A\s+([-\d.]+)/.exec(String(d))?.[1] ?? 0);
  assert.ok(
    arcRadius(waveLater.attrs.d) > arcRadius(waveEarly.attrs.d),
    `acoustic wave expands outward (${arcRadius(waveEarly.attrs.d)} -> ${arcRadius(waveLater.attrs.d)})`,
  );
});

test("classifyKeyboardCode maps physical key codes to privacy-safe hand/zone and keycap legends", () => {
  const a = classifyKeyboardCode("KeyA");
  const enter = classifyKeyboardCode("Enter");
  const space = classifyKeyboardCode("Space");
  const esc = classifyKeyboardCode("Escape");
  assert.equal(a.hand, "left");
  assert.equal(a.label, "A");
  assert.equal(enter.hand, "right");
  assert.equal(enter.accent, "confirm");
  assert.equal(enter.label, "↵");
  assert.equal(space.hand, "both");
  assert.equal(space.accent, "space");
  assert.equal(space.label, "␣");
  assert.equal(esc.hand, "left");
  assert.equal(esc.accent, "esc");
  assert.equal(esc.label, "ESC");
});

test("mechanical keyboard and mini laptop spawn rising sculpted floating keycaps above paws and wipe them on privacy", () => {
  const skinWithPaws = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
  };
  const registry = new PetRegistry().registerPacks(grovePack);

  for (const propId of ["desk-workstation", "desk-laptop"]) {
    const pet = registry.create({
      version: 1,
      skin: skinWithPaws,
      rigConfig: {},
      pose: { state: 0 },
      attachments: [{ id: "p", type: propId, version: 1 }],
    });
    pet.engine.handle(
      { type: "input.key", hand: "left", pos: { x: -0.4, y: 0.1 }, label: "m", pressed: true },
      1.0,
    );
    const early = pet.sample(1.06);
    const later = pet.sample(1.36);

    assert.equal(early.input?.floatingKeys.length, 1);
    assert.equal(early.input?.floatingKeys[0]?.label, "M");

    const topEarly = early.shapes.find((s) => s.id.endsWith("-top") && s.id.includes("fk-"));
    const glyphEarly = early.shapes.find((s) => s.id.endsWith("-glyph") && s.id.includes("fk-"));
    const topLater = later.shapes.find((s) => s.id.endsWith("-top") && s.id.includes("fk-"));
    assert.ok(topEarly && glyphEarly && topLater, `${propId} renders floating keycap face and vector glyph`);

    const pawIdx = early.shapes.findIndex((s) => s.id === "limb-right-paw");
    const capIdx = early.shapes.findIndex((s) => s.id === topEarly.id);
    assert.ok(capIdx > pawIdx, `${propId} floating keycap renders in front of paws (stage.over-hands)`);

    // Keycap visibly rises upward (smaller Y) over time
    const firstY = (d) => Number(/M\s+[-\d.]+\s+([-\d.]+)/.exec(String(d))?.[1] ?? 0);
    assert.ok(
      firstY(topLater.attrs.d) < firstY(topEarly.attrs.d),
      `${propId} floating keycap rises upward (${firstY(topEarly.attrs.d)} -> ${firstY(topLater.attrs.d)})`,
    );

    // Privacy shield wipes floating keycaps immediately
    pet.engine.handle({ type: "privacy", active: true }, 1.4);
    const priv = pet.sample(1.42);
    assert.equal(priv.input?.floatingKeys.length ?? 0, 0);
    assert.ok(!priv.shapes.some((s) => s.id.includes("fk-")));
  }

  // Switching right paw between keyboard and mouse glides smoothly via pointerWeight (no 1-frame snap)
  const deskPet = registry.create({
    version: 1,
    skin: skinWithPaws,
    rigConfig: {},
    pose: { state: 0 },
    attachments: [{ id: "p", type: "desk-workstation", version: 1 }],
  });
  deskPet.engine.handle({ type: "input.key", hand: "right", pos: { x: 0.3, y: 0.1 } }, 1.0);
  deskPet.engine.handle({ type: "input.pointer", point: { x: 0, y: 0 }, button: "left", pressed: true }, 1.3);
  const w0 = deskPet.sample(1.305).input?.pointerWeight ?? 0;
  const wMid = deskPet.sample(1.36).input?.pointerWeight ?? 0;
  const wDone = deskPet.sample(1.5).input?.pointerWeight ?? 0;
  assert.ok(w0 < 0.2 && wMid > w0 + 0.35 && wDone > 0.95, `smooth pointer glide (${w0} -> ${wMid} -> ${wDone})`);
});

test("all seven new interactive props react cleanly to keys, audio, and privacy with finite geometry", () => {
  const skinWithPaws = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
  };
  const registry = new PetRegistry().registerPacks(grovePack);
  const checks = [
    { id: "prop-gamepad", expectShape: "gp-pop-" },
    { id: "prop-synth", expectShape: "sy-note-" },
    { id: "prop-book", expectShape: "bk-turn-page" },
    { id: "prop-mug", expectShape: "mg-steam-" },
    { id: "prop-mic", expectShape: "mc-wave-" },
    { id: "prop-muyu", expectShape: "my-plus-" },
    { id: "prop-camera", expectShape: "cm-flash-star" },
  ];

  for (const { id, expectShape } of checks) {
    const pet = registry.create({
      version: 1,
      skin: skinWithPaws,
      rigConfig: {},
      pose: { state: 0 },
      attachments: [{ id: "p", type: id, version: 1 }],
    });
    pet.engine.handle(
      { type: "input.key", hand: "right", pos: { x: 0.35, y: 0 }, label: "A", pressed: true },
      1.0,
    );
    const frame = pet.sample(1.12);
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(frame)), `${id} renders finite shapes`);
    assert.ok(
      frame.shapes.some((s) => s.id.includes(expectShape)),
      `${id} emits expected reactive effect (${expectShape})`,
    );
  }

  // Studio Mic natively reacts to live audio loudness & shows mute slash under privacy
  const micPet = registry.create({
    version: 1,
    skin: skinWithPaws,
    rigConfig: {},
    pose: { state: 0 },
    attachments: [{ id: "m", type: "prop-mic", version: 1 }],
  });
  micPet.engine.handle({ type: "audio", level: 0.72, pulse: 0.6 }, 2.0);
  const voiceFrame = micPet.sample(2.05);
  assert.ok(voiceFrame.shapes.some((s) => s.id.includes("mc-wave-v")));
  micPet.engine.handle({ type: "privacy", active: true }, 2.2);
  const muteFrame = micPet.sample(2.6);
  assert.ok(muteFrame.shapes.some((s) => s.id.includes("mc-mute-slash")));
});

test("retro camera raises smoothly to face level with both paws on shutter snap and lowers back to chest", () => {
  const skinWithPaws = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
  };
  const registry = new PetRegistry().registerPacks(grovePack);
  const camPet = registry.create({
    version: 1,
    skin: skinWithPaws,
    rigConfig: {},
    pose: { state: 0 },
    attachments: [{ id: "c", type: "prop-camera", version: 1 }],
  });

  const lensWorldY = (frame) => {
    const lens = frame.shapes.find((s) => s.id === "attachment-c-cm-lens-outer");
    assert.ok(lens, "lens shape exists");
    const m = lens.transform ?? [1, 0, 0, 1, 0, 0];
    return m[5] + Number(lens.attrs.cy) * m[3];
  };
  const pawY = (frame, side) => {
    const mount = frame.mounts?.[`hand.${side}`];
    assert.ok(mount?.volume, `hand.${side} mount exists`);
    return mount.volume.origin.y;
  };

  const rest = camPet.sample(0.5);
  const restLensY = lensWorldY(rest);
  const restLeftY = pawY(rest, "left");
  const restRightY = pawY(rest, "right");

  camPet.engine.handle(
    { type: "input.key", hand: "right", pos: { x: 0.45, y: -0.1 }, accent: "confirm", pressed: true },
    1.0,
  );
  const raised = camPet.sample(1.18);
  const raisedLensY = lensWorldY(raised);
  const raisedLeftY = pawY(raised, "left");
  const raisedRightY = pawY(raised, "right");

  assert.ok(restLensY - raisedLensY > 55, `camera lifts to face (${restLensY.toFixed(1)} -> ${raisedLensY.toFixed(1)})`);
  assert.ok(restLeftY - raisedLeftY > 55, `left paw lifts with camera (${restLeftY.toFixed(1)} -> ${raisedLeftY.toFixed(1)})`);
  assert.ok(restRightY - raisedRightY > 55, `right paw lifts with camera (${restRightY.toFixed(1)} -> ${raisedRightY.toFixed(1)})`);
  assert.ok(raised.shapes.some((s) => s.id.includes("cm-flash-star")), "flash star bursts while camera is raised");

  const lowered = camPet.sample(2.4);
  assert.ok(Math.abs(lensWorldY(lowered) - restLensY) < 4, "camera lowers smoothly back to rest");
  assert.ok(Math.abs(pawY(lowered, "left") - restLeftY) < 4, "left paw lowers smoothly back to rest");
});

test("hardcover book accelerates into concurrent multi-page flips under rapid keys and advances continuously under pointer motion", () => {
  const skinWithPaws = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
  };
  const registry = new PetRegistry().registerPacks(grovePack);
  const bookPet = registry.create({
    version: 1,
    skin: skinWithPaws,
    rigConfig: {},
    pose: { state: 0 },
    attachments: [{ id: "b", type: "prop-book", version: 1 }],
  });

  // Rapid burst of 4 keystrokes within 0.27s must fan multiple concurrent turning pages instead of resetting one page to 0
  for (let i = 0; i < 4; i++) {
    bookPet.engine.handle(
      { type: "input.key", hand: "right", pos: { x: 0.5, y: -0.1 }, pressed: true },
      1.0 + i * 0.09,
    );
  }
  const midBurst = bookPet.sample(1.31);
  const pages = midBurst.shapes.filter((s) => s.id.includes("bk-turn-page-k"));
  assert.ok(pages.length >= 2, `expected concurrent fanned pages during rapid typing, got ${pages.length}`);
  const paths = new Set(pages.map((p) => p.attrs.d));
  assert.equal(paths.size, pages.length, "concurrent pages sit at distinct mid-turn angles");

  // Continuous mouse moves must keep advancing the page turn smoothly instead of sticking at progress 0
  const mousePet = registry.create({
    version: 1,
    skin: skinWithPaws,
    rigConfig: {},
    pose: { state: 0 },
    attachments: [{ id: "b", type: "prop-book", version: 1 }],
  });
  for (let step = 0; step < 5; step++) {
    mousePet.engine.handle(
      { type: "input.pointer", point: { x: -0.4 + step * 0.14, y: 0 } },
      2.0 + step * 0.04,
    );
  }
  const p1 = mousePet.sample(2.18).shapes.find((s) => s.id.includes("bk-turn-page-p"));
  for (let step = 5; step < 8; step++) {
    mousePet.engine.handle(
      { type: "input.pointer", point: { x: -0.4 + step * 0.14, y: 0 } },
      2.0 + step * 0.04,
    );
  }
  const p2 = mousePet.sample(2.3).shapes.find((s) => s.id.includes("bk-turn-page-p"));
  assert.ok(p1 && p2, "pointer motion emits continuous turning page");
  assert.notEqual(p1.attrs.d, p2.attrs.d, "continuous pointer motion advances the turning page instead of resetting");
});

test("all reactive stage props sustain concurrent animations under rapid typing and continuous mouse motion without resetting to frame 0", () => {
  const skinWithPaws = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
  };
  const registry = new PetRegistry().registerPacks(grovePack);

  const createWith = (type) =>
    registry.create({
      version: 1,
      skin: skinWithPaws,
      rigConfig: {},
      pose: { state: 0 },
      attachments: [{ id: "p", type, version: 1 }],
    });

  // 1. Rapid keystrokes (4 keys within 0.27s) must spawn multiple concurrent pulses/waves/ripples/flashes
  const concurrentKeyChecks = [
    { type: "desk-laptop", match: (id) => id.includes("lp-key-pulse-"), min: 2 },
    { type: "prop-guitar", match: (id) => id.includes("gt-wave-k") && id.endsWith("-lo"), min: 2 },
    { type: "prop-mic", match: (id) => id.includes("mc-wave-k") && id.endsWith("-r"), min: 2 },
    { type: "prop-muyu", match: (id) => id.includes("my-ripple-") && !id.endsWith("-halo"), min: 2 },
    { type: "prop-camera", match: (id) => id.includes("cm-flash-star-") && !id.includes("-halo-"), min: 2 },
  ];

  for (const check of concurrentKeyChecks) {
    const pet = createWith(check.type);
    for (let i = 0; i < 4; i++) {
      pet.engine.handle(
        { type: "input.key", hand: "right", pos: { x: 0.4, y: -0.05 }, pressed: true },
        1.0 + i * 0.09,
      );
    }
    const frame = pet.sample(1.34);
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(frame)), `${check.type} finite geometry under rapid burst`);
    const hits = frame.shapes.filter((s) => check.match(s.id));
    assert.ok(
      hits.length >= check.min,
      `${check.type} expected >= ${check.min} concurrent effects during rapid typing, got ${hits.length}`,
    );
  }

  // 2. Warm mug lifts smoothly WITH both paws on rapid typing (never snapping down on each keystroke) and lowers when idle
  const mugPet = createWith("prop-mug");
  const rimWorldY = (frame) => {
    const rim = frame.shapes.find((s) => s.id === "attachment-p-mg-rim");
    assert.ok(rim, "mug rim exists");
    const m = rim.transform ?? [1, 0, 0, 1, 0, 0];
    return m[5] + Number(rim.attrs.cy) * m[3];
  };
  const restMugY = rimWorldY(mugPet.sample(0.5));
  const restLeftPawY = mugPet.sample(0.5).mounts["hand.left"].volume.origin.y;
  for (let i = 0; i < 4; i++) {
    mugPet.engine.handle(
      { type: "input.key", hand: "both", pos: { x: 0, y: -0.1 }, pressed: true },
      1.0 + i * 0.09,
    );
  }
  const liftedFrame = mugPet.sample(1.31);
  const liftedMugY = rimWorldY(liftedFrame);
  const liftedLeftPawY = liftedFrame.mounts["hand.left"].volume.origin.y;
  assert.ok(restMugY - liftedMugY > 12, `mug stays lifted across rapid typing (${restMugY.toFixed(1)} -> ${liftedMugY.toFixed(1)})`);
  assert.ok(restLeftPawY - liftedLeftPawY > 10, `paws lift cleanly with mug (${restLeftPawY.toFixed(1)} -> ${liftedLeftPawY.toFixed(1)})`);
  const settledMugY = rimWorldY(mugPet.sample(2.7));
  assert.ok(Math.abs(settledMugY - restMugY) < 3, "mug lowers smoothly back onto coaster when idle");

  // 3. Continuous mouse movement must advance waves/ripples smoothly on guitar, mic, and muyu (never freezing at 0)
  const pointerChecks = [
    { type: "prop-guitar", match: (id) => id.includes("gt-wave-p") && id.endsWith("-lo"), attr: "d" },
    { type: "prop-mic", match: (id) => id.includes("mc-wave-p") && id.endsWith("-r"), attr: "d" },
    { type: "prop-muyu", match: (id) => id.includes("my-ripple-p") && !id.endsWith("-halo"), attr: "rx" },
  ];

  for (const check of pointerChecks) {
    const pet = createWith(check.type);
    for (let step = 0; step < 5; step++) {
      pet.engine.handle(
        { type: "input.pointer", point: { x: -0.4 + step * 0.12, y: 0.05 } },
        2.0 + step * 0.04,
      );
    }
    const f1 = pet.sample(2.18).shapes.find((s) => check.match(s.id));
    for (let step = 5; step < 8; step++) {
      pet.engine.handle(
        { type: "input.pointer", point: { x: -0.4 + step * 0.12, y: 0.05 } },
        2.0 + step * 0.04,
      );
    }
    const f2 = pet.sample(2.3).shapes.find((s) => check.match(s.id));
    assert.ok(f1 && f2, `${check.type} emits continuous effect under pointer motion`);
    assert.notEqual(
      f1.attrs[check.attr],
      f2.attrs[check.attr],
      `${check.type} advances smoothly under continuous mouse movement instead of freezing`,
    );
  }
});
