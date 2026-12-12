"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { createNodes, applyOp } = require("../js/engine.js");
const { reconstructPseudoCode } = require("../js/renderer.js");

/**
 * Helper that builds a realistic history slice from initial values and an
 * ordered list of push_swap operations using the real engine.
 */
function buildHistory(values, ops) {
  const initialNodes = createNodes(values);
  const history = [
    {
      op: "INIT",
      stackA: [...initialNodes],
      stackB: [],
      isNoOp: false,
      movedIds: [],
      seqStep: 0
    }
  ];

  let curr = history[0];
  ops.forEach((op, idx) => {
    const res = applyOp({ stackA: curr.stackA, stackB: curr.stackB }, op);
    const entry = {
      op,
      stackA: res.stackA,
      stackB: res.stackB,
      isNoOp: !res.changed,
      movedIds: res.moved,
      seqStep: idx + 1
    };
    history.push(entry);
    curr = entry;
  });

  return history;
}

describe("reconstructPseudoCode", () => {
    it("handles empty or non-array history slices safely", () => {
    const emptyOut = reconstructPseudoCode([]);
    const nullOut = reconstructPseudoCode(null);

    assert.match(emptyOut, /DISCLAIMER: HARDCODED TRACE ONLY/);
    assert.match(emptyOut, /ALGORITHM user_push_swap\(stack_a, stack_b\):\n {4}return$/);
    assert.equal(emptyOut, nullOut);
  });


  it("returns an early-exit pseudo-code block for already-sorted inputs", () => {
    const history = buildHistory([10, 20, 30, 40], []);
    const output = reconstructPseudoCode(history);

    assert.match(output, /ALGORITHM user_push_swap\(stack_a, stack_b\):/);
    assert.match(output, /\/\/ Input stack_a \(N = 4\) is already sorted in ascending order\./);
    assert.match(output, /if is_sorted\(stack_a\) and is_empty\(stack_b\):/);
    assert.match(output, /\n {8}return$/);
  });

  it("treats traces containing only NO-OPs as already sorted", () => {
    // Stack B starts empty, so pa, sb, rb, and rrb have no effect
    const history = buildHistory([1, 2, 3], ["pa", "sb", "rb", "rrb"]);
    const output = reconstructPseudoCode(history);

    assert.match(output, /\/\/ Input stack_a \(N = 3\) is already sorted in ascending order\./);
    assert.doesNotMatch(output, /\b(pa|sb|rb|rrb)\(\)/);
  });

  it("filters out NO-OPs and folds newly adjacent identical moves into loops", () => {
    // sb is a NO-OP on an empty Stack B; removing it leaves two consecutive ra moves
    const history = buildHistory([30, 10, 20], ["ra", "sb", "ra"]);
    const output = reconstructPseudoCode(history);

    assert.match(output, /\/\/ Hardcoded trace reconstructed from 2 effective steps \(N = 3\)/);
    assert.match(output, /repeat 2 times:\n {8}ra\(\)/);
    assert.doesNotMatch(output, /sb\(\)/);
  });

  it("folds consecutive identical operations into repeat loops", () => {
    const history = buildHistory([30, 40, 10, 20], ["ra", "ra"]);
    const output = reconstructPseudoCode(history);

    assert.match(output, /repeat 2 times:\n {8}ra\(\)/);
    assert.doesNotMatch(output, /if stack_a\[0\]/);
  });

  it("infers top-two swap guard on sa when stack_a[0] > stack_a[1]", () => {
    const history = buildHistory([20, 10, 30], ["sa"]);
    const output = reconstructPseudoCode(history);

    assert.match(output, /if stack_a\[0\] > stack_a\[1\]:\n {8}sa\(\)/);
  });

  it("infers max and tail comparison guards on ra", () => {
    // Case 1: top element is the maximum in Stack A (30 > 10, 20)
    const maxHistory = buildHistory([30, 10, 20], ["ra"]);
    const maxOutput = reconstructPseudoCode(maxHistory);
    assert.match(maxOutput, /if stack_a\[0\] == max\(stack_a\):\n {8}ra\(\)/);

    // Case 2: top element is not max, but is greater than the bottom element (20 > 10)
    const tailHistory = buildHistory([20, 30, 10], ["ra"]);
    const tailOutput = reconstructPseudoCode(tailHistory);
    assert.match(tailOutput, /if stack_a\[0\] > last\(stack_a\):\n {8}ra\(\)/);
  });

  it("infers min and head comparison guards on rra", () => {
    // Case 1: bottom element is the minimum in Stack A (10 < 20, 30)
    const minHistory = buildHistory([20, 30, 10], ["rra"]);
    const minOutput = reconstructPseudoCode(minHistory);
    assert.match(minOutput, /if last\(stack_a\) == min\(stack_a\):\n {8}rra\(\)/);

    // Case 2: bottom element is not min, but is smaller than the top element (20 < 30)
    const headHistory = buildHistory([30, 10, 20], ["rra"]);
    const headOutput = reconstructPseudoCode(headHistory);
    assert.match(headOutput, /if last\(stack_a\) < stack_a\[0\]:\n {8}rra\(\)/);
  });

  it("infers min(stack_a), stack_b order, and max(stack_b) guards across pb, sb, and pa", () => {
    // Phase 1: pb (20)
    // Phase 2: sa (30, 10 -> 10, 30)
    // Phase 3: pb (10) with min(stack_a) guard, then sb on B=[10, 20]
    // Phase 4: pa (20) with max(stack_b) guard, ra, then pa (10) with max(stack_b) guard
    const history = buildHistory([20, 30, 10], ["pb", "sa", "pb", "sb", "pa", "ra", "pa"]);
    const output = reconstructPseudoCode(history);

    assert.match(output, /\/\/ Phase 1: Partition \/ Push to Stack B/);
    assert.match(output, /\/\/ Phase 2: Stack A Reordering/);
    assert.match(output, /\/\/ Phase 3: Partition \/ Push to Stack B/);
    assert.match(output, /if stack_a\[0\] == min\(stack_a\):\n {8}pb\(\)/);
    assert.match(output, /if stack_b\[0\] < stack_b\[1\]:\n {8}sb\(\)/);
    assert.match(output, /\/\/ Phase 4: Merge \/ Push Back to Stack A/);
    assert.match(output, /if stack_b\[0\] == max\(stack_b\):\n {8}pa\(\)/);
    assert.match(output, /\n {4}return stack_a$/);
  });
});
