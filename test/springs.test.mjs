import test from "node:test";
import assert from "node:assert/strict";
import {
  PetEngine,
  Spring1D,
  Spring2D,
  SecondaryMotionSolver,
  composeAttachments,
  defineAttachment,
  headMounts,
} from "@mofli/core";
import { bloubRig, bloubSkin } from "@mofli/grove";

test("Spring1D converges with under-damped overshoot, clamps bounds, and stays finite", () => {
  const spring = new Spring1D(0, { omega: 18, zeta: 0.35, maxAbs: 2 });
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    const v = spring.step(1, 1 / 60);
    assert.ok(Number.isFinite(v));
    assert.ok(Math.abs(v) <= 2);
    if (v > peak) peak = v;
  }
  assert.ok(peak > 1.08, `expected under-damped overshoot, got peak=${peak}`);
  assert.ok(Math.abs(spring.value - 1) < 0.05, `expected settle near 1, got ${spring.value}`);

  // NaN / huge dt / huge external accel remain bounded and finite
  spring.step(Number.NaN, 5, Number.POSITIVE_INFINITY);
  assert.ok(Number.isFinite(spring.value));
  assert.ok(Number.isFinite(spring.velocity));
  assert.ok(Math.abs(spring.value) <= 2);
});

test("Spring2D steps coupled axes and responds to velocity impulses", () => {
  const s = new Spring2D(0, 0, { omega: 16, zeta: 0.4, maxAbs: 1.5 });
  s.impulse(4, -3);
  const first = s.step(0, 0, 1 / 60);
  assert.ok(first.x > 0.02);
  assert.ok(first.y < -0.02);
  for (let i = 0; i < 120; i++) s.step(0, 0, 1 / 60);
  assert.ok(Math.abs(s.x.value) < 0.02);
  assert.ok(Math.abs(s.y.value) < 0.02);
});

test("SecondaryMotionSolver generates opposing inertial lag on host motion and rings after stop", () => {
  const solver = new SecondaryMotionSolver({ omega: 16, zeta: 0.35 });
  const makeFrame = (x, y, roll = 0) => ({
    shapes: [],
    anchors: [],
    bounds: { x: 0, y: 0, width: 320, height: 320 },
    mounts: headMounts({
      center: { x, y },
      radius: 80,
      top: 74,
      bottom: 74,
      visibility: 1,
      gaze: { yaw: 0, pitch: 0, roll },
      eyeSplit: 20,
    }),
  });

  // Prime at origin
  solver.step(makeFrame(160, 160, 0), 0);
  // Rapidly accelerate right (+x) -> inertial swayX should lag negatively (-x)
  let minSwayX = 0;
  for (let i = 1; i <= 12; i++) {
    const dyn = solver.step(makeFrame(160 + i * 5, 160, i * 0.04), 1 / 60);
    minSwayX = Math.min(minSwayX, dyn["head.crown"].swayX);
  }
  assert.ok(minSwayX < -0.05, `expected negative inertial lag, got ${minSwayX}`);

  // Hold still -> should overshoot positively (follow-through) then settle near 0
  let maxFollowThrough = -Infinity;
  let lastDyn = {};
  for (let i = 0; i < 120; i++) {
    lastDyn = solver.step(makeFrame(220, 160, 0.48), 1 / 60);
    maxFollowThrough = Math.max(maxFollowThrough, lastDyn["head.crown"].swayX);
  }
  assert.ok(
    maxFollowThrough > 0.02,
    `expected positive follow-through on abrupt stop, got ${maxFollowThrough}`,
  );
  assert.ok(
    Math.abs(lastDyn["head.crown"].swayX) < 0.03,
    `expected spring to settle, got ${lastDyn["head.crown"].swayX}`,
  );

  // reducedMotion immediately zeroes dynamics
  const reduced = solver.step(makeFrame(220, 160, 0.48), 1 / 60, true);
  assert.deepEqual(reduced, {});
});

test("composeAttachments applies spring dynamics cleanly and preserves deterministic output when omitted", () => {
  const springEar = defineAttachment({
    id: "test-spring-ear",
    version: 1,
    name: "Test Spring Ear",
    mount: "head.sides",
    slot: "head.overlay",
    scene: {
      version: 1,
      nodes: [
        {
          id: "ear-tip",
          member: "left",
          motion: { kind: "spring", weight: 1.4, bend: 1.2, squash: 0.4, pivot: [0, 0] },
          geometry: { kind: "ellipse", cx: 0, cy: -0.45, rx: 0.2, ry: 0.4 },
          attrs: { fill: "ink" },
        },
      ],
    },
  });

  const engine = new PetEngine(bloubRig, bloubSkin);
  const frame = engine.sample(1.2);
  const staticA = composeAttachments(frame, [{ id: "ear", attachment: springEar }], 1.2);
  const staticB = composeAttachments(frame, [{ id: "ear", attachment: springEar }], 1.2);
  assert.deepEqual(staticA, staticB);

  const dynamic = composeAttachments(
    frame,
    [{ id: "ear", attachment: springEar }],
    1.2,
    {
      "head.sides/left": { swayX: 0.55, swayY: 0.25, twist: 0.42, squash: 0.18 },
    },
  );
  const sStatic = staticA.shapes.find((s) => s.id === "attachment-ear-ear-tip");
  const sDyn = dynamic.shapes.find((s) => s.id === "attachment-ear-ear-tip");
  assert.ok(sStatic && sDyn);
  assert.notDeepEqual(sStatic.attrs, sDyn.attrs, "spring dynamics must visibly deform the attachment");
});
