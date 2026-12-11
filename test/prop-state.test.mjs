import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PetEngine,
  PetRegistry,
  PropStateTracker,
  composeAttachments,
  resolveHandGuide,
  resolvePropStates,
} from "@mofli/core";
import {
  bloubRig,
  doughSkin,
  grovePack,
  deskProps,
  deskWorkstation,
  deskLaptop,
  propMug,
  propCamera,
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

function pawCenter(frame, side) {
  const paw = frame.shapes.find((s) => s.id === `limb-${side}-paw`);
  assert.ok(paw?.transform, `missing limb-${side}-paw transform`);
  return { x: paw.transform[4], y: paw.transform[5] };
}

test("PropStateTracker keeps deterministic smooth transitions, duration expiry, and monotonic C1 phase at large timestamps", () => {
  const tracker = new PropStateTracker();
  tracker.setSpecs(deskWorkstation.states);

  assert.equal(tracker.sample(0).active, false);
  assert.equal(tracker.sample(0).state, "idle");

  // Enter slow at t=500s, shift to rapid at t=501.2s, expire back to idle after 0.8s
  tracker.handle({ state: "slow" }, 500);
  const midIn = tracker.sample(500.12);
  assert.equal(midIn.active, true);
  assert.equal(midIn.state, "slow");
  assert.equal(midIn.previousState, "idle");
  assert.ok(midIn.blend > 0.3 && midIn.blend < 0.7);
  assert.deepEqual(tracker.sample(500.12), midIn, "sampling must be pure and deterministic");

  // Verify strictly monotonic phase across slow -> rapid -> expiry -> idle
  let prevPhase = tracker.sample(500).phase;
  let activeSamples = 0;
  for (let t = 500.05; t <= 501.2; t += 0.05) {
    const snap = tracker.sample(t);
    assert.equal(snap.active, true);
    activeSamples++;
    assert.ok(
      snap.phase >= prevPhase - 1e-9,
      `phase regressed in slow at t=${t.toFixed(2)}: ${snap.phase} < ${prevPhase}`,
    );
    prevPhase = snap.phase;
  }

  tracker.handle({ state: "rapid", duration: 0.8 }, 501.2);
  for (let t = 501.25; t <= 502.5; t += 0.05) {
    const snap = tracker.sample(t);
    if (snap.active) {
      activeSamples++;
      assert.ok(
        snap.phase >= prevPhase - 1e-9,
        `phase regressed at t=${t.toFixed(2)}: ${snap.phase} < ${prevPhase}`,
      );
      prevPhase = snap.phase;
    }
  }
  assert.ok(activeSamples > 35, `expected >35 active samples, got ${activeSamples}`);

  // Should have smoothly settled back to idle after duration + transition window
  const afterExpiry = tracker.sample(502.5);
  assert.equal(afterExpiry.active, false);
  assert.equal(afterExpiry.state, "idle");

  // Explicit validation of invalid inputs
  assert.throws(() => tracker.handle({ state: "bad state!" }, 503));
  assert.throws(() => tracker.handle({ state: "slow", intensity: Number.NaN }, 503));
  assert.throws(() => tracker.handle({ state: "slow", tempo: Infinity }, 503));
  assert.throws(() => tracker.handle({ state: "slow", duration: -1 }, 503));
});

test("PetRegistry auto-wires prop states and slow vs rapid produce distinct pet and prop embodiment", () => {
  const registry = new PetRegistry().registerPacks(grovePack);
  const pawSkin = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
  };
  const resolved = registry.resolve({
    version: 1,
    skin: pawSkin,
    rigConfig: pawSkin.rigConfig ?? {},
    pose: { state: 0 },
    attachments: [{ id: "desk", type: "desk-workstation", version: 1 }],
  });

  const states = resolved.engine.getPropStates();
  assert.deepEqual(
    states.map((s) => s.id),
    ["slow", "rapid", "browse"],
  );

  // Measure slow vs rapid paw motion amplitude/cadence, focus sparks, and floating keycap density
  const measureState = (stateId) => {
    const engine = new PetEngine(bloubRig, pawSkin, { pose: { state: 0 } });
    const instances = [{ id: "desk", attachment: deskWorkstation }];
    engine.setHandGuide(resolveHandGuide(instances));
    engine.setPropStates(resolvePropStates(instances));
    engine.setPropState(stateId, 0);

    let pawTravel = 0;
    let prevL = null;
    let maxKeycaps = 0;
    let sawFocusSparks = false;
    const bodyYs = [];

    for (let i = 0; i <= 30; i++) {
      const t = 0.4 + i * 0.04;
      const base = engine.sample(t);
      const composed = composeAttachments(base, instances, t);
      assertFiniteFrame(composed, `${stateId}@${t.toFixed(2)}`);

      const l = pawCenter(composed, "left");
      if (prevL) pawTravel += Math.hypot(l.x - prevL.x, l.y - prevL.y);
      prevL = l;

      const keycaps = composed.shapes.filter((s) => s.id.endsWith("-top") && s.id.includes("fk-"));
      maxKeycaps = Math.max(maxKeycaps, keycaps.length);
      if (composed.shapes.some((s) => s.id.startsWith("life-prop-spark-"))) {
        sawFocusSparks = true;
      }
      const crown = base.mounts?.["head.crown"]?.volume?.origin.y ?? 0;
      bodyYs.push(crown);
    }
    const bounceSpan = Math.max(...bodyYs) - Math.min(...bodyYs);
    return { pawTravel, maxKeycaps, sawFocusSparks, bounceSpan };
  };

  const slowMetrics = measureState("slow");
  const rapidMetrics = measureState("rapid");

  assert.ok(slowMetrics.pawTravel > 5, "slow state should animate paws");
  assert.ok(
    rapidMetrics.pawTravel > slowMetrics.pawTravel * 2,
    `rapid paw travel (${rapidMetrics.pawTravel.toFixed(1)}) should clearly exceed slow (${slowMetrics.pawTravel.toFixed(1)})`,
  );
  assert.ok(
    rapidMetrics.bounceSpan > slowMetrics.bounceSpan * 1.8,
    `rapid body bounce (${rapidMetrics.bounceSpan.toFixed(2)}) should exceed slow (${slowMetrics.bounceSpan.toFixed(2)})`,
  );
  assert.equal(slowMetrics.sawFocusSparks, false, "slow typing stays calm without focus sparks");
  assert.equal(rapidMetrics.sawFocusSparks, true, "rapid burst shows energetic focus sparks");
  assert.ok(
    rapidMetrics.maxKeycaps > slowMetrics.maxKeycaps,
    `rapid floating keycaps (${rapidMetrics.maxKeycaps}) should exceed slow (${slowMetrics.maxKeycaps})`,
  );
});

test("coupled-lift prop states lift props and paws together on mug sip and camera aim/burst", () => {
  const pawSkin = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
  };

  // Mug: warm keeps hands down on desk, sip lifts mug + paws
  const mugEngine = new PetEngine(bloubRig, pawSkin, { pose: { state: 0 } });
  const mugInstances = [{ id: "mug", attachment: propMug }];
  mugEngine.setHandGuide(resolveHandGuide(mugInstances));
  mugEngine.setPropStates(resolvePropStates(mugInstances));

  mugEngine.setPropState("warm", 0);
  const warmFrame = composeAttachments(mugEngine.sample(0.6), mugInstances, 0.6);
  const warmPawY = pawCenter(warmFrame, "right").y;

  mugEngine.setPropState("sip", 1.0);
  const sipFrame = composeAttachments(mugEngine.sample(1.6), mugInstances, 1.6);
  const sipPawY = pawCenter(sipFrame, "right").y;
  assert.ok(
    sipPawY < warmPawY - 8,
    `mug sip should lift paw upward (sip=${sipPawY.toFixed(1)}, warm=${warmPawY.toFixed(1)})`,
  );

  // Camera: aim lifts without flash, burst lifts AND emits shutter flash star
  const camEngine = new PetEngine(bloubRig, pawSkin, { pose: { state: 0 } });
  const camInstances = [{ id: "cam", attachment: propCamera }];
  camEngine.setHandGuide(resolveHandGuide(camInstances));
  camEngine.setPropStates(resolvePropStates(camInstances));

  const idleCam = composeAttachments(camEngine.sample(0.1), camInstances, 0.1);
  const idlePawY = pawCenter(idleCam, "right").y;

  camEngine.setPropState("aim", 0.2);
  const aimCam = composeAttachments(camEngine.sample(0.8), camInstances, 0.8);
  const aimPawY = pawCenter(aimCam, "right").y;
  assert.ok(
    aimPawY < idlePawY - 30,
    `camera aim should raise paws up to face (aim=${aimPawY.toFixed(1)}, idle=${idlePawY.toFixed(1)})`,
  );
  assert.equal(
    aimCam.shapes.some((s) => s.id.includes("cm-flash-star-")),
    false,
    "camera aim should not flash",
  );

  camEngine.setPropState("burst", 1.0);
  let sawFlash = false;
  for (let t = 1.25; t <= 1.8; t += 0.04) {
    const burstCam = composeAttachments(camEngine.sample(t), camInstances, t);
    assertFiniteFrame(burstCam, `camera-burst@${t.toFixed(2)}`);
    if (burstCam.shapes.some((s) => s.id.includes("cm-flash-star-"))) {
      sawFlash = true;
    }
  }
  assert.equal(sawFlash, true, "camera burst should emit shutter flash stars");
});

test("all eleven built-in interactive props declare English-only states, render finite frames, and compose with live input", () => {
  const pawSkin = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
  };
  assert.equal(deskProps.length, 11);

  for (const entry of deskProps) {
    const prop = entry.attachment;
    assert.ok(
      Array.isArray(prop.states) && prop.states.length >= 2,
      `${prop.id} should declare at least 2 interactive states`,
    );
    assert.doesNotMatch(
      JSON.stringify(prop.states),
      /\p{Script=Han}/u,
      `${prop.id} state metadata must remain English-only`,
    );

    const engine = new PetEngine(bloubRig, pawSkin, { pose: { state: 0 } });
    const instances = [{ id: prop.id, attachment: prop }];
    engine.setHandGuide(resolveHandGuide(instances));
    engine.setPropStates(resolvePropStates(instances));

    let t = 0.1;
    for (const spec of prop.states) {
      engine.setPropState(spec.id, t);
      const sampleT = t + 0.45;
      const base = engine.sample(sampleT);
      assert.equal(base.propState?.state, spec.id);
      const composed = composeAttachments(base, instances, sampleT);
      assertFiniteFrame(composed, `${prop.id}:${spec.id}`);

      // Compose cleanly with live keystroke + privacy shield
      engine.handle({ type: "input.key", hand: "right", label: "K", pressed: true }, sampleT + 0.05);
      const withKey = composeAttachments(engine.sample(sampleT + 0.1), instances, sampleT + 0.1);
      assertFiniteFrame(withKey, `${prop.id}:${spec.id}+key`);
      t += 0.8;
    }

    // Clear back to idle cleanly
    engine.clearPropState(t);
    const settled = engine.sample(t + 0.4);
    assert.equal(settled.propState, undefined);
  }
});

test("custom third-party prop states drive generic rig reactions without hardcoded prop IDs", () => {
  const customBrewProp = {
    id: "custom-coffee-brewer",
    mount: "character.prop",
    slot: "stage.under-hands",
    states: [
      {
        id: "bloom",
        label: "Coffee Bloom",
        petReaction: {
          headPitch: 0.35,
          headSway: 0.2,
          bodyBounce: 0.25,
          rhythmHz: 2.0,
          faceCue: "cozy",
          handDrive: 0.7,
          handPattern: "hold",
        },
      },
    ],
    sample(context) {
      const active = context.propState?.state === "bloom";
      return [
        {
          id: "brew-pot",
          kind: "ellipse",
          surface: "none",
          attrs: { cx: 0, cy: 0, rx: active ? 0.35 : 0.3, ry: 0.2, fill: "paper", stroke: "ink" },
        },
      ];
    },
  };

  const pawSkin = {
    ...doughSkin,
    variants: { ...(doughSkin.variants ?? {}), hands: "paws" },
  };
  const engine = new PetEngine(bloubRig, pawSkin, { pose: { state: 0 } });
  const instances = [{ id: "brew", attachment: customBrewProp }];
  engine.setPropStates(resolvePropStates(instances));

  assert.deepEqual(
    engine.getPropStates().map((s) => s.id),
    ["bloom"],
  );
  engine.handle({ type: "prop.state", state: "bloom", tempo: 1.5 }, 0.5);
  const frame = composeAttachments(engine.sample(1.1), instances, 1.1);
  assertFiniteFrame(frame, "custom-coffee-brewer:bloom");
  assert.equal(engine.getPropState(1.1).state, "bloom");
  assert.equal(engine.getPropState(1.1).tempo, 1.5);

  // Also ensure deskLaptop states work cleanly via PetEngine
  const lpEngine = new PetEngine(bloubRig, pawSkin, { pose: { state: 0 } });
  lpEngine.setPropStates(deskLaptop.states);
  lpEngine.setPropState("rapid", 0);
  const lpFrame = composeAttachments(
    lpEngine.sample(0.6),
    [{ id: "lp", attachment: deskLaptop }],
    0.6,
  );
  assertFiniteFrame(lpFrame, "desk-laptop:rapid");
  assert.ok(lpFrame.shapes.some((s) => s.id.includes("lp-key-pulse-s")));
});
