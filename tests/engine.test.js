"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  createNodes,
  applyOp,
  applyRankFormula,
  computeDisorder,
  isStackSorted,
  getBenchmarkText
} = require("../js/engine.js");
const {
  parseAndValidateNumbers,
  parseAndValidateSequence,
  compileRankFormula
} = require("../js/validator.js");
const { MODE_ADAPTERS } = require("../js/adapters.js");

test("createNodes assigns 32-byte heap addresses and base 0..N-1 ranks", () => {
  const nodes = createNodes([42, -7, 19, 0]);
  assert.equal(nodes.length, 4);
  assert.deepEqual(
    nodes.map((n) => n.heapAddr),
    ["0x7f8a1c00", "0x7f8a1c20", "0x7f8a1c40", "0x7f8a1c60"]
  );
  assert.deepEqual(
    nodes.map((n) => n.baseRank),
    [3, 0, 2, 1]
  );
});

test("applyRankFormula supports square-root chunking and bitwise radix formulas", () => {
  const nodes = createNodes([10, 20, 30, 40]);

  const sqrtRes = applyRankFormula(nodes, "floor(rank / sqrt(n))");
  assert.equal(sqrtRes.error, undefined);
  assert.deepEqual(nodes.map((n) => n.customRank), [0, 0, 1, 1]);

  const bitRes = applyRankFormula(nodes, "(rank >> 1) & 1");
  assert.equal(bitRes.error, undefined);
  assert.deepEqual(nodes.map((n) => n.customRank), [0, 0, 1, 1]);

  const valRes = applyRankFormula(nodes, "val / 10");
  assert.equal(valRes.error, undefined);
  assert.deepEqual(nodes.map((n) => n.customRank), [1, 2, 3, 4]);
});

test("compileRankFormula and applyRankFormula reject invalid syntax and NaN/Infinity", () => {
  assert.ok(compileRankFormula("").error);
  assert.ok(compileRankFormula("unknown_var + 1").error);
  assert.ok(compileRankFormula("pow(2)").error);

  const nodes = createNodes([10, -5]);
  assert.ok(applyRankFormula(nodes, "1 / rank").error);
  assert.ok(applyRankFormula(nodes, "sqrt(val)").error);
});

test("getBenchmarkText returns null for non-42 evaluation sizes", () => {
  assert.equal(getBenchmarkText(2, 1), null);
  assert.equal(getBenchmarkText(4, 5), null);
  assert.equal(getBenchmarkText(6, 8), null);
  assert.equal(getBenchmarkText(3, 2), "2 / 3 max");
  assert.equal(getBenchmarkText(5, 11), "11 / 12 max");
  assert.equal(getBenchmarkText(100, 650), "650 (<= 700 for 100%, <= 1100 pass)");
});

test("validator rejects empty comma strings and unknown instructions", () => {
  assert.ok(parseAndValidateNumbers(",", false).error);
  assert.ok(parseAndValidateSequence("pb\ninvalid_op\npa").error);
});

test("circular_singly adapter plans O(1) head-only pointer write on ra", () => {
  const start = { stackA: createNodes([10, 20, 30]), stackB: [] };
  const after = applyOp(start, "ra");
  const plan = MODE_ADAPTERS.circular_singly.planOperation(start, after, "ra");

  assert.equal(plan.writes.length, 1);
  assert.equal(plan.writes[0].label, "*head_a");
});
