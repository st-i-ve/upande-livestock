/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";

import { ageDays, calfShares, sumKg } from "../calfMilk.ts";

test("each: the same kg per calf", () => {
  assert.deepEqual(calfShares("each", ["a", "b"], 1.5), [1.5, 1.5]);
});

test("total: equal shares, the last calf takes the rounding", () => {
  const s = calfShares("total", ["a", "b", "c"], 1)!;
  assert.deepEqual(s, [0.333, 0.333, 0.334]);
  assert.equal(sumKg(s), 1);
});

test("weight: suggested kg per calf, null if any is missing", () => {
  assert.deepEqual(calfShares("weight", ["a", "b"], 0, { a: 2, b: 3 }), [2, 3]);
  assert.equal(calfShares("weight", ["a", "b"], 0, { a: 2 }), null);
});

test("nothing to share yet", () => {
  assert.equal(calfShares("each", [], 1), null);
  assert.equal(calfShares("total", ["a"], 0), null);
});

test("age in days", () => {
  assert.equal(ageDays("2026-01-01", new Date(2026, 0, 11)), 10);
  assert.equal(ageDays(null), null);
});
