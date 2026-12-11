import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MOFLI_JSON_SCHEMAS,
  PetEngine,
  PetRegistry,
  SCENE_SIGNAL_NAMES,
  buildAiAuthoringPrompt,
  composeAttachments,
  defineDeclarativeAttachment,
  sanitizeCreatureBundle,
  sanitizeDeclarativeAttachment,
  sanitizeSurfaceMarkings,
  validateDeclarativeAttachment,
} from "@mofli/core";
import {
  BLOUB_CONTOUR_BASES,
  bloubRig,
  compileBloubContour,
  grovePack,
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
      assert.equal(s.transform.length, 6, `${label}: invalid transform on ${s.id}`);
      assert.ok(s.transform.every(Number.isFinite), `${label}: non-finite transform on ${s.id}`);
    }
  }
}

/** Pure-JSON custom interactive Bubble Tea prop (zero JS functions!). */
const BOBA_PROP_JSON = {
  version: 1,
  id: "ai-prop-boba",
  name: "Bubble Tea Cup",
  mount: "character.prop",
  slot: "stage.under-hands",
  parameters: {
    size: { min: 0.7, max: 1.3, default: 1.0 },
  },
  scaleParameter: "size",
  hitArea: { x: 0, y: 0.36, radius: 0.42 },
  handGuide: {
    mount: "character.prop",
    restStrength: 0.9,
    leftRest: { rest: { x: -0.34, y: 0.42 }, tilt: 0.12 },
    rightRest: { rest: { x: 0.34, y: 0.42 }, tilt: -0.12 },
  },
  states: [
    {
      id: "sip",
      label: "Sip Boba",
      defaultIntensity: 0.85,
      defaultTempo: 1.0,
      petReaction: {
        headPitch: 0.16,
        bodyBounce: 0.25,
        rhythmHz: 1.4,
        faceCue: "cozy",
        handDrive: 0.4,
        handPattern: "hold",
      },
    },
    {
      id: "shake",
      label: "Shake Boba",
      defaultIntensity: 1.0,
      defaultTempo: 1.8,
      petReaction: {
        headSway: 0.75,
        bodyBounce: 0.65,
        rhythmHz: 3.0,
        faceCue: "excited",
        handDrive: 0.9,
        handPattern: "alternate",
      },
    },
  ],
  scene: {
    version: 1,
    variables: {
      shakeOff: {
        op: "mul",
        args: [
          { op: "sin", args: [{ op: "mul", args: [{ signal: "prop.phase" }, 6.283] }] },
          { op: "mul", args: [{ propState: "shake" }, 0.08] },
        ],
      },
      sipLift: {
        op: "mul",
        args: [{ propState: "sip" }, -0.1],
      },
    },
    nodes: [
      {
        id: "cup-body",
        geometry: {
          kind: "roundedPolygon",
          points: [
            [-0.22, 0.16, 0.06],
            [0.22, 0.16, 0.06],
            [0.16, 0.62, 0.06],
            [-0.16, 0.62, 0.06],
          ],
        },
        attrs: { fill: "#f6e7d8", stroke: "ink", "stroke-width": 0.045 },
      },
      {
        id: "cup-lid",
        geometry: { kind: "rect", x: -0.25, y: 0.11, width: 0.5, height: 0.08, rx: 0.04 },
        attrs: { fill: "paper", stroke: "ink", "stroke-width": 0.04 },
      },
      {
        id: "straw",
        geometry: { kind: "rect", x: -0.035, y: -0.1, width: 0.07, height: 0.24, rx: 0.025 },
        attrs: { fill: "#e85d75", stroke: "ink", "stroke-width": 0.036 },
      },
      {
        id: "pearl-1",
        geometry: { kind: "ellipse", cx: -0.07, cy: 0.52, rx: 0.045, ry: 0.045, z: 0.08 },
        attrs: { fill: "#3b2314" },
      },
      {
        id: "pearl-2",
        geometry: { kind: "ellipse", cx: 0.06, cy: 0.54, rx: 0.045, ry: 0.045, z: 0.08 },
        attrs: { fill: "#3b2314" },
      },
    ],
    channels: [
      {
        path: ["nodes", 2, "geometry", "y"],
        value: { op: "add", args: [-0.1, { variable: "sipLift" }] },
      },
      {
        path: ["nodes", 3, "geometry", "cx"],
        value: { op: "add", args: [-0.07, { variable: "shakeOff" }] },
      },
      {
        path: ["nodes", 4, "geometry", "cy"],
        value: {
          op: "sub",
          args: [0.54, { op: "abs", args: [{ variable: "shakeOff" }] }],
        },
      },
    ],
  },
};

/** Pure-JSON custom floating Star Halo accessory. */
const STAR_HALO_JSON = {
  version: 1,
  id: "ai-star-halo",
  name: "Star Halo",
  mount: "head.crown",
  slot: "head.overlay",
  scene: {
    version: 1,
    nodes: [
      {
        id: "halo-ring",
        geometry: { kind: "ellipse", cx: 0, cy: -0.24, rx: 0.42, ry: 0.14, plane: "xz" },
        attrs: { fill: "none", stroke: "#f5a623", "stroke-width": 0.06 },
        motion: { kind: "bounce", amplitude: 0.05, frequency: 2.2 },
      },
      {
        id: "halo-gem",
        geometry: { kind: "ellipse", cx: 0, cy: -0.34, rx: 0.07, ry: 0.07, z: 0.1 },
        attrs: { fill: "#fbbf24", stroke: "ink", "stroke-width": 0.032 },
        motion: { kind: "bounce", amplitude: 0.05, frequency: 2.2 },
      },
    ],
  },
};

test("Declarative BloubContourSpec compiles all 10 base silhouettes + mirrored features and renders cleanly without hand-coded 64-point arrays", () => {
  const signatures = new Set();
  for (const base of BLOUB_CONTOUR_BASES) {
    const radii = compileBloubContour({ base });
    assert.equal(radii.length, 64, `${base}: 64 polar samples`);
    for (let i = 0; i < 64; i++) {
      assert.ok(radii[i] >= 0.42 && radii[i] <= 1.65, `${base}[${i}] in bounds`);
      assert.ok(
        Math.abs(radii[i] - radii[(i + 1) % 64]) <= 0.28,
        `${base}[${i}] smooth adjacent step`,
      );
    }
    signatures.add(radii.map((r) => r.toFixed(2)).join(","));
  }
  assert.equal(signatures.size, BLOUB_CONTOUR_BASES.length, "all 10 base silhouettes are visually distinct");

  // Mirrored cat-ear feature creates symmetric left & right peaks across the vertical axis
  const catMochi = compileBloubContour({
    base: "squircle",
    flatBottom: 0.14,
    features: [{ angle: -52, height: 0.34, width: 14, mirror: true }],
  });
  const rightEarIdx = Math.round(((360 - 52) / 360) * 64) % 64;
  const leftEarIdx = Math.round((232 / 360) * 64) % 64;
  const topMidIdx = Math.round((270 / 360) * 64) % 64;
  assert.ok(catMochi[rightEarIdx] > catMochi[topMidIdx] + 0.08, "right ear peak protrudes above top crown");
  assert.ok(catMochi[leftEarIdx] > catMochi[topMidIdx] + 0.08, "mirrored left ear peak protrudes above top crown");
  assert.ok(Math.abs(catMochi[rightEarIdx] - catMochi[leftEarIdx]) < 0.06, "mirrored ears are symmetric");

  // Brand-new AI Skin using ONLY shapeSpec (no contour array, no 19 expression pairs, no shape>=8 hack!)
  const cloudSkin = {
    version: 1,
    id: "ai-cloud-spirit",
    name: "Cloud Spirit",
    rig: "bloub-reference",
    colors: { body: "#dbeafe", paper: "#f8fafc" },
    variants: { material: "fluffy", eyes: "solid", hands: "paws", temperament: "mellow" },
    design: {
      version: 1,
      motion: "mellow",
      shapeSpec: { base: "cloud", flatBottom: 0.14 },
    },
    markings: [
      {
        id: "blush-l",
        slot: "body.surface",
        mode: "fill",
        color: "#f9a8d4",
        opacity: 0.78,
        points: [
          { x: -0.52, y: 0.14 },
          { x: -0.36, y: 0.14 },
          { x: -0.36, y: 0.24 },
          { x: -0.52, y: 0.24 },
        ],
      },
    ],
  };

  const engine = new PetEngine(bloubRig, cloudSkin, { pose: { state: 0 } });
  const idle = engine.sample(0.6);
  assertFiniteFrame(idle, "ai-cloud-idle");
  const cloudBody = idle.shapes.find((s) => s.id === "paper-body")?.attrs.d;
  const circleEngine = new PetEngine(
    bloubRig,
    { ...cloudSkin, design: { version: 1, motion: "mellow", shapeSpec: { base: "circle" } } },
    { pose: { state: 0 } },
  );
  assert.notEqual(cloudBody, circleEngine.sample(0.6).shapes.find((s) => s.id === "paper-body")?.attrs.d);

  // Inherits soft-body contact squish & semantic intents cleanly
  engine.setContact({ nx: 1, ny: 0, depth: 0.7 }, 0.7);
  engine.react("happy", 0.7, 1.5);
  assertFiniteFrame(engine.sample(0.9), "ai-cloud-happy-squish");
});

test("Pure-JSON DeclarativeAttachmentData supports custom accessories, interactive props, live runtime signals, and strict security validation", () => {
  const boba = defineDeclarativeAttachment(BOBA_PROP_JSON);
  assert.equal(boba.id, "ai-prop-boba");
  assert.equal(boba.states?.length, 2);
  assert.ok(boba.handGuide?.leftRest && boba.handGuide?.rightRest);
  assert.ok(boba.hitArea && "radius" in boba.hitArea);

  const registry = new PetRegistry().registerPacks(grovePack);
  registry.registerAttachmentData(BOBA_PROP_JSON);
  registry.registerAttachmentData(STAR_HALO_JSON);

  const resolved = registry.resolve({
    version: 1,
    skin: {
      version: 1,
      id: "ai-onigiri",
      name: "Onigiri",
      rig: "bloub-reference",
      colors: { body: "#f8fafc", paper: "#fefce8" },
      variants: { material: "felt", eyes: "solid", hands: "paws" },
      design: { version: 1, motion: "steady", shapeSpec: { base: "onigiri" } },
      markings: [
        {
          id: "nori-wrap",
          slot: "body.surface",
          mode: "fill",
          color: "#1e293b",
          opacity: 0.96,
          points: [
            { x: -0.34, y: 0.42 },
            { x: 0.34, y: 0.42 },
            { x: 0.38, y: 0.96 },
            { x: -0.38, y: 0.96 },
          ],
        },
      ],
    },
    rigConfig: {},
    pose: { state: 0 },
    attachments: [
      { id: "halo", type: "ai-star-halo", version: 1 },
      { id: "boba", type: "ai-prop-boba", version: 1 },
    ],
  });

  // Discovers pure-JSON prop states automatically!
  assert.deepEqual(
    resolved.engine.getPropStates().map((s) => s.id),
    ["sip", "shake"],
  );

  // Idle frame vs active "shake" prop state animates pure-JSON channels via prop.phase & propState!
  const fIdle = composeAttachments(resolved.engine.sample(0.2), resolved.instances, 0.2);
  assertFiniteFrame(fIdle, "ai-boba-idle");
  assert.ok(fIdle.attachmentHits?.some((h) => h.type === "ai-prop-boba"), "pure-JSON hitArea emits hit target");

  resolved.engine.setPropState("shake", 0.3);
  const fShake1 = composeAttachments(resolved.engine.sample(0.45), resolved.instances, 0.45);
  const fShake2 = composeAttachments(resolved.engine.sample(0.62), resolved.instances, 0.62);
  assertFiniteFrame(fShake1, "ai-boba-shake-1");
  assertFiniteFrame(fShake2, "ai-boba-shake-2");
  const pearl1 = fShake1.shapes.find((s) => s.id.includes("pearl-1"))?.attrs.d;
  const pearl2 = fShake2.shapes.find((s) => s.id.includes("pearl-1"))?.attrs.d;
  assert.ok(pearl1 && pearl2 && pearl1 !== pearl2, "prop.phase + propState channels animate pure-JSON prop dynamically");

  // Strict security & validation rejections
  assert.throws(
    () => validateDeclarativeAttachment({ ...STAR_HALO_JSON, scene: () => ({ version: 1, nodes: [] }) }),
    /pure JSON/,
  );
  assert.throws(
    () =>
      validateDeclarativeAttachment({
        ...STAR_HALO_JSON,
        scene: {
          ...STAR_HALO_JSON.scene,
          channels: [{ path: ["nodes", "__proto__", "polluted"], value: 1 }],
        },
      }),
    /channel path/,
  );
  assert.throws(
    () =>
      validateDeclarativeAttachment({
        ...STAR_HALO_JSON,
        scene: {
          version: 1,
          nodes: [
            {
              id: "bad",
              geometry: { kind: "ellipse", cx: 0, cy: 0, rx: 0.2, ry: 0.2 },
              attrs: { fill: "url(javascript:alert(1))" },
            },
          ],
        },
      }),
    /Invalid/,
  );
  assert.throws(
    () =>
      validateDeclarativeAttachment({
        ...STAR_HALO_JSON,
        scene: {
          ...STAR_HALO_JSON.scene,
          channels: [{ path: ["nodes", 0, "geometry", "cx"], value: { signal: "unknown.hack" } }],
        },
      }),
    /Invalid scene/,
  );
});

test("CreatureBundle atomic resolveBundle, MOFLI_JSON_SCHEMAS, sanitizeCreatureBundle, and buildAiAuthoringPrompt work end-to-end", () => {
  const registry = new PetRegistry().registerPacks(grovePack);
  const initialCount = registry.listAttachments().length;

  // 1. Atomic rollback: broken bundle with 1 valid custom attachment + 1 broken ref never mutates registry
  assert.throws(() =>
    registry.resolveBundle(
      {
        version: 1,
        attachments: [STAR_HALO_JSON],
        config: {
          version: 1,
          skin: { version: 1, id: "bad-skin", name: "Bad", rig: "bloub-reference", colors: {} },
          rigConfig: {},
          pose: {},
          attachments: [{ id: "missing", type: "does-not-exist", version: 1 }],
        },
      },
      { register: true },
    ),
  );
  assert.equal(registry.listAttachments().length, initialCount, "failed resolveBundle never mutates registry");

  // 2. Messy LLM output gets deterministically repaired by sanitizeCreatureBundle + resolves cleanly!
  const messyLlmOutput = {
    version: 1,
    attachments: [
      {
        ...STAR_HALO_JSON,
        id: "AI Star Halo!!",
        extraLlmNotes: "shiny crown",
        scene: {
          version: 1,
          nodes: [
            {
              id: "ring",
              geometry: { kind: "ellipse", cx: 0, cy: -0.25, rx: 0.4, ry: 0.14, plane: "xz" },
              attrs: { fill: "none", stroke: "#fa0", "stroke-width": 4, opacity: 1.8 },
            },
          ],
        },
      },
      BOBA_PROP_JSON,
    ],
    config: {
      version: 1,
      skin: {
        version: 1,
        id: "Cozy Toast!!",
        name: "Cozy Toast",
        rig: "bloub-reference",
        colors: { body: "#d9a", paper: "#fff" },
        variants: { material: "felt", hands: "paws", nonexistent: "foo" },
        design: {
          version: 1,
          motion: "mellow",
          shapeSpec: { base: "toast", flatBottom: 0.99 },
        },
        markings: [
          {
            id: "Strawberry Jam!",
            slot: "invalid.slot",
            mode: "fill",
            color: "#e45",
            opacity: 1.5,
            points: [
              { x: -0.4, y: -1.4 },
              { x: 0.4, y: -0.2 },
              { x: 0.2, y: 0.3 },
            ],
          },
        ],
      },
      rigConfig: { bodyWidth: 9.9, unknownSlider: 42 },
      pose: { state: 0 },
      attachments: [
        { id: "h1", type: "ai-star-halo", version: 1 },
        { id: "p1", type: "ai-prop-boba", version: 1 },
      ],
    },
  };

  const { bundle, warnings } = sanitizeCreatureBundle(messyLlmOutput, registry);
  assert.ok(warnings.length >= 5, `expected helpful sanitizer warnings, got ${warnings.length}`);
  assert.equal(bundle.config.skin.id, "cozy-toast");
  assert.equal(bundle.config.skin.colors.body, "#dd99aa");
  assert.equal(bundle.config.skin.colors.paper, "#ffffff");
  assert.equal(bundle.config.rigConfig.bodyWidth, 1.32);
  assert.equal(bundle.config.skin.markings[0].slot, "body.surface");
  assert.equal(bundle.config.skin.markings[0].opacity, 1);
  assert.equal(bundle.config.skin.markings[0].points[0].y, -1);
  const rescuedSw = bundle.attachments[0].scene.nodes[0].attrs["stroke-width"];
  assert.ok(rescuedSw > 0.04 && rescuedSw < 0.12, `expected pixel-scale stroke-width rescue, got ${rescuedSw}`);

  // Register and render sanitized bundle end-to-end
  const resolved = registry.resolveBundle(bundle, { register: true });
  assert.equal(resolved.customAttachments.length, 2);
  assert.equal(registry.listAttachments().length, initialCount + 2);
  const frame = composeAttachments(resolved.engine.sample(0.5), resolved.instances, 0.5);
  assertFiniteFrame(frame, "sanitized-ai-toast-bundle");

  // 3. Schema exports & live prompt manifest
  for (const key of ["surfaceMark", "contourSpec", "declarativeAttachment", "petConfig", "creatureBundle"]) {
    assert.equal(MOFLI_JSON_SCHEMAS[key].type, "object");
    assert.ok(MOFLI_JSON_SCHEMAS[key].$schema.includes("2020-12"));
  }
  assert.deepEqual([...MOFLI_JSON_SCHEMAS.runtimeSignals], [...SCENE_SIGNAL_NAMES]);

  const prompt = buildAiAuthoringPrompt(registry);
  assert.ok(prompt.includes("bloub-reference"));
  assert.ok(prompt.includes("shapeSpec"));
  assert.ok(prompt.includes("prop.phase"));
  assert.ok(prompt.includes("ai-prop-boba"));

  // Standalone sanitizers
  const mRes = sanitizeSurfaceMarkings([{ id: "Dot 1", slot: "x", color: "#0af", opacity: 2, points: [{ x: 0, y: 0 }, { x: 2, y: 0 }] }]);
  assert.equal(mRes.markings[0].color, "#00aaff");
  assert.equal(mRes.markings[0].points[1].x, 1);
  const aRes = sanitizeDeclarativeAttachment({ ...STAR_HALO_JSON, bogus: 123 });
  assert.equal(aRes.attachment.id, "ai-star-halo");
  assert.ok(aRes.warnings.some((w) => w.includes("bogus")));
});
