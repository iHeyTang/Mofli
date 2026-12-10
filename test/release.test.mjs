import test from "node:test";
import assert from "node:assert/strict";
import {
  changelogEntry,
  isRetryableStatus,
  publishInOrder,
  retryTransient,
  validateVersions,
} from "../scripts/release-model.mjs";

const packages = ["core", "grove", "studio"].map((name) => ({
  name: `@mofli/${name}`,
  version: "0.2.1",
  publishConfig: { access: "public" },
}));

test("release refuses mismatched versions and stale internal dependency ranges", () => {
  assert.equal(validateVersions(packages, "0.2.1"), "0.2.1");
  assert.throws(() => validateVersions(packages, "0.2.0"), /must match/);
  assert.throws(
    () =>
      validateVersions(
        [packages[0], { ...packages[1], version: "0.3.0" }],
        "0.2.1",
      ),
    /must match/,
  );
  assert.throws(
    () =>
      validateVersions(
        [
          packages[0],
          { ...packages[1], dependencies: { "@mofli/core": "^0.2.0" } },
        ],
        "0.2.1",
      ),
    /must use/,
  );
});

test("retry skips published packages and waits for each dependency before proceeding", async () => {
  const calls = [];
  await publishInOrder(packages, {
    exists: async (p) => p.name === "@mofli/core",
    publish: async (p) => calls.push(`publish ${p.name}`),
    wait: async (p) => calls.push(`wait ${p.name}`),
  });
  assert.deepEqual(calls, [
    "wait @mofli/core",
    "publish @mofli/grove",
    "wait @mofli/grove",
    "publish @mofli/studio",
    "wait @mofli/studio",
  ]);
});

test("failed publication or propagation stops dependent publications", async () => {
  for (const stage of ["publish", "wait"]) {
    const calls = [];
    await assert.rejects(
      publishInOrder(packages, {
        exists: async () => false,
        publish: async (p) => {
          calls.push(p.name);
          if (stage === "publish") throw new Error("unavailable");
        },
        wait: async () => {
          throw new Error("unavailable");
        },
      }),
      /unavailable/,
    );
    assert.deepEqual(calls, ["@mofli/core"]);
  }
});

test("release notes contain only the exact current version, including dependency-only entries", () => {
  const log =
    "# @mofli/core\n\n## 0.2.10\n\n### Patch Changes\n\n- New fix\n\n## 0.2.1\n\n### Patch Changes\n\n- Updated dependencies\n\n## 0.2.0\n\nOld release\n";
  assert.equal(
    changelogEntry(log, "0.2.1"),
    "### Patch Changes\n\n- Updated dependencies",
  );
  assert.equal(changelogEntry(log, "0.3.0"), undefined);
  assert.equal(changelogEntry("# @mofli/core\n\n## 0.2.1\n", "0.2.1"), "");
});

test("transient HTTP status detection and retryTransient handle 5xx/429 without retrying permanent errors", async () => {
  for (const status of [408, 429, 500, 502, 503, 504]) {
    assert.equal(isRetryableStatus(status), true, `expected ${status} retryable`);
  }
  for (const status of [200, 400, 401, 403, 404, 422]) {
    assert.equal(isRetryableStatus(status), false, `expected ${status} non-retryable`);
  }

  const delays = [];
  let tries = 0;
  const result = await retryTransient(
    async () => {
      tries++;
      if (tries < 3) throw Object.assign(new Error("HTTP 502"), { status: 502 });
      return "ok";
    },
    {
      attempts: 5,
      baseDelayMs: 100,
      maxDelayMs: 250,
      shouldRetry: (err) => isRetryableStatus(err.status),
      sleep: async (ms) => {
        delays.push(ms);
      },
    },
  );
  assert.equal(result, "ok");
  assert.equal(tries, 3);
  assert.deepEqual(delays, [100, 200]);

  let permTries = 0;
  await assert.rejects(
    retryTransient(
      async () => {
        permTries++;
        throw Object.assign(new Error("HTTP 403"), { status: 403 });
      },
      {
        attempts: 5,
        shouldRetry: (err) => isRetryableStatus(err.status),
        sleep: async () => {},
      },
    ),
    /HTTP 403/,
  );
  assert.equal(permTries, 1);
});
