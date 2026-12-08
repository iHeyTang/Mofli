import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defineAttachment,
  renderAttachmentScene,
  headMounts,
  composeAttachments,
  PetEngine,
} from "@mofli/core";
import { bloubRig } from "@mofli/grove/rigs/bloub";
import { doughSkin } from "@mofli/grove/skins/mofli-dough";
const node = {
  id: "mark",
  geometry: { kind: "path", d: "M -.1 0 Q 0 -.2 .1 0 C .1 .1 -.1 .1 -.1 0 Z" },
  attrs: { fill: "#aaa" },
};
const ctx = {
  time: 0,
  project: ([x, y, z]) => ({ x: x * 100 + 10, y: y * 100 + 20, depth: z }),
  surface: ([x, y]) => ({ x: x * 100 + 10, y: y * 100 + 20, depth: 1 }),
};
test("plain JSON scene projects in the rig frame and both members follow yaw", () => {
  const nodes = ["left", "right"].map((member) => ({
    ...node,
    id: member,
    member,
    surface: true,
  }));
  const definition = JSON.parse(
    JSON.stringify({
      id: "marks",
      mount: "head.cheeks",
      slot: "head.overlay",
      scene: { version: 1, nodes },
    }),
  );
  const a = defineAttachment(definition),
    e = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 } });
  const render = (yaw) => {
    const frame = e.sample(0, true);
    frame.mounts = headMounts({
      center: { x: 0, y: 0 },
      radius: 100,
      top: 100,
      bottom: 100,
      visibility: 1,
      gaze: { yaw, pitch: 0, roll: 0 },
    });
    return composeAttachments(frame, [
      { id: "marks", attachment: a },
    ]).shapes.filter((s) => s.id.startsWith("attachment-"));
  };
  const front = render(0),
    turn = render(20);
  assert.equal(front.length, 2);
  assert.notEqual(front[0].attrs.d, front[1].attrs.d);
  for (let i = 0; i < 2; i++)
    assert.notEqual(front[i].attrs.d, turn[i].attrs.d);
});
test("shared sway preserves the local root and moves the tip deterministically", () => {
  const scene = {
    version: 1,
    nodes: [
      {
        ...node,
        geometry: {
          kind: "polygon",
          points: [
            [0, 0, 0],
            [0, 0.6, 0],
            [0.1, 0.6, 0],
          ],
        },
        motion: { kind: "sway" },
      },
    ],
  };
  const a = renderAttachmentScene(scene, ctx),
    b = renderAttachmentScene(scene, { ...ctx, time: 1 });
  assert.equal(a[0].attrs.d.split(" L")[0], b[0].attrs.d.split(" L")[0]);
  assert.notEqual(a[0].attrs.d, b[0].attrs.d);
  assert.deepEqual(b, renderAttachmentScene(scene, { ...ctx, time: 1 }));
});
test("solid faces sort back to front and cull by projected winding", () => {
  const face = (z) => ({
    fill: "#aaa",
    points: [
      [0, 0, z],
      [0, 1, z],
      [1, 0, z],
    ],
  });
  const shapes = renderAttachmentScene(
    {
      version: 1,
      nodes: [
        {
          kind: "mesh",
          id: "surface-",
          cull: "negative",
          faces: [face(1), face(-1)],
        },
      ],
    },
    ctx,
  );
  assert.deepEqual(
    shapes.map((s) => s.id),
    ["surface-1", "surface-0"],
  );
  assert.ok(shapes.every((s) => s.attrs.opacity === 1));
  const reversed = renderAttachmentScene(
    {
      version: 1,
      nodes: [{ kind: "mesh", id: "f", cull: "positive", faces: [face(0)] }],
    },
    ctx,
  );
  assert.equal(reversed[0].attrs.opacity, 0);
});
test("author mistakes fail instead of silently changing the silhouette", () => {
  const render = (geometry) =>
    renderAttachmentScene({ version: 1, nodes: [{ ...node, geometry }] }, ctx);
  for (const d of [
    "M 0 0 A 1 1 0 0 1 1 1",
    "M 0 0 L 1",
    "L 0 0",
    "M 0 0 M 1 1",
  ])
    assert.throws(() => render({ kind: "path", d }));
  assert.throws(() =>
    render({
      kind: "polygon",
      points: [
        [NaN, 0, 0],
        [0, 1, 0],
        [1, 0, 0],
      ],
    }),
  );
  assert.throws(
    () => renderAttachmentScene({ version: 1, nodes: [node, node] }, ctx),
    /Duplicate/,
  );
  assert.throws(
    () =>
      defineAttachment({
        id: "x",
        mount: "x",
        slot: "x",
        scaleParameter: "missing",
        scene: { version: 1, nodes: [] },
      }),
    /scale/,
  );
});
test("procedural author receives only time and resolved parameters", () => {
  let input;
  const a = defineAttachment({
    id: "x",
    mount: "x",
    slot: "x",
    scene: (i) => {
      input = i;
      return { version: 1, nodes: [node] };
    },
  });
  a.sample(ctx, {});
  assert.deepEqual(Object.keys(input).sort(), ["parameters", "time"]);
});
test("stroke, open paths, polylines, bridges, sway pivots, and semantic palette tokens work cleanly", () => {
  const memberCtx = {
    time: 0.7,
    palette: { ink: "#111111", paper: "#fafafa" },
    project: ([x, y, z], member) => ({
      x: (member === "left" ? -30 : member === "right" ? 30 : 0) + x * 100,
      y: y * 100,
      depth: z,
    }),
    surface: ([x, y]) => ({ x: x * 100, y: y * 100, depth: 1 }),
  };
  const shapes = renderAttachmentScene(
    {
      version: 1,
      nodes: [
        {
          id: "open-wire",
          geometry: { kind: "path", d: "M -0.1 0 L 0.1 0" },
          attrs: { stroke: "paper", "stroke-width": 0.03, "stroke-linecap": "round" },
        },
        {
          id: "bridge",
          geometry: {
            kind: "bridge",
            from: { member: "left", point: [0.1, 0, 0] },
            to: { member: "right", point: [-0.1, 0, 0] },
            arch: -0.05,
          },
          attrs: { stroke: "ink", "stroke-width": 0.02 },
        },
        {
          id: "chain",
          geometry: {
            kind: "polyline",
            points: [
              [0.2, 0.1, 0],
              [0.2, 0.5, 0],
            ],
          },
          attrs: { stroke: "paper", "stroke-width": 0.015 },
          motion: { kind: "sway", pivot: [0.2, 0.1] },
        },
      ],
    },
    memberCtx,
    1.2,
  );
  assert.equal(shapes[0].attrs.fill, "none");
  assert.equal(shapes[0].attrs.stroke, "#fafafa");
  assert.equal(shapes[0].attrs["stroke-width"], 3.6);
  assert.ok(!shapes[0].attrs.d.endsWith(" Z"));
  assert.equal(shapes[1].attrs.stroke, "#111111");
  assert.ok(shapes[1].attrs.d.startsWith("M-18.000 0.000"));
  assert.ok(shapes[1].attrs.d.endsWith("18.000 0.000"));
  const chainA = shapes[2].attrs.d.split(" L")[0];
  const chainB = renderAttachmentScene(
    {
      version: 1,
      nodes: [
        {
          id: "chain",
          geometry: {
            kind: "polyline",
            points: [
              [0.2, 0.1, 0],
              [0.2, 0.5, 0],
            ],
          },
          attrs: { stroke: "paper", "stroke-width": 0.015 },
          motion: { kind: "sway", pivot: [0.2, 0.1] },
        },
      ],
    },
    { ...memberCtx, time: 1.9 },
    1.2,
  )[0].attrs.d.split(" L")[0];
  assert.equal(chainA, chainB);
  assert.throws(() =>
    renderAttachmentScene(
      { version: 1, nodes: [{ id: "bad", geometry: { kind: "path", d: "M 0 0 L 1 0" }, attrs: {} }] },
      memberCtx,
    ),
  );
  assert.throws(() =>
    renderAttachmentScene(
      {
        version: 1,
        nodes: [{ id: "bad", geometry: { kind: "path", d: "M 0 0 L 1 0" }, attrs: { stroke: "ink", "stroke-width": -1 } }],
      },
      memberCtx,
    ),
  );
});

test("3D smooth vector primitives (xz ellipse, cylinder, dome, wave, curveZ, rotateY) respond to yaw and pitch", () => {
  const mkCtx = (gaze) => {
    const m = headMounts({
      center: { x: 0, y: 0 },
      radius: 100,
      top: 100,
      bottom: 100,
      visibility: 1,
      gaze,
    })["head.crown"];
    const v = m.volume;
    return {
      time: 0,
      palette: { ink: "#111111", paper: "#fafafa" },
      project: ([x, y, z]) => ({
        x: v.origin.x + v.scale * (x * v.right[0] + y * v.down[0] + z * v.forward[0]),
        y: v.origin.y + v.scale * (x * v.right[1] + y * v.down[1] + z * v.forward[1]),
        depth: (v.originDepth ?? 0) + x * v.right[2] + y * v.down[2] + z * v.forward[2],
      }),
      surface: ([x, y]) => ({ x: x * 100, y: y * 100, depth: 1 }),
    };
  };
  const scene = {
    version: 1,
    nodes: [
      {
        id: "halo",
        geometry: { kind: "ellipse", cx: 0, cy: -0.4, rx: 0.39, ry: 0.35, plane: "xz", tiltX: 0.34 },
        attrs: { stroke: "ink", "stroke-width": 0.04 },
      },
      {
        id: "hat",
        geometry: { kind: "cylinder", offset: [0, -0.15, 0.08], rBottom: 0.23, rTop: 0.27, yBottom: 0, yTop: -0.42, depthRatio: 0.86, tiltX: 0.3, round: 0.14, part: "silhouette" },
        attrs: { fill: "ink" },
      },
      {
        id: "band",
        geometry: { kind: "cylinder", offset: [0, -0.15, 0.08], rBottom: 0.24, rTop: 0.246, yBottom: -0.08, yTop: -0.145, depthRatio: 0.86, tiltX: 0.3, part: "frontBand" },
        attrs: { fill: "paper" },
      },
      {
        id: "crown-back",
        geometry: { kind: "cylinder", offset: [0, -0.1, 0.08], rBottom: 0.21, rTop: 0.27, yBottom: 0, yTop: -0.21, depthRatio: 0.86, tiltX: 0.32, wave: [5, 0.045], part: "backWall" },
        attrs: { fill: "ink" },
      },
      {
        id: "crown-front",
        geometry: { kind: "cylinder", offset: [0, -0.1, 0.08], rBottom: 0.21, rTop: 0.27, yBottom: 0, yTop: -0.21, depthRatio: 0.86, tiltX: 0.32, wave: [5, 0.045], part: "frontWall" },
        attrs: { fill: "ink" },
      },
      {
        id: "beret",
        geometry: { kind: "cylinder", offset: [0.02, -0.1, 0.08], rBottom: 0.28, rTop: 0.42, yBottom: 0, yTop: -0.11, bulge: 0.43, dome: 0.16, depthRatio: 0.88, tiltX: 0.3, tiltZ: 0.14, part: "silhouette" },
        attrs: { fill: "ink" },
      },
      {
        id: "collar",
        curveZ: -0.9,
        z: 0.02,
        geometry: { kind: "path", d: "M -0.35 0 L 0.35 0 L 0.35 0.1 L -0.35 0.1 Z" },
        attrs: { fill: "ink" },
      },
      {
        id: "leaf",
        rotateY: -0.45,
        geometry: { kind: "path", d: "M 0 0 L -0.3 -0.2 L -0.1 -0.3 Z" },
        attrs: { fill: "ink" },
      },
    ],
  };
  const yRange = (d) => {
    const ys = [...d.matchAll(/[ML]([-\d.]+)\s+([-\d.]+)/g)].map((m) => Number(m[2]));
    return Math.max(...ys) - Math.min(...ys);
  };
  const neutral = renderAttachmentScene(scene, mkCtx({ yaw: 0, pitch: 0, roll: 0 }));
  const down = renderAttachmentScene(scene, mkCtx({ yaw: 0, pitch: -22, roll: 0 }));
  const up = renderAttachmentScene(scene, mkCtx({ yaw: 0, pitch: 24, roll: 0 }));
  const left = renderAttachmentScene(scene, mkCtx({ yaw: -35, pitch: 0, roll: 0 }));
  assert.equal(neutral.length, 8);
  assert.ok(neutral.every((s) => s.attrs.d.endsWith(" Z")));
  // Looking down opens the XZ halo noticeably wider than neutral
  assert.ok(yRange(down[0].attrs.d) > yRange(neutral[0].attrs.d) * 1.4);
  // Looking up narrows the XZ halo compared to looking down
  assert.ok(yRange(up[0].attrs.d) < yRange(down[0].attrs.d) * 0.5);
  // All 3D primitives respond cleanly to yaw turns
  for (let i = 0; i < neutral.length; i++) {
    assert.notEqual(neutral[i].attrs.d, left[i].attrs.d);
  }
  // Validation rejects bad cylinder / depth values
  assert.throws(() =>
    renderAttachmentScene(
      { version: 1, nodes: [{ id: "bad-cyl", geometry: { kind: "cylinder", rBottom: 0, rTop: 0.2, yBottom: 0, yTop: -0.2 }, attrs: { fill: "ink" } }] },
      ctx,
    ),
  );
  assert.throws(() =>
    renderAttachmentScene(
      { version: 1, nodes: [{ id: "bad-round", geometry: { kind: "cylinder", rBottom: 0.2, rTop: 0.2, yBottom: 0, yTop: -0.2, round: 0.8 }, attrs: { fill: "ink" } }] },
      ctx,
    ),
  );
  assert.throws(() =>
    renderAttachmentScene(
      { version: 1, nodes: [{ id: "bad-z", curveZ: Infinity, geometry: { kind: "path", d: "M 0 0 L 1 0 L 0 1 Z" }, attrs: { fill: "ink" } }] },
      ctx,
    ),
  );
});

test("bounce motion anchors pivot, bends both upward and downward tips with squash-stretch, and validates bounds", () => {
  const mkScene = (points, motion) => ({
    version: 1,
    nodes: [
      {
        id: "ear",
        geometry: { kind: "polygon", points },
        attrs: { fill: "ink" },
        motion,
      },
    ],
  });
  const upward = mkScene(
    [
      [0, 0.04, 0],
      [-0.12, -0.5, 0],
      [0.12, -0.5, 0],
    ],
    { kind: "bounce", amplitude: 0.08, squash: 0.1, bend: 0.45, twitch: 0.14, pivot: [0, 0.04] },
  );
  const downward = mkScene(
    [
      [-0.04, 0.02, 0],
      [-0.25, 0.5, 0],
      [-0.05, 0.5, 0],
    ],
    { kind: "bounce", amplitude: 0.09, squash: 0.1, bend: 0.42, twitch: 0.14, pivot: [-0.04, 0.02] },
  );
  const up0 = renderAttachmentScene(upward, { ...ctx, time: 0 })[0].attrs.d;
  const upMid = renderAttachmentScene(upward, { ...ctx, time: 1.32 })[0].attrs.d;
  const upMid2 = renderAttachmentScene(upward, { ...ctx, time: 1.32 })[0].attrs.d;
  assert.equal(up0.split(" L")[0], upMid.split(" L")[0], "upward bounce locks pivot");
  assert.notEqual(up0, upMid, "upward bounce moves and squishes tip");
  assert.equal(upMid, upMid2, "bounce animation is deterministic");
  const dn0 = renderAttachmentScene(downward, { ...ctx, time: 0 })[0].attrs.d;
  const dnMid = renderAttachmentScene(downward, { ...ctx, time: 1.32 })[0].attrs.d;
  assert.equal(dn0.split(" L")[0], dnMid.split(" L")[0], "downward bounce locks pivot");
  assert.notEqual(dn0, dnMid, "downward bounce moves and squishes tip");
  // Pure bend (amplitude=0, squash=0) must still bend upward tips (unlike legacy sway)
  const pureBend = mkScene(
    [
      [0, 0, 0],
      [0, -0.55, 0],
      [0.05, -0.55, 0],
    ],
    { kind: "bounce", amplitude: 0, squash: 0, bend: 0.5, twitch: 0, pivot: [0, 0] },
  );
  assert.notEqual(
    renderAttachmentScene(pureBend, { ...ctx, time: 0.2 })[0].attrs.d,
    renderAttachmentScene(pureBend, { ...ctx, time: 1.1 })[0].attrs.d,
  );
  assert.throws(() =>
    renderAttachmentScene(
      mkScene([[0, 0, 0], [0, -0.3, 0], [0.1, -0.3, 0]], { kind: "bounce", squash: 0.8 }),
      ctx,
    ),
  );
  assert.throws(() =>
    renderAttachmentScene(
      mkScene([[0, 0, 0], [0, -0.3, 0], [0.1, -0.3, 0]], { kind: "bounce", bend: NaN }),
      ctx,
    ),
  );
});

test("true 3D ellipsoid, sphereHull, tube, cylinder rims, XZ arcs, behindDepth, and fadeDepth stay smooth across angles", () => {
  const mkCtx = (gaze, slots = ["head.behind", "head.overlay"]) => {
    const mounts = headMounts({
      center: { x: 0, y: 0 },
      radius: 100,
      top: 100,
      bottom: 100,
      visibility: 1,
      gaze,
    });
    const make = (m) => {
      const target = (member) => (member ? m.members[member] : m);
      return {
        time: 0,
        slots,
        palette: { ink: "#111111", paper: "#fafafa" },
        project: ([x, y, z], member) => {
          const v = target(member).volume;
          return {
            x: v.origin.x + v.scale * (x * v.right[0] + y * v.down[0] + z * v.forward[0]),
            y: v.origin.y + v.scale * (x * v.right[1] + y * v.down[1] + z * v.forward[1]),
            depth: (v.originDepth ?? 0) + x * v.right[2] + y * v.down[2] + z * v.forward[2],
          };
        },
        surface: ([x, y]) => ({ x: x * 100, y: y * 100, depth: 1 }),
      };
    };
    return { crown: make(mounts["head.crown"]), sides: make(mounts["head.sides"]) };
  };
  const xSpan = (d) => {
    const xs = [...d.matchAll(/[ML]([-\d.]+)\s+([-\d.]+)/g)].map((m) => Number(m[1]));
    return Math.max(...xs) - Math.min(...xs);
  };
  // 1. 3D ellipsoid, sphereHull, tube, and sculpt retain real 3D volume on hard turns, route far side to head.behind, and fade near crease
  const earScene = {
    version: 1,
    nodes: [
      { id: "flat-l", member: "left", geometry: { kind: "ellipse", cx: 0, cy: -0.2, rx: 0.2, ry: 0.25 }, attrs: { fill: "ink" } },
      { id: "ell-l", member: "left", behindDepth: -0.04, geometry: { kind: "ellipsoid", center: [-0.04, -0.08, -0.05], rx: 0.23, ry: 0.2, rz: 0.15 }, attrs: { fill: "ink" } },
      { id: "hull-l", member: "left", behindDepth: -0.04, geometry: { kind: "sphereHull", spheres: [[-0.14, 0.03, 0, 0.12], [0.09, -0.02, 0, 0.11], [-0.15, -0.24, -0.02, 0.095], [-0.05, -0.08, -0.1, 0.12]] }, attrs: { fill: "ink" } },
      { id: "tube-l", member: "left", behindDepth: -0.04, geometry: { kind: "tube", points: [[0.03, 0, 0.08, 0.08], [-0.22, 0.18, 0.13, 0.12], [-0.34, 0.39, 0.14, 0.175]] }, attrs: { fill: "ink" } },
      { id: "rim-r", member: "right", fadeDepth: [0.22, 0.42], geometry: { kind: "ellipsoid", center: [0.04, -0.08, -0.05], rx: 0.23, ry: 0.2, rz: 0.15 }, attrs: { stroke: "paper", "stroke-width": 0.04 } },
      { id: "sculpt-l", member: "left", behindDepth: -0.04, geometry: { kind: "sculpt", baseCap: 0.7, tipCap: 0.9, sections: [[0.02, 0.25, -0.03, 0.34, 0.15], [-0.04, 0.03, -0.02, 0.295, 0.14], [-0.11, -0.18, -0.02, 0.2, 0.105], [-0.145, -0.355, -0.03, 0.112, 0.072]] }, attrs: { fill: "ink" } },
      { id: "sculpt-edge", member: "left", behindDepth: -0.04, geometry: { kind: "sculpt", part: "innerEdge", edgeRange: [0.22, 0.92], sections: [[0.06, -0.01, 0.01, 0.14, 0.088], [-0.12, 0.1, 0.06, 0.155, 0.092], [-0.25, 0.3, 0.095, 0.185, 0.098], [-0.31, 0.52, 0.09, 0.195, 0.095], [-0.31, 0.67, 0.07, 0.155, 0.078]] }, attrs: { stroke: "paper", "stroke-width": 0.024 } },
    ],
  };
  const frontSides = renderAttachmentScene(earScene, mkCtx({ yaw: 0, pitch: 0, roll: 0 }).sides);
  const leftSides = renderAttachmentScene(earScene, mkCtx({ yaw: -35, pitch: 0, roll: 0 }).sides);
  assert.equal(frontSides[1].slot, undefined, "front ear stays in default overlay slot");
  assert.equal(leftSides[1].slot, "head.behind", "far ellipsoid routes automatically to head.behind");
  assert.equal(leftSides[2].slot, "head.behind", "far sphereHull routes automatically to head.behind");
  assert.equal(leftSides[3].slot, "head.behind", "far tube routes automatically to head.behind");
  assert.equal(leftSides[5].slot, "head.behind", "far sculpt routes automatically to head.behind");
  assert.ok(xSpan(leftSides[1].attrs.d) > xSpan(leftSides[0].attrs.d) + 8, "3D ellipsoid retains real thickness on turn");
  assert.ok(xSpan(leftSides[2].attrs.d) > xSpan(leftSides[0].attrs.d) + 8, "3D sphereHull retains real thickness on turn");
  assert.ok(xSpan(leftSides[3].attrs.d) > 25, "3D tube retains plump spherical lobe on turn");
  assert.ok(xSpan(leftSides[5].attrs.d) > xSpan(leftSides[0].attrs.d) + 8, "3D sculpt retains plump curved volume on turn");
  assert.ok(frontSides[5].attrs.d.endsWith(" Z"), "sculpt silhouette is a closed loop");
  assert.ok(!frontSides[6].attrs.d.endsWith(" Z"), "sculpt innerEdge is an open separation curve");
  assert.equal(frontSides[4].attrs.opacity, 0, "near-side fadeDepth rim stays hidden at front");
  assert.equal(leftSides[4].attrs.opacity ?? 1, 1, "near-side fadeDepth rim fades in when ear rotates forward");
  // Graceful fallback when a minimal rig lacks head.behind
  const noBehind = renderAttachmentScene(earScene, mkCtx({ yaw: -35, pitch: 0, roll: 0 }, ["head.overlay"]).sides);
  assert.equal(noBehind[1].slot, undefined);

  // 2. Cylinder topRim fades out when looking up, frontRim stays open, and XZ ellipse splits front/back arcs
  const crownScene = {
    version: 1,
    nodes: [
      { id: "top", geometry: { kind: "cylinder", offset: [0, -0.15, 0.08], rBottom: 0.23, rTop: 0.27, yBottom: 0, yTop: -0.4, depthRatio: 0.85, tiltX: 0.34, part: "topRim" }, attrs: { stroke: "paper", "stroke-width": 0.02 } },
      { id: "seam", geometry: { kind: "cylinder", offset: [0, -0.15, 0.08], rBottom: 0.23, rTop: 0.27, yBottom: 0, yTop: -0.4, depthRatio: 0.85, tiltX: 0.34, part: "frontRim" }, attrs: { stroke: "paper", "stroke-width": 0.02 } },
      { id: "halo-back", slot: "head.behind", geometry: { kind: "ellipse", cx: 0, cy: -0.44, rx: 0.39, ry: 0.24, z: 0.06, plane: "xz", tiltX: 0.58, arc: "back" }, attrs: { stroke: "ink", "stroke-width": 0.04 } },
      { id: "halo-front", geometry: { kind: "ellipse", cx: 0, cy: -0.44, rx: 0.39, ry: 0.24, z: 0.06, plane: "xz", tiltX: 0.58, arc: "front" }, attrs: { stroke: "ink", "stroke-width": 0.04 } },
    ],
  };
  const downCrown = renderAttachmentScene(crownScene, mkCtx({ yaw: 0, pitch: -20, roll: 0 }).crown);
  const upCrown = renderAttachmentScene(crownScene, mkCtx({ yaw: 0, pitch: 28, roll: 0 }).crown);
  assert.equal(downCrown[0].attrs.opacity ?? 1, 1, "topRim visible looking down");
  assert.equal(upCrown[0].attrs.opacity, 0, "topRim hidden looking up");
  assert.ok(!downCrown[1].attrs.d.endsWith(" Z"), "frontRim is an open arc");
  assert.equal(downCrown[2].slot, "head.behind");
  assert.equal(downCrown[3].slot, undefined);
  assert.notEqual(downCrown[2].attrs.d, downCrown[3].attrs.d);
  // Validation rejects invalid ellipsoid / sphereHull / tube / sculpt / fadeDepth / arc
  assert.throws(() => renderAttachmentScene({ version: 1, nodes: [{ id: "e", geometry: { kind: "ellipsoid", rx: 0, ry: 0.2, rz: 0.2 }, attrs: { fill: "ink" } }] }, ctx));
  assert.throws(() => renderAttachmentScene({ version: 1, nodes: [{ id: "s", geometry: { kind: "sphereHull", spheres: [[0, 0, 0, -0.1]] }, attrs: { fill: "ink" } }] }, ctx));
  assert.throws(() => renderAttachmentScene({ version: 1, nodes: [{ id: "t", geometry: { kind: "tube", points: [[0, 0, 0, 0.1]] }, attrs: { fill: "ink" } }] }, ctx));
  assert.throws(() => renderAttachmentScene({ version: 1, nodes: [{ id: "sc", geometry: { kind: "sculpt", sections: [[0, 0, 0, 0.1, 0.1]] }, attrs: { fill: "ink" } }] }, ctx));
  assert.throws(() => renderAttachmentScene({ version: 1, nodes: [{ id: "sc2", geometry: { kind: "sculpt", edgeRange: [0.8, 0.4], sections: [[0, 0, 0, 0.1, 0.1], [0, -0.3, 0, 0.1, 0.1]] }, attrs: { fill: "ink" } }] }, ctx));
  assert.throws(() => renderAttachmentScene({ version: 1, nodes: [{ id: "f", fadeDepth: [0.3, 0.3], geometry: { kind: "path", d: "M 0 0 L 1 0 L 0 1 Z" }, attrs: { fill: "ink" } }] }, ctx));
  assert.throws(() => renderAttachmentScene({ version: 1, nodes: [{ id: "a", geometry: { kind: "ellipse", cx: 0, cy: 0, rx: 0.2, ry: 0.2, arc: "front" }, attrs: { stroke: "ink", "stroke-width": 0.02 } }] }, ctx));

  // 3. liftParameter translates geometry cleanly along head-up (-down) independently of scale
  assert.throws(() =>
    defineAttachment({
      id: "bad-lift",
      mount: "head.crown",
      slot: "head.overlay",
      liftParameter: "missing",
      scene: { version: 1, nodes: [{ id: "p", geometry: { kind: "ellipsoid", rx: 0.1, ry: 0.1, rz: 0.1 }, attrs: { fill: "ink" } }] },
    }),
  );
  const lifted = defineAttachment({
    id: "floating-cap",
    mount: "head.crown",
    slot: "head.overlay",
    parameters: {
      size: { min: 0.6, max: 1.4, default: 1 },
      hoverHeight: { min: 0, max: 0.5, default: 0.2 },
    },
    scaleParameter: "size",
    liftParameter: "hoverHeight",
    scene: {
      version: 1,
      nodes: [
        {
          id: "dot",
          geometry: { kind: "ellipsoid", center: [0, 0, 0], rx: 0.1, ry: 0.1, rz: 0.1 },
          attrs: { fill: "ink" },
        },
      ],
    },
  });
  const yCenter = (d) => {
    const ys = [...d.matchAll(/[-+]?\d*\.?\d+/g)].map(Number).filter((_, i) => i % 2 === 1);
    return (Math.min(...ys) + Math.max(...ys)) / 2;
  };
  const crownCtx = mkCtx({ yaw: 0, pitch: 0, roll: 0 }).crown;
  const low = lifted.sample(crownCtx, { size: 1, hoverHeight: 0 });
  const high = lifted.sample(crownCtx, { size: 1, hoverHeight: 0.25 });
  const bigHigh = lifted.sample(crownCtx, { size: 1.4, hoverHeight: 0.25 });
  assert.ok(yCenter(low[0].attrs.d) - yCenter(high[0].attrs.d) > 22, "liftParameter lifts geometry along -down");
  assert.ok(Math.abs(yCenter(high[0].attrs.d) - yCenter(bigHigh[0].attrs.d)) < 0.5, "scaleParameter scales around the lifted base without shifting lift");

  // 4. Rounded wide disc brim (witch-hat / straw-hat) stays continuously smooth with no hexagonal corners
  const brimScene = {
    version: 1,
    nodes: [
      {
        id: "brim",
        geometry: {
          kind: "cylinder",
          offset: [0, -0.1, 0.06],
          rBottom: 0.56,
          rTop: 0.54,
          yBottom: 0.036,
          yTop: -0.016,
          depthRatio: 0.84,
          tiltX: 0.36,
          round: 0.48,
          part: "silhouette",
        },
        attrs: { fill: "ink" },
      },
    ],
  };
  const brimPath = renderAttachmentScene(brimScene, crownCtx)[0].attrs.d;
  const nums = [...brimPath.matchAll(/[-+]?\d*\.?\d+/g)].map(Number);
  const pts = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
  assert.ok(pts.length >= 64, "rounded brim samples a high-resolution curve");
  let maxTurn = 0;
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const ax = curr[0] - prev[0], ay = curr[1] - prev[1];
    const bx = next[0] - curr[0], by = next[1] - curr[1];
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if (la < 1e-4 || lb < 1e-4) continue;
    const cos = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)));
    maxTurn = Math.max(maxTurn, Math.acos(cos));
  }
  assert.ok(maxTurn < 0.22, `rounded brim silhouette stays smooth everywhere (maxTurn=${maxTurn.toFixed(3)} rad)`);
});
