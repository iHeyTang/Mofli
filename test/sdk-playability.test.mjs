import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BodyPhysicsTracker,
  CUE_KINDS,
  CueTracker,
  PetEngine,
  PetRegistry,
  SequencePlayer,
  WardrobeController,
  composeAttachments,
  createIdleGlanceState,
  layoutPetGroup,
  stepIdleGlance,
  stepPetGroup,
} from "@mofli/core";
import {
  bloubRig,
  doughSkin,
  grovePack,
  deskProps,
  deskWorkstation,
  propMug,
} from "@mofli/grove";

function assertFiniteFrame(frame, label) {
  assert.ok(Array.isArray(frame.shapes) && frame.shapes.length > 0, `${label}: empty shapes`);
  for (const s of frame.shapes) {
    for (const [k, v] of Object.entries(s.attrs)) {
      if (typeof v === "number") {
        assert.ok(Number.isFinite(v), `${label}: non-finite ${s.id}.${k}=${v}`);
      } else if (typeof v === "string") {
        assert.equal(v.includes("NaN"), false, `${label}: NaN in ${s.id}.${k}`);
        assert.equal(v.includes("Infinity"), false, `${label}: Infinity in ${s.id}.${k}`);
      }
    }
    if (s.transform) {
      for (const n of s.transform) {
        assert.ok(Number.isFinite(n), `${label}: non-finite transform in ${s.id}`);
      }
    }
  }
}

test("WardrobeController handles runtime wear/replace/unwear with pop/drop/fade transitions and zero ID collisions", () => {
  const registry = new PetRegistry().registerPacks(grovePack);
  const engine = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 } });
  const hat = registry.resolveAttachment("hat").instance;
  const beret = registry.resolveAttachment("beret").instance;
  const tabby = registry.resolveAttachment("tabby-stripes").instance;

  const wardrobe = new WardrobeController([hat]);
  assert.equal(wardrobe.getInstances().length, 1);

  // Swap hat -> beret on the same head.crown mount with springy pop animation
  const swapped = wardrobe.wear(beret, 1.0, { style: "pop", duration: 0.3 });
  assert.equal(swapped.added.length, 1);
  assert.equal(swapped.removed.length, 1);
  assert.equal(wardrobe.isTransitioning(1.1), true);

  const midFrame = wardrobe.compose(engine.sample(1.1), 1.1);
  assertFiniteFrame(midFrame, "wardrobe-pop-mid");
  const ids = midFrame.shapes.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, "mid-transition shapes must have unique IDs");
  assert.ok(ids.some((id) => id.startsWith("attachment-beret-")), "entering beret present");
  assert.ok(ids.some((id) => id.includes("hat")), "exiting hat present mid-swap");

  // Once settled, exiting hat disappears cleanly
  const settled = wardrobe.compose(engine.sample(1.5), 1.5);
  assert.equal(wardrobe.isTransitioning(1.5), false);
  assert.equal(settled.shapes.some((s) => s.id.includes("-hat-")), false);
  assert.ok(settled.shapes.some((s) => s.id.startsWith("attachment-beret-")));

  // Masked body.pattern swap preserves face-mask alignment (opacity-only, no scale distortion)
  wardrobe.wear(tabby, 2.0, { style: "drop", duration: 0.28 });
  const coatMid = wardrobe.compose(engine.sample(2.08), 2.08);
  assertFiniteFrame(coatMid, "wardrobe-coat-mid");
  const coatShape = coatMid.shapes.find((s) => s.id.startsWith("attachment-tabby-stripes-"));
  assert.ok(coatShape);
  assert.equal(coatShape.mask, "face-mask");

  // Unwear by mount clears smoothly
  wardrobe.unwear("head.crown", 3.0, { style: "fade", duration: 0.2 });
  assert.equal(wardrobe.getInstances().some((i) => i.id === "beret"), false);
  assert.throws(() => wardrobe.clear(4.0, { style: "invalid" }));
  assert.throws(() => wardrobe.clear(4.0, { duration: 5 }));
});

test("BodyPhysicsTracker and PetEngine impulse/feedMotion produce deterministic damped jelly response", () => {
  const tracker = new BodyPhysicsTracker();
  assert.equal(tracker.sample(0).active, false);

  tracker.impulse({ x: 2.0, y: -1.8, spin: 1.5, squash: 1.2 }, 1.0);
  const s1 = tracker.sample(1.08);
  const s2 = tracker.sample(1.08);
  assert.deepEqual(s1, s2, "physics sampling must be deterministic");
  assert.equal(s1.active, true);
  assert.ok(Math.abs(s1.offsetX) > 0.01);
  assert.ok(Math.abs(s1.rollDeg) > 1);
  assert.equal(tracker.sample(1.08, true).active, false, "reducedMotion disables physics");
  assert.equal(tracker.sample(4.5).active, false, "impulses settle back to rest");

  // Wire through PetEngine + Bloub rig and confirm real silhouette shift
  const engine = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 } });
  const base = engine.sample(1.0);
  const baseCrownX = base.mounts?.["head.crown"]?.volume?.origin.x ?? 0;

  engine.impulse({ x: 2.2, y: 1.5, spin: 1.8, squash: 1.4 }, 1.0);
  const jolted = engine.sample(1.08);
  assertFiniteFrame(jolted, "bloub-impulse");
  const joltedCrownX = jolted.mounts?.["head.crown"]?.volume?.origin.x ?? 0;
  assert.ok(
    Math.abs(joltedCrownX - baseCrownX) > 3,
    `expected body impulse to shift crown (delta=${(joltedCrownX - baseCrownX).toFixed(2)})`,
  );

  // External host velocity feedMotion tilts opposite travel direction
  engine.feedMotion({ vx: 2.5, vy: -1.2 }, 5.0);
  const moving = engine.sample(5.05);
  assertFiniteFrame(moving, "bloub-motion");
  assert.throws(() => engine.impulse({ x: Number.NaN }, 6.0));
  assert.throws(() => engine.feedMotion({ vx: Infinity, vy: 0 }, 6.0));
});

test("CueTracker and PetEngine.emitCue render all nine vector cue kinds anchored to mounts and expire cleanly", () => {
  const engine = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 } });

  let t = 0.2;
  for (const kind of CUE_KINDS) {
    engine.emitCue(
      {
        kind,
        mount: kind === "badge" ? "character.prop" : "head.crown",
        text: kind === "badge" ? "+10" : undefined,
        duration: 0.8,
      },
      t,
    );
    const active = engine.sample(t + 0.2);
    assertFiniteFrame(active, `cue-${kind}`);
    const cueShapes = active.shapes.filter((s) => s.id.startsWith("cue-"));
    assert.ok(cueShapes.length > 0, `expected cue shapes for kind=${kind}`);
    for (const s of cueShapes) {
      if (s.transform) {
        assert.equal(s.transform.length, 6, `valid Affine2D for ${s.id}`);
        assert.ok(s.transform.every(Number.isFinite), `finite transform for ${s.id}`);
        const det = s.transform[0] * s.transform[3] - s.transform[1] * s.transform[2];
        assert.ok(Math.abs(det) > 1e-6, `non-singular transform for ${s.id}`);
      }
    }
    if (kind === "sparkle") {
      const sp = active.shapes.find((s) => s.id.startsWith("cue-") && s.kind === "path");
      assert.ok(sp && typeof sp.attrs.d === "string");
      assert.doesNotMatch(sp.attrs.d, /Q\s+[-\d.]+\s+[-\d.]+\s+L/, "sparkle Q commands must be valid SVG curves");
    }
    if (kind === "star") {
      // Staggered ballistic stars should have distinct vertical positions (not a flat rigid row!)
      const mid = engine.sample(t + 0.32);
      const starMains = mid.shapes.filter((s) => s.id.includes("-st-") && s.id.endsWith("-m") && s.transform);
      assert.ok(starMains.length >= 2, "multi-star burst emits staggered stars");
      const ys = starMains.map((s) => s.transform[5]);
      assert.ok(Math.max(...ys) - Math.min(...ys) > 3, "ballistic stars arc at varied heights");
    }
    if (kind === "check") {
      const earlyCk = engine.sample(t + 0.1).shapes.find((s) => s.id.includes("-ck-m-"));
      const fullCk = engine.sample(t + 0.38).shapes.find((s) => s.id.includes("-ck-m-"));
      assert.ok(earlyCk && fullCk);
      assert.notEqual(earlyCk.attrs.d, fullCk.attrs.d, "checkmark stroke draws progressively");
    }
    t += 1.0;
  }

  // Active cues must never duplicate shape IDs when an engine transition starts mid-cue
  engine.emitCue({ kind: "badge", text: "OK", duration: 1.2 }, t);
  engine.handle({ type: "activity", value: "working" }, t + 0.1);
  const midCueTransition = engine.sample(t + 0.18);
  assertFiniteFrame(midCueTransition, "cue-mid-transition");
  const cueIds = midCueTransition.shapes.map((s) => s.id);
  assert.equal(new Set(cueIds).size, cueIds.length, "active cues must not duplicate IDs across frame transitions");

  // After all cues expire, no cue shapes remain
  const settled = engine.sample(t + 1.5);
  assert.equal(settled.shapes.some((s) => s.id.startsWith("cue-")), false);

  const tracker = new CueTracker();
  assert.throws(() => tracker.emit({ kind: "invalid" }, 0));
  assert.throws(() => tracker.emit({ kind: "star", color: "not-a-hex" }, 0));
});

test("all eleven built-in interactive props declare hitArea and emit finite Frame.attachmentHits", () => {
  const engine = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 } });
  const base = engine.sample(0.2);
  for (const entry of deskProps) {
    const prop = entry.attachment;
    assert.ok(prop.hitArea, `${prop.id} should declare hitArea`);
    const frame = composeAttachments(base, [{ id: prop.id, attachment: prop }], 0.2);
    assert.equal(frame.attachmentHits?.length, 1, `${prop.id} should produce 1 attachmentHit`);
    const hit = frame.attachmentHits[0];
    assert.equal(hit.type, prop.id);
    assert.equal(hit.mount, "character.prop");
    assert.ok(Number.isFinite(hit.cx) && Number.isFinite(hit.cy));
    assert.ok(hit.rx >= 8 && hit.ry >= 8);
  }
});

test("SequencePlayer executes multi-step choreography deterministically, supports priority and looping", () => {
  const player = new SequencePlayer();
  const log = [];

  const started = player.play(
    {
      id: "coffee-break",
      priority: 20,
      steps: [
        { type: "wear", attachment: "prop-mug" },
        { type: "prop.state", state: "sip" },
        { type: "cue", cue: { kind: "heart" } },
        { type: "wait", duration: 1.0 },
        { type: "impulse", y: -1.5, squash: 0.8 },
        { type: "unwear", target: "character.prop" },
      ],
    },
    10.0,
  );
  assert.equal(started.started, true);

  // Lower-priority sequence cannot preempt active higher-priority sequence
  assert.equal(
    player.play({ priority: 5, steps: [{ type: "react", intent: "happy" }] }, 10.1).started,
    false,
  );

  // Instant steps before wait run immediately at t=10.0
  assert.equal(
    player.advance(10.0, (step) => log.push(step.type)),
    null,
  );
  assert.deepEqual(log, ["wear", "prop.state", "cue"]);

  // Mid-wait at t=10.5 runs nothing
  assert.equal(
    player.advance(10.5, (step) => log.push(step.type)),
    null,
  );
  assert.equal(log.length, 3);

  // After wait at t=11.0 runs remaining steps and completes cleanly
  const ended = player.advance(11.0, (step) => log.push(step.type));
  assert.deepEqual(log, ["wear", "prop.state", "cue", "impulse", "unwear"]);
  assert.deepEqual(ended, { id: "coffee-break", completed: true, interrupted: false });
  assert.equal(player.active, false);

  // Looping without wait is rejected explicitly
  assert.throws(() =>
    player.play({ loop: true, steps: [{ type: "react", intent: "happy" }] }, 12.0),
  );
});

test("Skin.markings render 3D-projected brushstrokes and filled decals clipped by face-mask across matte and textured materials", () => {
  const starDecal = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 0.24 : 0.1;
    return { x: Math.cos(a) * r, y: -0.34 + Math.sin(a) * r };
  });
  const paintedSkin = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), material: "fluffy" },
    markings: [
      {
        id: "forehead-star",
        slot: "body.surface",
        color: "#dfa547",
        opacity: 0.92,
        mode: "fill",
        points: starDecal,
      },
      {
        id: "cheek-stroke",
        slot: "body.surface",
        color: "#db6795",
        opacity: 0.85,
        mode: "stroke",
        width: 0.09,
        points: [
          { x: -0.58, y: 0.14 },
          { x: -0.44, y: 0.2 },
          { x: -0.32, y: 0.15 },
        ],
      },
    ],
  };

  const engine = new PetEngine(bloubRig, paintedSkin, { pose: { state: 0 } });
  const fCenter = engine.sample(0.2);
  assertFiniteFrame(fCenter, "skin-markings-center");
  const starShape = fCenter.shapes.find((s) => s.id === "skin-marking-forehead-star");
  const strokeShape = fCenter.shapes.find((s) => s.id === "skin-marking-cheek-stroke");
  assert.ok(starShape && starShape.mask === "face-mask" && starShape.attrs.fill === "#dfa547");
  assert.ok(strokeShape && strokeShape.mask === "face-mask" && strokeShape.attrs.stroke === "#db6795");
  assert.equal(fCenter.surface?.decalMaskId, "face-mask");

  // Turning gaze shifts projected markings smoothly along the 3D head basis
  engine.handle({ type: "hover", value: true }, 0.3);
  engine.handle({ type: "look", value: { x: 0.9, y: -0.4 } }, 0.3);
  const fTurned = engine.sample(0.7);
  assertFiniteFrame(fTurned, "skin-markings-turned");
  const starTurned = fTurned.shapes.find((s) => s.id === "skin-marking-forehead-star");
  assert.notEqual(starTurned?.attrs.d, starShape.attrs.d, "markings should project with 3D head turns");

  // Verify prop swap composition with markings intact
  const wardrobe = new WardrobeController([{ id: "desk", attachment: deskWorkstation }]);
  wardrobe.wear({ id: "mug", attachment: propMug }, 0.8, { style: "pop" });
  const composed = wardrobe.compose(engine.sample(0.9), 0.9);
  assertFiniteFrame(composed, "markings-plus-wardrobe");
  assert.ok(composed.shapes.some((s) => s.id === "skin-marking-forehead-star"));
});

test("Timed react() morphs smoothly back to idle on expiry and cuddle-lean mirrors inward toward gaze", () => {
  const engine = new PetEngine(bloubRig, doughSkin, {
    pose: { state: 0 },
    transitionDuration: 0.3,
  });

  // 1. Timed happy reaction must crossfade smoothly back to idle after duration instead of snapping
  engine.react("happy", 1.0, 1.0);
  const fDuring = engine.sample(1.6);
  const fExitMid = engine.sample(2.18); // inside [2.0, 2.42] smooth exit morph window
  const fSettled = engine.sample(2.7);
  assertFiniteFrame(fDuring, "react-during");
  assertFiniteFrame(fExitMid, "react-exit-mid");
  assertFiniteFrame(fSettled, "react-settled");

  const heartDuring = fDuring.shapes.find((s) => s.id === "cue-heart-1");
  const heartMid = fExitMid.shapes.find((s) => s.id === "cue-heart-1");
  const heartSettled = fSettled.shapes.find((s) => s.id === "cue-heart-1");
  assert.ok(heartDuring && Number(heartDuring.attrs.opacity ?? 1) > 0.85, "heart visible during happy");
  assert.ok(
    heartMid && Number(heartMid.attrs.opacity ?? 1) > 0.05 && Number(heartMid.attrs.opacity ?? 1) < 0.95,
    "heart fades smoothly during timed intent exit transition",
  );
  assert.equal(heartSettled, undefined, "heart clears after exit transition settles");

  // 2. Two pets facing each other: right pet looking left leans LEFT and floats hearts on its LEFT rim
  const leftPet = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 }, transitionDuration: 0 });
  const rightPet = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 }, transitionDuration: 0 });
  leftPet.handle({ type: "hover", value: true }, 0.1);
  leftPet.handle({ type: "look", value: { x: 0.9, y: 0 } }, 0.1);
  rightPet.handle({ type: "hover", value: true }, 0.1);
  rightPet.handle({ type: "look", value: { x: -0.9, y: 0 } }, 0.1);
  leftPet.react("happy", 0.5, 2.0);
  rightPet.react("happy", 0.5, 2.0);
  const fLeft = leftPet.sample(1.2);
  const fRight = rightPet.sample(1.2);
  const leftHeart = fLeft.shapes.find((s) => s.id === "cue-heart-1");
  const rightHeart = fRight.shapes.find((s) => s.id === "cue-heart-1");
  assert.ok(leftHeart && leftHeart.transform[4] > 0, "left pet floats cuddle hearts on its right (inward) rim");
  assert.ok(rightHeart && rightHeart.transform[4] < 0, "right pet floats cuddle hearts on its left (inward) rim");
  assert.ok(
    fLeft.mounts["head.crown"].matrix[4] > fRight.mounts["head.crown"].matrix[4],
    "facing pets lean inward toward each other instead of both leaning right",
  );
});

test("Soft-body setContact() indents the pressed silhouette side, bulges perpendicular sides, and rebounds on clearContact()", () => {
  const engine = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 }, transitionDuration: 0 });
  const measureBody = (frame) => {
    const body = frame.shapes.find((s) => s.id === "paper-body");
    const nums = String(body.attrs.d).match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi).map(Number);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < nums.length; i += 2) {
      const x = nums[i], y = nums[i + 1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
  };

  const rest = measureBody(engine.sample(1.0));
  engine.setContact({ nx: 1, ny: 0, depth: 0.85 }, 1.0);
  const squishedFrame = engine.sample(1.12);
  assertFiniteFrame(squishedFrame, "soft-body-squish");
  const squished = measureBody(squishedFrame);
  assert.ok(squished.maxX < rest.maxX - 18, `right cheek must indent inward (${squished.maxX} vs ${rest.maxX})`);
  assert.ok(squished.height > rest.height + 10, `vertical height must bulge to conserve volume (${squished.height} vs ${rest.height})`);

  // Releasing contact triggers elastic pop-back rebound and returns cleanly to rest
  engine.clearContact(1.2);
  const reboundFrame = engine.sample(1.28);
  assertFiniteFrame(reboundFrame, "soft-body-rebound");
  const settled = measureBody(engine.sample(3.8));
  assert.ok(Math.abs(settled.maxX - rest.maxX) < 6, "body relaxes cleanly back to original contour after release");
});

test("Multi-pet stepPetGroup(), layoutPetGroup(), and setContacts() support N-pet sandwich squish, billiard collisions, and crowd gaze", () => {
  // 1. layoutPetGroup lays out 1..6 pets cleanly inside stage bounds
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const pts = layoutPetGroup(n, { width: 920, height: 640 }, 180);
    assert.equal(pts.length, n);
    for (const p of pts) {
      assert.ok(p.x >= 10 && p.x <= 920 - 180 && p.y >= 40 && p.y <= 640 - 180);
    }
  }

  // 2. Three-pet sandwich: A (left) and C (right) press into middle pet B simultaneously -> B gets 2 opposing contacts!
  const bodies = [
    { id: "a", x: 100, y: 200, vx: 0, vy: 0, size: 200, dragged: true },
    { id: "b", x: 185, y: 200, vx: 0, vy: 0, size: 200, dragged: false },
    { id: "c", x: 270, y: 200, vx: 0, vy: 0, size: 200, dragged: true },
    { id: "d", x: 640, y: 200, vx: 0, vy: 0, size: 200, dragged: false },
  ];
  const step = stepPetGroup(
    bodies,
    { minX: 10, maxX: 900, minY: 40, maxY: 600 },
    0.016,
    { focusId: "a" },
  );
  assert.equal(step.contactsById.b.length, 2, "middle pet B receives simultaneous left & right contacts");
  const normals = step.contactsById.b.map((c) => Math.sign(c.nx)).sort((u, v) => u - v);
  assert.deepEqual(normals, [-1, 1], "opposing left (-1) and right (+1) sandwich normals");
  assert.equal(step.gazeById.d.targetId, "a", "crowd focusId routes distant pet D's gaze toward active pet A");
  assert.ok(Number.isFinite(step.gazeById.a.lookX) && Number.isFinite(step.gazeById.a.lookY), "focus pet A keeps finite autonomous gaze");

  // 3. Bilateral setContacts() squeezes BOTH left & right cheeks inward while stretching vertically!
  const eng = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 }, transitionDuration: 0 });
  const bbox = (frame) => {
    const nums = String(frame.shapes.find((s) => s.id === "paper-body").attrs.d)
      .match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)
      .map(Number);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < nums.length; i += 2) {
      minX = Math.min(minX, nums[i]);
      maxX = Math.max(maxX, nums[i]);
      minY = Math.min(minY, nums[i + 1]);
      maxY = Math.max(maxY, nums[i + 1]);
    }
    return { minX, maxX, width: maxX - minX, height: maxY - minY };
  };
  const rest = bbox(eng.sample(1.0));
  eng.setContacts(
    [
      { nx: -1, ny: 0, depth: 0.8 },
      { nx: 1, ny: 0, depth: 0.8 },
    ],
    1.0,
  );
  const sandwiched = bbox(eng.sample(1.12));
  assert.ok(sandwiched.minX > rest.minX + 14, "left cheek indents inward during sandwich");
  assert.ok(sandwiched.maxX < rest.maxX - 14, "right cheek indents inward during sandwich");
  assert.ok(sandwiched.height > rest.height + 22, "body stretches taller to conserve volume during bilateral squeeze");

  // 4. Free billiard collision transfers momentum between two moving pets
  const pool = [
    { id: "p1", x: 100, y: 200, vx: 380, vy: 0, size: 200 },
    { id: "p2", x: 190, y: 200, vx: 0, vy: 0, size: 200 },
  ];
  const colRes = stepPetGroup(pool, { minX: 10, maxX: 900, minY: 40, maxY: 600 }, 0.016);
  assert.equal(colRes.collisions.length, 1);
  assert.ok(pool[1].vx > 200, "stationary pet receives forward elastic impulse");
  assert.ok(pool[0].vx < 160, "striking pet slows after elastic momentum transfer");

  // 5. 2x2 grid temporary centroid huddle symmetry (group greet): left column gazes right, right column gazes left
  const grid = [
    { id: "tl", x: 200, y: 120, vx: 0, vy: 0, size: 190 },
    { id: "tr", x: 500, y: 120, vx: 0, vy: 0, size: 190 },
    { id: "bl", x: 200, y: 340, vx: 0, vy: 0, size: 190 },
    { id: "br", x: 500, y: 340, vx: 0, vy: 0, size: 190 },
  ];
  const gRes = stepPetGroup(grid, { minX: 10, maxX: 920, minY: 40, maxY: 640 }, 0.016, { gazeMode: "centroid" });
  assert.ok(gRes.gazeById.tl.x > 200 + 95 + 30, "centroid: top-left gazes right");
  assert.ok(gRes.gazeById.bl.x > 200 + 95 + 30, "centroid: bottom-left gazes right");
  assert.ok(gRes.gazeById.tr.x < 500 + 95 - 30, "centroid: top-right gazes left");
  assert.ok(gRes.gazeById.br.x < 500 + 95 - 30, "centroid: bottom-right gazes left");
});

test("Autonomous idle glancing and mutual eye-contact star triggers work cleanly for 1..N pets", () => {
  // 1. Single pet freely glances around across varied directions when idle
  const solo = createIdleGlanceState("mallow");
  const quadrants = new Set();
  for (let i = 0; i < 400; i++) {
    const g = stepIdleGlance(solo, 0.05);
    assert.ok(Math.abs(g.x) <= 1 && Math.abs(g.y) <= 1, "normalized look bounds");
    if (Math.hypot(g.x, g.y) > 0.3) {
      quadrants.add(`${g.x >= 0 ? "R" : "L"}${g.y >= 0 ? "D" : "U"}`);
    }
  }
  assert.ok(quadrants.size >= 3, `solo pet glances across >=3 quadrants over 20s, saw ${[...quadrants]}`);

  // 2. One-sided gaze MUST NOT trigger eye contact; mutual gaze MUST trigger after dwell and obey cooldown
  const left = { id: "left", x: 140, y: 200, vx: 0, vy: 0, size: 180, gaze: createIdleGlanceState("left") };
  const right = { id: "right", x: 420, y: 200, vx: 0, vy: 0, size: 180, gaze: createIdleGlanceState("right") };
  // Force one-sided look: left looks at right (+0.9, 0), right looks up-right (+0.8, -0.5)
  left.gaze.x = left.gaze.targetX = 0.9;
  left.gaze.y = left.gaze.targetY = 0;
  left.gaze.hold = 10;
  right.gaze.x = right.gaze.targetX = 0.8;
  right.gaze.y = right.gaze.targetY = -0.5;
  right.gaze.hold = 10;
  for (let i = 0; i < 15; i++) {
    const r = stepPetGroup([left, right], { minX: 0, maxX: 900, minY: 0, maxY: 600 }, 0.04);
    assert.equal(r.eyeContacts.length, 0, "one-sided glance does not trigger eye contact");
  }
  // Now right turns to face left (-0.9, 0) -> mutual eye contact triggers within ~0.2s!
  right.gaze.x = right.gaze.targetX = -0.9;
  right.gaze.y = right.gaze.targetY = 0;
  let fired = 0;
  for (let i = 0; i < 20; i++) {
    const r = stepPetGroup([left, right], { minX: 0, maxX: 900, minY: 0, maxY: 600 }, 0.04);
    fired += r.eyeContacts.length;
  }
  assert.equal(fired, 1, "mutual eye contact fires exactly once and respects cooldown");
  assert.ok(left.gaze.lockTimer > 0 && right.gaze.lockTimer > 0, "both pets briefly lock gaze on eye contact");

  // 3. Organic idle crowd (4 pets with zero forced targeting) naturally explores room and triggers mutual eye contacts
  const squad = [
    { id: "a", x: 180, y: 120, vx: 0, vy: 0, size: 180 },
    { id: "b", x: 460, y: 120, vx: 0, vy: 0, size: 180 },
    { id: "p2", x: 180, y: 340, vx: 0, vy: 0, size: 180 },
    { id: "p3", x: 460, y: 340, vx: 0, vy: 0, size: 180 },
  ];
  let organicContacts = 0;
  for (let i = 0; i < 600; i++) {
    const r = stepPetGroup(squad, { minX: 10, maxX: 900, minY: 40, maxY: 640 }, 0.04);
    organicContacts += r.eyeContacts.length;
  }
  assert.ok(organicContacts >= 1, `4 idling pets naturally make eye contact at least once in 24s (got ${organicContacts})`);
});

test("Active locomotion embodiment (setLocomotion & hop) produces crouch anticipation, forward-leaning airborne stretch, bottom-squash landing, gaze lead, and paw tuck", () => {
  const tracker = new BodyPhysicsTracker();

  // 1. Crouch anticipation: eases smoothly in (no 1-frame snap), settles down, widens, flattens bottom, looks ahead
  tracker.setLocomotion({ phase: "crouch", intensity: 0.9, facing: 1 }, 1.0);
  const crouchStart = tracker.sample(1.008);
  const crouch = tracker.sample(1.1);
  assert.ok(crouchStart.squash < crouch.squash * 0.4, "crouch eases smoothly in rather than snapping on frame 1");
  assert.equal(crouch.locomotionPhase, "crouch");
  assert.ok(crouch.offsetY > 0.04, "crouch lowers body");
  assert.ok(crouch.squash > 0.08, "crouch widens body");
  assert.ok(crouch.contacts.some((c) => c.ny > 0.9 && c.depth > 0.2), "crouch flattens bottom against floor");
  assert.ok(crouch.locomotionLookX > 0.4, "crouch looks toward jump target");

  // 2. Airborne active hop moving right (+vx, -vy): blends smoothly out of crouch (zero takeoff snap!),
  // leans FORWARD (+roll) while passive drag leans backward (-roll), and stretches vertically
  const passiveDrag = new BodyPhysicsTracker();
  passiveDrag.feedMotion({ vx: 2.0, vy: 0 }, 1.15);
  const dragState = passiveDrag.sample(1.17);

  const preTakeoff = tracker.sample(1.149);
  tracker.setLocomotion({ vx: 2.0, vy: -1.6, grounded: false, phase: "airborne", facing: 1 }, 1.15);
  const takeoffFrame1 = tracker.sample(1.16);
  assert.ok(
    Math.abs(takeoffFrame1.squash - preTakeoff.squash) < 0.06 &&
      Math.abs(takeoffFrame1.rollDeg - preTakeoff.rollDeg) < 3.5,
    "takeoff unwinds smoothly out of crouch without a 1-frame teleport snap",
  );
  const air = tracker.sample(1.26);
  assert.equal(air.locomotionPhase, "airborne");
  assert.ok(air.airborne > 0.85);
  assert.ok(air.rollDeg > 8 && dragState.rollDeg < -8, "active hop leans forward while passive drag leans backward");
  assert.ok(air.squash < -0.1, "fast upward takeoff stretches vertically");
  assert.ok(air.locomotionLookX > 0.5 && air.locomotionLookY < -0.3, "airborne gaze anticipates upward-right trajectory");

  // 3. Touchdown (airborne -> grounded): blends smoothly into bottom floor cushion, carries roll momentum, then elastically rebounds!
  const preLand = tracker.sample(1.349);
  tracker.setLocomotion({ vx: 0, vy: 0, grounded: true }, 1.35);
  const landFrame1 = tracker.sample(1.36);
  assert.ok(
    Math.abs(landFrame1.rollDeg - preLand.rollDeg) < 5.5 &&
      Math.abs(landFrame1.squash - preLand.squash) < 0.08,
    "touchdown carries momentum smoothly without snapping roll or squash in 1 frame",
  );
  const landPeak = tracker.sample(1.44);
  const landRebound = tracker.sample(1.62);
  assert.ok(landPeak.contacts.some((c) => c.ny > 0.9 && c.depth > 0.15), "landing creates bottom floor squish contact");
  assert.ok(landPeak.squash > 0.06, "landing squashes body elastically at impact peak");
  assert.ok(landRebound.squash < 0, "2-beat elastic mochi landing gently rebounds taller before settling");

  // 4. Self-contained 3-beat directional hop() works inside a fixed container + lifts paws + validates in SequencePlayer
  const pawsSkin = { ...doughSkin, variants: { ...(doughSkin.variants ?? {}), hands: "paws" } };
  const engine = new PetEngine(bloubRig, pawsSkin);
  const restFrame = engine.sample(0.5);
  const restPaw = restFrame.shapes.find((s) => s.id === "limb-left-paw");
  assert.ok(restPaw);

  engine.hop({ dx: 0.95, height: 1.1, duration: 0.56 }, 1.0);
  const hopCrouch = engine.sample(1.06);
  const hopApex = engine.sample(1.27);
  const hopLand = engine.sample(1.48);
  const hopDone = engine.sample(1.72);

  const pawY = (shape) => shape.transform[5];
  const bodyCenterY = (frame) => {
    const p = frame.shapes.find((s) => s.id === "paper-body");
    const nums = String(p.attrs.d).match(/-?\d+(?:\.\d+)?/g).map(Number);
    let minY = Infinity, maxY = -Infinity;
    for (let i = 1; i < nums.length; i += 2) {
      if (nums[i] < minY) minY = nums[i];
      if (nums[i] > maxY) maxY = nums[i];
    }
    return (minY + maxY) / 2;
  };

  assert.ok(bodyCenterY(hopApex) < bodyCenterY(hopCrouch) - 18, "hop lifts body cleanly at apex vs crouch");
  const restPawRelY = pawY(restPaw) - bodyCenterY(restFrame);
  const apexPawRelY = pawY(hopApex.shapes.find((s) => s.id === "limb-left-paw")) - bodyCenterY(hopApex);
  assert.ok(apexPawRelY < restPawRelY - 12, "paws lift joyfully relative to body in mid-air");
  assert.ok(bodyCenterY(hopLand) > bodyCenterY(hopApex) + 18, "body descends cleanly to landing");
  assert.ok(Math.abs(bodyCenterY(hopDone) - bodyCenterY(restFrame)) < 6, "body settles cleanly back to rest after hop");

  // 4.5 Even when pointer/idle gaze is staring hard LEFT, jumping RIGHT turns the pet's eyes clearly RIGHT!
  const gazeEngine = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 } });
  gazeEngine.handle({ type: "attention", value: 1 }, 0.1);
  gazeEngine.handle({ type: "look", value: { x: -1, y: 0 } }, 0.1);
  const staringLeft = gazeEngine.sample(0.6);
  assert.ok(staringLeft.face.lookX < -0.5, "baseline pointer stares left");
  gazeEngine.setLocomotion({ vx: 2.0, vy: -1.5, grounded: false, phase: "airborne", facing: 1 }, 0.65);
  const jumpingRight = gazeEngine.sample(0.78);
  assert.ok(
    jumpingRight.face.lookX > 0.4 && jumpingRight.face.lookY < -0.15,
    "jumping up-right overrides stale leftward gaze so eyes look up-right along jump trajectory",
  );

  // SequencePlayer supports declarative hop choreography
  const player = new SequencePlayer();
  const dispatched = [];
  player.play(
    {
      id: "hop-choreo",
      steps: [
        { type: "hop", dx: -0.9, height: 1.0 },
        { type: "wait", duration: 0.6 },
        { type: "hop", dx: 0.9, height: 1.0 },
      ],
    },
    0,
  );
  player.advance(0.0, (step) => dispatched.push(step));
  player.advance(0.65, (step) => dispatched.push(step));
  assert.equal(dispatched.filter((s) => s.type === "hop").length, 2);
});
