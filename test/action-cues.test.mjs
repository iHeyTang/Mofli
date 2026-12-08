import { test } from "node:test";
import assert from "node:assert/strict";
import { PetEngine, composeAttachments } from "@mofli/core";
import { bloubRig, bloubStates } from "@mofli/grove/rigs/bloub";
import { bloubSkin } from "@mofli/grove/skins/bloub";
import { doughSkin } from "@mofli/grove/skins/mofli-dough";
import { parts as groveParts } from "@mofli/grove/accessories";

const byId = (id) => groveParts.find((p) => p.attachment.id === id).attachment;
const catEars = byId("cat-ears");
const witchHat = byId("witch-hat");
const headphones = byId("headphones");
const halo = byId("halo");

const CUE_IDS = [
  "focus-pulse",
  "work-pump",
  "victory-hop",
  "startled-recoil",
  "idea-rise",
  "question-peek",
  "doze-nod",
  "cuddle-lean",
  "happy-dance",
  "wake-shake",
  "sorry-bow",
];

test("notification dot and halo always render above worn head.overlay accessories", () => {
  const notify = bloubStates.find((s) => s.id === "notify");
  assert.ok(notify);
  const engine = new PetEngine(bloubRig, doughSkin, {
    pose: { state: notify.index },
  });
  const base = engine.sample(notify.posterTime);
  const composed = composeAttachments(
    base,
    [
      { id: "cat-ears", attachment: catEars },
      { id: "witch-hat", attachment: witchHat },
    ],
    notify.posterTime,
  );
  const lastAttachment = composed.shapes.findLastIndex((s) =>
    s.id.startsWith("attachment-"),
  );
  const haloIdx = composed.shapes.findIndex(
    (s) => s.id === "notification-halo",
  );
  const dotIdx = composed.shapes.findIndex((s) => s.id === "notification");
  assert.ok(lastAttachment >= 0);
  assert.ok(haloIdx > lastAttachment, "notification halo must sit above accessories");
  assert.ok(dotIdx > haloIdx, "notification dot must sit above halo");
});

test("all eleven action signifier cues render finite foreground shapes above accessories and respect expression overrides", () => {
  for (const id of CUE_IDS) {
    const state = bloubStates.find((s) => s.id === id);
    assert.ok(state, `Missing state ${id}`);
    const engine = new PetEngine(bloubRig, doughSkin, {
      pose: { state: state.index, expression: -1 },
    });
    for (const reduced of [false, true]) {
      const frame = engine.sample(state.posterTime, reduced);
      assert.ok(!/NaN|Infinity/.test(JSON.stringify(frame)), `${id} finite`);
      const composed = composeAttachments(
        frame,
        [
          { id: "headphones", attachment: headphones },
          { id: "halo", attachment: halo },
        ],
        state.posterTime,
      );
      const lastAttachment = composed.shapes.findLastIndex((s) =>
        s.id.startsWith("attachment-"),
      );
      const firstCue = composed.shapes.findIndex((s) =>
        s.id.startsWith("cue-"),
      );
      assert.ok(lastAttachment >= 0);
      assert.ok(
        firstCue > lastAttachment,
        `${id}: cue shapes must render above accessories (${firstCue} > ${lastAttachment})`,
      );
      const allowedAttrs = new Set(["d","fill","stroke","stroke-width","stroke-linecap","stroke-linejoin","opacity","cx","cy","rx","ry","x","y","width","height","x1","y1","x2","y2"]);
      for (const shape of composed.shapes.filter((s) => s.id.startsWith("cue-"))) {
        for (const key of Object.keys(shape.attrs)) {
          assert.ok(allowedAttrs.has(key), `${id}/${shape.id}: unsupported SVG attr ${key}`);
        }
      }
    }
  }

  // Explicit expression overrides a cue action's default expression while keeping the cue.
  const sleep = bloubStates.find((s) => s.id === "doze-nod");
  const defaultSleep = new PetEngine(bloubRig, doughSkin, {
    pose: { state: sleep.index, expression: -1 },
  }).sample(sleep.posterTime, true);
  const heartSleep = new PetEngine(bloubRig, doughSkin, {
    pose: { state: sleep.index, expression: 17 },
  }).sample(sleep.posterTime, true);
  assert.notEqual(
    JSON.stringify(defaultSleep.resources[0]),
    JSON.stringify(heartSleep.resources[0]),
  );
  assert.ok(heartSleep.shapes.some((s) => s.id.startsWith("cue-z-")));
});

test("all four Studio FX actions preserve character silhouettes, keep accessories, and loop endlessly", () => {
  const FX_IDS = ["orbit-warmup", "joy-twirl", "boot-pulse", "dream-float"];
  const allowedAttrs = new Set(["d","fill","stroke","stroke-width","stroke-linecap","stroke-linejoin","opacity","cx","cy","rx","ry","x","y","width","height","x1","y1","x2","y2"]);
  for (const id of FX_IDS) {
    const state = bloubStates.find((s) => s.id === id);
    assert.ok(state, `Missing FX state ${id}`);
    assert.equal(state.supportsExpression, true, `${id} should support expression layering`);
    const mallow = new PetEngine(bloubRig, doughSkin, {
      pose: { state: state.index, expression: -1 },
    });
    const bloub = new PetEngine(bloubRig, bloubSkin, {
      pose: { state: state.index, expression: -1 },
    });
    const earlyT = state.duration * 0.28;
    const lateT = earlyT + state.duration * 3;
    const mallowEarly = mallow.sample(earlyT);
    const mallowLate = mallow.sample(lateT);
    const bloubLate = bloub.sample(lateT);

    // Character contour stays Mallow — never morphs into Bloub circle after multiple cycles
    const bodyOf = (frame) => frame.shapes.find((s) => s.id === "paper-body")?.attrs.d;
    assert.notEqual(bodyOf(mallowLate), bodyOf(bloubLate), `${id} must retain Mallow contour after 3 loops`);

    // FX shapes stay alive and visibly present after 3 full cycles (never fade out)
    const fxEarly = mallowEarly.shapes.filter((s) => s.id.startsWith("fx-"));
    const fxLate = mallowLate.shapes.filter((s) => s.id.startsWith("fx-"));
    assert.ok(fxEarly.length > 0, `${id} early frame has fx shapes`);
    assert.ok(fxLate.length > 0, `${id} late frame after 3 loops still has fx shapes`);
    assert.ok(fxLate.some((s) => Number(s.attrs.opacity ?? 1) > 0.3), `${id} remains visible after 3 loops`);

    // Worn accessories remain mounted between behind-body FX and front-of-body FX
    const composed = composeAttachments(
      mallowLate,
      [{ id: "cat-ears", attachment: catEars }],
      lateT,
    );
    const bodyIdx = composed.shapes.findIndex((s) => s.id === "paper-body");
    const firstAtt = composed.shapes.findIndex((s) => s.id.startsWith("attachment-"));
    const lastAtt = composed.shapes.findLastIndex((s) => s.id.startsWith("attachment-"));
    assert.ok(firstAtt >= 0 && lastAtt > bodyIdx, `${id}: cat ears must remain mounted`);
    assert.ok(
      composed.shapes.some((s, i) => s.id.startsWith("fx-") && i < bodyIdx),
      `${id}: has behind-body depth layer`,
    );
    assert.ok(
      composed.shapes.some((s, i) => s.id.startsWith("fx-") && i > lastAtt),
      `${id}: has front-of-body depth layer above accessories`,
    );
    for (const shape of composed.shapes.filter((s) => s.id.startsWith("fx-"))) {
      for (const key of Object.keys(shape.attrs)) {
        assert.ok(allowedAttrs.has(key), `${id}/${shape.id}: unsupported SVG attr ${key}`);
      }
    }
  }
});
