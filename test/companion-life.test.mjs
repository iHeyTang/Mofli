import test from "node:test";
import assert from "node:assert/strict";
import {
  PetEngine,
  PettingDetector,
  SEMANTIC_INTENTS,
} from "@mofli/core";
import { bloubRig, bloubSkin } from "@mofli/grove";

test("PettingDetector ignores straight pass-through and triggers on oscillating rubs", () => {
  const det = new PettingDetector();
  // Short straight pass-through inside silhouette should not trigger petting
  assert.equal(det.feed(100, 100, 0.0, { x: 0, y: -0.2 }), null);
  assert.equal(det.feed(115, 100, 0.05, { x: 0.1, y: -0.2 }), null);
  assert.equal(det.feed(130, 100, 0.1, { x: 0.2, y: -0.2 }), null);

  // Direction reversal (back-and-forth rub) triggers petting sample
  const rub = det.feed(110, 100, 0.16, { x: 0.05, y: -0.2 });
  assert.ok(rub, "expected direction reversal to trigger petting");
  assert.ok(rub.intensity > 0 && rub.intensity <= 1);
  assert.deepEqual(rub.point, { x: 0.05, y: -0.2 });

  // Leaving silhouette resets detector cleanly
  assert.equal(det.feed(10, 10, 0.2, undefined), null);
  assert.equal(det.feed(100, 100, 0.25, { x: 0, y: 0 }), null);
});

test("PetEngine petting builds smoothly, spawns Bloub heart cues, decays, and respects reducedMotion", () => {
  const engine = new PetEngine(bloubRig, bloubSkin, { pose: { state: 0 } });
  const before = engine.sample(1.0);
  assert.equal(
    before.shapes.some((s) => s.id.startsWith("life-heart-")),
    false,
  );

  engine.handle({ type: "pet", intensity: 0.85, point: { x: 0.25, y: -0.4 } }, 1.1);
  engine.handle({ type: "pet", intensity: 0.85, point: { x: -0.2, y: -0.4 } }, 1.2);
  engine.handle({ type: "pet", intensity: 0.85, point: { x: 0.2, y: -0.4 } }, 1.3);

  const during = engine.sample(1.35);
  assert.ok(
    during.shapes.some((s) => s.id.startsWith("life-heart-")),
    "expected petting hearts on Bloub frame",
  );

  // reducedMotion suppresses petting visuals
  const reduced = engine.sample(1.35, true);
  assert.equal(
    reduced.shapes.some((s) => s.id.startsWith("life-heart-")),
    false,
  );

  // Decays back to calm after a few seconds
  const later = engine.sample(7.0);
  assert.equal(
    later.shapes.some((s) => s.id.startsWith("life-heart-")),
    false,
  );
});

test("idle-to-doze rhythm is opt-in (off by default) and smoothly transitions to sleep and wake", () => {
  // Default engine: auto-doze off -> never shows doze Z even at t=100
  const deterministic = new PetEngine(bloubRig, bloubSkin, { pose: { state: 0 } });
  const farFrame = deterministic.sample(100);
  assert.equal(
    farFrame.shapes.some((s) => s.id.startsWith("life-doze-z-")),
    false,
  );

  // Interactive engine with idleDozeAfter: 8s
  const companion = new PetEngine(bloubRig, bloubSkin, {
    pose: { state: 0 },
    idleDozeAfter: 8,
  });
  assert.equal(
    companion.sample(5).shapes.some((s) => s.id.startsWith("life-doze-z-")),
    false,
  );
  // After 8s + 4s ramp -> sleepiness > 0.7 -> Zzz cues appear
  const dozing = companion.sample(13);
  assert.ok(
    dozing.shapes.some((s) => s.id.startsWith("life-doze-z-")),
    "expected idle-doze Zzz cues after inactivity threshold",
  );

  // Waking via wake/tap clears sleepiness immediately
  companion.handle({ type: "wake" }, 13.5);
  const awake = companion.sample(13.6);
  assert.equal(
    awake.shapes.some((s) => s.id.startsWith("life-doze-z-")),
    false,
  );
});

test("semantic react() supports all intents, auto-expires with duration, and renders finite Bloub frames", () => {
  const engine = new PetEngine(bloubRig, bloubSkin, { pose: { state: 0 } });
  let t = 1;
  for (const intent of SEMANTIC_INTENTS) {
    engine.react(intent, t, intent === "idle" ? undefined : 1.5);
    const frame = engine.sample(t + 0.4);
    assert.ok(frame.shapes.length > 0, `expected rendered shapes for intent=${intent}`);
    if (intent === "speaking") {
      assert.ok(
        frame.shapes.some((s) => s.id.startsWith("life-voice-bar-")),
        "expected voice bars during speaking intent",
      );
    }
    t += 2;
  }

  // Timed intent expires back to normal after duration
  engine.react("speaking", t, 1.0);
  assert.ok(
    engine.sample(t + 0.4).shapes.some((s) => s.id.startsWith("life-voice-bar-")),
  );
  assert.equal(
    engine.sample(t + 1.5).shapes.some((s) => s.id.startsWith("life-voice-bar-")),
    false,
  );
});

test("audio events drive live voice bars and decay smoothly", () => {
  const engine = new PetEngine(bloubRig, bloubSkin, { pose: { state: 0 } });
  engine.handle({ type: "audio", level: 0.72, pulse: 0.45 }, 2.0);
  const live = engine.sample(2.05);
  assert.ok(
    live.shapes.some((s) => s.id.startsWith("life-voice-bar-")),
    "expected voice equalizer bars when audio level is active",
  );
  const quiet = engine.sample(3.5);
  assert.equal(
    quiet.shapes.some((s) => s.id.startsWith("life-voice-bar-")),
    false,
  );
});
