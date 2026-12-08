import { FixtureEngine as PetEngine } from "./fixtures/configured-engine.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  bloubRig,
  shapeOptions,
  expressionOptions,
  colorOptions,
} from "@mofli/grove/rigs/bloub";
import { bloubSkin } from "@mofli/grove/skins/bloub";
test("complete shape and expression catalogs render across the unified 2D rig", () => {
  assert.equal(shapeOptions.length, 11);
  assert.equal(expressionOptions.length, 18);
  assert.equal(colorOptions.length, 12);
  const silhouettes = new Set();
  for (const shape of shapeOptions) {
    for (const expression of expressionOptions) {
      const e = new PetEngine(bloubRig, {
        ...bloubSkin,
        parameters: {
          ...bloubSkin.parameters,
          state: 0,
          shape: shape.index,
          expression: expression.index,
        },
      });
      const frame = e.sample(1);
      assert.ok(!/NaN|Infinity/.test(JSON.stringify(frame)));
      if (expression.index === 0)
        silhouettes.add(frame.resources[0].shapes[0].attrs.d);
    }
  }
  assert.equal(silhouettes.size, 11);
  assert.throws(
    () =>
      new PetEngine(bloubRig, {
        ...bloubSkin,
        parameters: { ...bloubSkin.parameters, shape: 0.5 },
      }),
  );
});
